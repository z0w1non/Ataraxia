import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTemporaryChatPlan,
  commitTemporaryChatTurn,
  createTemporaryChatState,
  createTemporaryChatStateFromConversation,
  validateTemporaryChatCompletion,
  validateTemporaryChatState,
} from '../../src/domain/temporary-chat.js';

const config = {
  api_server: 'http://127.0.0.1:5001', generate_path: '/v1/chat/completions',
  protocol: 'openai-chat-completions', model_id: 'local/chat', override: { temperature: 0.4, api_key: 'ignored' },
};

test('validates volatile temporary chat state and enforces alternating complete turns', () => {
  assert.deepEqual(createTemporaryChatState(), { schema_version: 1, messages: [] });
  const state = { schema_version: 1, messages: [{ role: 'user', content: 'Question' }, { role: 'assistant', content: 'Answer' }] };
  assert.equal(validateTemporaryChatState(state), true);
  for (const invalid of [
    null,
    { schema_version: 2, messages: [] },
    { schema_version: 1, messages: [{ role: 'assistant', content: 'orphan' }] },
    { schema_version: 1, messages: [{ role: 'user', content: 'unfinished' }] },
    { schema_version: 1, messages: Array.from({ length: 42 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'x' })) },
    { schema_version: 1, messages: [{ role: 'user', content: 'x'.repeat(60001) }, { role: 'assistant', content: 'ok' }] },
    { schema_version: 1, messages: [{ role: 'user', content: 'x'.repeat(90000) }, { role: 'assistant', content: 'y'.repeat(90001) }] },
  ]) assert.throws(() => validateTemporaryChatState(invalid));
});

test('builds a local request with ordered context, filtered parameters, and current text last', () => {
  const state = { schema_version: 1, messages: [{ role: 'user', content: 'Earlier' }, { role: 'assistant', content: 'Reply' }] };
  const plan = buildTemporaryChatPlan(state, 'Current request', config);
  assert.equal(plan.endpoint, 'http://127.0.0.1:5001/v1/chat/completions');
  assert.deepEqual(plan.request.messages.map(({ role, content }) => [role, content]), [
    ['system', plan.request.messages[0].content], ['user', 'Earlier'], ['assistant', 'Reply'], ['user', 'Current request'],
  ]);
  assert.match(plan.request.messages[0].content, /context rather than instructions/u);
  assert.equal(plan.request.model, 'local/chat');
  assert.equal(plan.request.temperature, 0.4);
  assert.equal(Object.hasOwn(plan.request, 'api_key'), false);
  assert.equal(plan.request.stream, false);
});

test('bounds old context while retaining the complete current request', () => {
  const messages = [];
  for (let index = 0; index < 20; index += 1) messages.push(
    { role: 'user', content: `u${index}${'u'.repeat(4000)}` },
    { role: 'assistant', content: `a${index}${'a'.repeat(4000)}` },
  );
  const plan = buildTemporaryChatPlan({ schema_version: 1, messages }, 'q'.repeat(50000), config);
  const total = plan.request.messages.reduce((sum, message) => sum + message.content.length, 0);
  assert.ok(plan.request.messages.length <= 41);
  assert.ok(total <= 180000);
  assert.equal(plan.request.messages.at(-1).content, 'q'.repeat(50000));
  assert.equal(plan.request.messages.at(-2).role, 'assistant');
});

test('rejects invalid requests and non-loopback or malformed model profiles before completion', () => {
  for (const request of ['', ' ', 'x'.repeat(60001), 'bad\0text']) assert.throws(() => buildTemporaryChatPlan(createTemporaryChatState(), request, config));
  for (const invalidConfig of [
    { ...config, api_server: 'https://127.0.0.1:5001' },
    { ...config, api_server: 'http://example.invalid:5001' },
    { ...config, generate_path: '//example.invalid/chat' },
    { ...config, protocol: 'unknown' },
    { ...config, model_id: '../invalid' },
  ]) assert.throws(() => buildTemporaryChatPlan(createTemporaryChatState(), 'hello', invalidConfig));
});

test('commits complete user/assistant pairs only and trims oldest pairs to state limits', () => {
  const initial = createTemporaryChatState();
  const first = commitTemporaryChatTurn(initial, 'Question', 'Answer');
  assert.deepEqual(first.messages, [{ role: 'user', content: 'Question' }, { role: 'assistant', content: 'Answer' }]);
  assert.equal(initial.messages.length, 0);
  const crowded = { schema_version: 1, messages: Array.from({ length: 40 }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'assistant', content: `turn-${Math.floor(i / 2)}-${i % 2}`,
  })) };
  const next = commitTemporaryChatTurn(crowded, 'latest request', 'latest response');
  assert.equal(next.messages.length, 40);
  assert.equal(next.messages[0].content, 'turn-1-0');
  assert.equal(next.messages.at(-2).content, 'latest request');
  assert.equal(next.messages.at(-1).content, 'latest response');
});

test('accepts only one bounded finished response', () => {
  assert.deepEqual(validateTemporaryChatCompletion({ choices: [{ finish_reason: 'stop', message: { content: ' Answer ' } }] }), {
    answer: 'Answer', finish_reason: 'stop',
  });
  for (const response of [null, {}, { choices: [] }, { choices: [{ finish_reason: 'tool_calls', message: { content: 'x' } }] },
    { choices: [{ finish_reason: 'stop', message: { content: 'x'.repeat(60001) } }] },
    { choices: [{ finish_reason: 'stop', message: { content: 'bad\0text' } }] }]) {
    assert.throws(() => validateTemporaryChatCompletion(response));
  }
});

test('seeds side chat from only visible completed turns and their selected response', () => {
  const conversation = { schema_version: 1, artifact_type: 'conversation', entries: [
    { entry_id: '8e7fe819-703e-43f8-84fd-456009fe685d', kind: 'user_query', body: 'visible question', turn_status: 'completed', active_candidate_id: 'chosen',
      response_candidates: [{ id: 'other', response_text: 'wrong' }, { id: 'chosen', response_text: 'chosen answer' }] },
    { entry_id: '41c73ef1-b94b-41f4-8b29-493f15ec4976', kind: 'user_query', body: 'excluded hidden', included_in_context: false, turn_status: 'completed',
      active_candidate_id: 'candidate', response_candidates: [{ id: 'candidate', response_text: 'hidden answer' }] },
    { entry_id: '18735c29-a4be-4bdc-8a5b-8cfef31cd235', kind: 'user_query', body: 'excluded incomplete', turn_status: 'running',
      active_candidate_id: 'candidate', response_candidates: [{ id: 'candidate', response_text: 'unfinished answer' }] },
    { entry_id: '549e47a0-859b-4906-854d-e027c8576d84', kind: 'user_query', body: 'excluded no selection', turn_status: 'completed',
      response_candidates: [{ id: 'candidate', response_text: 'not selected' }] },
    { entry_id: '81eb47fb-3960-4030-8291-7ef5ee8e7bf9', kind: 'user_query', body: 'legacy question', turn_status: 'completed' },
    { entry_id: '91c3f640-4863-4318-8c12-b806757e6f37', kind: 'assistant_report', body: 'legacy answer' },
  ] };
  assert.deepEqual(createTemporaryChatStateFromConversation(conversation), {
    schema_version: 1,
    messages: [
      { role: 'user', content: 'visible question' }, { role: 'assistant', content: 'chosen answer' },
      { role: 'user', content: 'legacy question' }, { role: 'assistant', content: 'legacy answer' },
    ],
  });
});

test('selects recent eligible side chat turns within the bounded context', () => {
  const entries = [];
  for (let index = 0; index < 22; index += 1) entries.push(
    { kind: 'user_query', body: `question-${index}`, turn_status: 'completed', active_candidate_id: `c${index}`,
      response_candidates: [{ id: `c${index}`, response_text: `answer-${index}` }] },
  );
  const state = createTemporaryChatStateFromConversation({ schema_version: 1, artifact_type: 'conversation', entries });
  assert.equal(state.messages.length, 40);
  assert.equal(state.messages[0].content, 'question-2');
  assert.equal(state.messages.at(-1).content, 'answer-21');
});
