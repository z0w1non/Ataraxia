import test from 'node:test';
import assert from 'node:assert/strict';
import { createPromptInspectionTokenCounter } from '../../src/application/prompt-inspection-application.js';

test('計数の取消信号をポートへ渡し、取消後の結果を通知しない', async () => {
  const controller = new AbortController(), events = [];
  const counter = createPromptInspectionTokenCounter({ now: () => 0, onPromptInspectionEvent: event => events.push(event),
    countTokens: async (_config, _value, { signal }) => {
      assert.equal(signal, controller.signal); controller.abort(new Error('cancelled')); return 3;
    } });
  await assert.rejects(counter({ api_server: 'http://127.0.0.1:5001' }, 'synthetic',
    { phase: 'Research', role: 'researcher', signal: controller.signal }), /cancelled/u);
  assert.deepEqual(events.map(event => event.event_kind), ['tokenizer_request']);
});

test('wraps token counting with request and measured result events while sanitizing endpoint details', async () => {
  const events = [];
  const ticks = [100, 117];
  const counter = createPromptInspectionTokenCounter({ now: () => ticks.shift(), countTokens: async () => 17,
    onPromptInspectionEvent: (event) => events.push(event) });
  assert.equal(await counter({ api_server: 'http://user:pass@127.0.0.1:5001/?key=secret',
    token_count_path: '/api/tokenize', protocol: 'koboldcpp', model_id: 'model-a' },
  [{ role: 'user', content: 'prompt' }], { phase: 'Research', role: 'researcher' }), 17);
  assert.deepEqual(events.map((event) => event.event_kind), ['tokenizer_request', 'tokenizer_result']);
  assert.equal(events[0].endpoint, 'http://127.0.0.1:5001/api/tokenize');
  assert.equal(events[0].input_kind, 'messages');
  assert.equal(events[0].transport, 'http');
  assert.deepEqual(events[0].request, { messages: [{ role: 'user', content: 'prompt' }] });
  assert.equal(events[0].phase, 'Research');
  assert.equal(events[0].role, 'researcher');
  assert.equal(events[1].token_count, 17);
  assert.equal(events[1].duration_ms, 17);
  assert.doesNotMatch(JSON.stringify(events), /user:pass|secret/u);
});

test('inspection distinguishes text HTTP bodies from LM Studio SDK inputs', async () => {
  const events = [];
  const counter = createPromptInspectionTokenCounter({ now: () => 0, countTokens: async () => 3,
    onPromptInspectionEvent: (event) => events.push(event) });
  await counter({ api_server: 'http://127.0.0.1:5001' }, 'text', { phase: 'Research', role: 'researcher' });
  await counter({ api_server: 'http://127.0.0.1:1234', protocol: 'openai-chat-completions',
    token_count_request_format: 'lmstudio-sdk', model_id: 'local-model' }, 'text', { phase: 'Research', role: 'researcher' });
  assert.deepEqual(events[0].request, { prompt: 'text' });
  assert.equal(events[2].transport, 'lmstudio-sdk');
  assert.equal(events[2].endpoint, 'ws://127.0.0.1:1234/');
  assert.deepEqual(events[2].request, { model_id: 'local-model', input: 'text' });
});

test('preserves tokenizer failure and isolates observer errors from workflow behavior', async () => {
  const expected = Object.assign(new Error('token service failed'), { code: 'TOKEN_FAILED' });
  const failing = createPromptInspectionTokenCounter({ now: () => 0, countTokens: async () => { throw expected; },
    onPromptInspectionEvent() {} });
  await assert.rejects(failing({ api_server: 'http://127.0.0.1:5001' }, 'prompt', { phase: 'Research', role: 'researcher' }),
    (error) => error === expected);

  const successful = createPromptInspectionTokenCounter({ now: () => 0, countTokens: async () => 3,
    onPromptInspectionEvent() { throw new Error('inspection view unavailable'); } });
  assert.equal(await successful({ api_server: 'http://127.0.0.1:5001' }, 'prompt', { phase: 'Research', role: 'researcher' }), 3);
});

test('llama.cpp inspection identifies template and raw tokenization requests', async () => {
  const events = [];
  const counter = createPromptInspectionTokenCounter({ now: () => 0, countTokens: async () => 3,
    onPromptInspectionEvent: (event) => events.push(event) });
  const config = { api_server: 'http://127.0.0.1:8080', protocol: 'openai-chat-completions',
    token_count_request_format: 'llama-cpp', token_count_path: '/tokenize' };
  await counter(config, [{ role: 'user', content: 'hello' }], { phase: 'Research', role: 'researcher' });
  await counter(config, 'hello', { phase: 'Research', role: 'researcher' });
  assert.equal(events[0].endpoint, 'http://127.0.0.1:8080/apply-template');
  assert.equal(events[0].transport, 'llama-cpp');
  assert.equal(events[2].endpoint, 'http://127.0.0.1:8080/tokenize');
  assert.deepEqual(events[2].request, { content: 'hello', add_special: true, parse_special: true });
});
