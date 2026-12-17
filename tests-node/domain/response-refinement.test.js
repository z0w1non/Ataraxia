import test from 'node:test';
import { resolveResponseRefinementPrompt, validateResponseRefinementTemplates } from '../../src/domain/response-refinement-templates.js';

test('改訂テンプレートは選択IDを検証し編集済み指示と独自指示を区別する', () => {
  const templates = [{ id: 'concise', name: '簡潔', prompt: '重複を削除' }];
  assert.deepEqual(resolveResponseRefinementPrompt(templates, 'concise'),
    { template_id: 'concise', template_name: '簡潔', prompt: '重複を削除' });
  assert.deepEqual(resolveResponseRefinementPrompt(templates, 'concise', '引用を保持'),
    { template_id: 'concise', template_name: '簡潔', prompt: '引用を保持' });
  assert.deepEqual(resolveResponseRefinementPrompt(templates, '', '独自指示'),
    { template_id: '', template_name: '', prompt: '独自指示' });
  assert.throws(() => resolveResponseRefinementPrompt(templates, 'removed', '独自指示'),
    { code: 'RESPONSE_REFINEMENT_TEMPLATE_NOT_FOUND' });
  assert.throws(() => resolveResponseRefinementPrompt(templates, ''), { code: 'RESPONSE_REFINEMENT_TEMPLATES_INVALID' });
  assert.throws(() => validateResponseRefinementTemplates([...templates, ...templates]),
    { code: 'RESPONSE_REFINEMENT_TEMPLATES_INVALID' });
});
import assert from 'node:assert/strict';
import {
  buildResponseRefinementPlan,
  isCurrentRefinementSource,
  validateRefinementCompletion,
  validateRefinedResponse,
} from '../../src/domain/response-refinement.js';

const config = {
  api_server: 'http://127.0.0.1:5001', generate_path: '/v1/chat/completions',
  protocol: 'openai-chat-completions', model_id: 'local-model',
  request_parameters: { temperature: 0.7, max_tokens: 4096, seed: 42, ignored: 'value' },
};

test('refinement plan bounds source data, isolates quoted context, and clamps generation settings', () => {
  const plan = buildResponseRefinementPlan('Explain this.', 'A'.repeat(30000), 'Make concise.', config);
  assert.equal(plan.request.max_tokens, 2048);
  assert.equal(plan.request.temperature, 0.7);
  assert.equal(plan.request.seed, 42);
  assert.equal(plan.request.ignored, undefined);
  assert.match(plan.request.messages[1].content, /<selected_response>/);
  assert.match(plan.request.messages[1].content, /\[中略\]/);
  assert.equal(plan.protocol, 'openai-chat-completions');
  assert.equal(plan.model_id, 'local-model');
});

test('refinement planning rejects invalid text, remote endpoints, and unsupported profile data', () => {
  assert.throws(() => buildResponseRefinementPlan('request', 'answer', 'prompt', {
    ...config, api_server: 'https://127.0.0.1:5001',
  }), /loopback HTTP/i);
  assert.throws(() => buildResponseRefinementPlan('request', 'answer', 'prompt', {
    ...config, api_server: 'http://example.com:5001',
  }), /loopback HTTP/i);
  assert.throws(() => buildResponseRefinementPlan('request', 'answer\u0000', 'prompt', config), /clean/i);
  assert.throws(() => buildResponseRefinementPlan('request', 'answer', 'prompt', {
    ...config, protocol: 'unsupported',
  }), /protocol/i);
});

test('only the latest completed turn and its selected candidate remain valid refinement sources', () => {
  const conversation = { entries: [
    { kind: 'user_query', entry_id: 'old', body: 'Request', turn_status: 'completed', active_candidate_id: 'c1',
      response_candidates: [{ id: 'c1', response_text: 'Answer' }] },
    { kind: 'user_query', entry_id: 'new', body: 'New request', turn_status: 'completed', active_candidate_id: 'c2',
      response_candidates: [{ id: 'c2', response_text: 'New answer' }] },
  ] };
  assert.equal(isCurrentRefinementSource(conversation, 1, 'new', 'New request', 'c2', 'New answer'), true);
  assert.equal(isCurrentRefinementSource(conversation, 0, 'old', 'Request', 'c1', 'Answer'), false);
  assert.equal(isCurrentRefinementSource(conversation, 1, 'new', 'New request', 'other', 'New answer'), false);
  assert.equal(isCurrentRefinementSource(conversation, 1, 'new', 'Changed request', 'c2', 'New answer'), false);
});

test('refinement completion rejects truncated, empty, oversized, and control-character output', () => {
  const valid = { choices: [{ finish_reason: 'stop', message: { content: '  Revised answer  ' } }] };
  assert.deepEqual(validateRefinementCompletion(valid), { revision: 'Revised answer' });
  for (const response of [
    { choices: [{ finish_reason: 'length', message: { content: 'partial' } }] },
    { choices: [{ finish_reason: 'stop', message: { content: '  ' } }] },
    { choices: [{ finish_reason: 'stop', message: { content: 'bad\u0000text' } }] },
    { choices: [{ finish_reason: 'stop', message: { content: 'x'.repeat(60001) } }] },
  ]) assert.throws(() => validateRefinementCompletion(response));
  assert.throws(() => validateRefinedResponse(' '.repeat(60_001)), /bounded/i);
});
