import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFollowUpSuggestionsPlan, validateFollowUpSuggestionsResponse,
} from '../../src/domain/follow-up-suggestions.js';

const config = { api_server: 'http://127.0.0.1:5001', generate_path: '/v1/chat/completions',
  protocol: 'openai-chat-completions', model_id: 'local/fast', request_parameters: { max_tokens: 900, temperature: 0.9 } };

test('提案計画は最新依頼と検証済み回答だけを未信頼データとしてloopbackへ送る', () => {
  const plan = buildFollowUpSuggestionsPlan('要点を説明して', '回答'.repeat(2000), config);
  assert.equal(plan.endpoint, 'http://127.0.0.1:5001/v1/chat/completions');
  assert.equal(plan.request.max_tokens, 512);
  assert.equal(plan.request.temperature, 0.9);
  assert.equal(plan.request.model, 'local/fast');
  assert.match(plan.request.messages[0].content, /untrusted reference data/i);
  assert.match(plan.request.messages[1].content, /<user_request>[\s\S]*要点を説明して[\s\S]*<\/user_request>/);
  assert.ok(plan.request.messages[1].content.length < 4000);
  assert.equal(JSON.stringify(plan.request).includes('temperature":0.9'), true);
});

test('planは入力・profile・remote endpointをtransport前に拒否する', () => {
  for (const value of ['', ' '.repeat(2), 'x'.repeat(12001), 'bad\0text']) {
    assert.throws(() => buildFollowUpSuggestionsPlan(value, '回答', config));
  }
  for (const api_server of ['https://127.0.0.1:5001', 'http://example.test:5001']) {
    assert.throws(() => buildFollowUpSuggestionsPlan('質問', '回答', { ...config, api_server }));
  }
  assert.throws(() => buildFollowUpSuggestionsPlan('質問', '回答', { ...config, model_id: '../bad' }));
});

test('応答は重複除去後1〜5件の短い単一行文字列だけを受理する', () => {
  assert.deepEqual(validateFollowUpSuggestionsResponse({ choices: [{ finish_reason: 'stop',
    message: { content: '["具体例を見せて","手順を説明して","具体例を見せて"]' } }] }),
  ['具体例を見せて', '手順を説明して']);
  for (const content of ['', 'not json', '[]', '[1]', '["a\\nb"]', '["x"'.repeat(1000)]) {
    assert.throws(() => validateFollowUpSuggestionsResponse({ choices: [{ finish_reason: 'stop', message: { content } }] }));
  }
  assert.throws(() => validateFollowUpSuggestionsResponse({ choices: [{ finish_reason: 'length', message: { content: '["x"]' } }] }));
});
