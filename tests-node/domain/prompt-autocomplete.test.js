import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPromptAutocompletePlan, validatePromptAutocompleteResponse, completePromptAutocompleteReview,
} from '../../src/domain/prompt-autocomplete.js';

const config = { api_server: 'http://127.0.0.1:5001', generate_path: '/v1/chat/completions',
  protocol: 'openai-chat-completions', model_id: 'local/fast',
  request_parameters: { max_tokens: 700, temperature: 0.9 }, thinking_enabled: true };

test('prompt completion plan sends only a bounded, untrusted draft to loopback with a 256-token cap', () => {
  const plan = buildPromptAutocompletePlan('Continue this thought', config);
  assert.equal(plan.endpoint, 'http://127.0.0.1:5001/v1/chat/completions');
  assert.equal(plan.request.max_tokens, 256);
  assert.equal(plan.request.temperature, 0.2);
  assert.equal(plan.request.model, 'local/fast');
  assert.equal(plan.request.messages.length, 2);
  assert.match(plan.request.messages[0].content, /untrusted/i);
  assert.match(plan.request.messages[1].content, /<draft>[\s\S]*Continue this thought[\s\S]*<\/draft>/);
  assert.equal(JSON.stringify(plan.request).includes('temperature":0.9'), false);
});

test('plan rejects blank, oversized, malformed, remote and non-HTTP endpoints before transport', () => {
  for (const draft of ['', '  ', 'x'.repeat(12_001), 'bad\0draft']) {
    assert.throws(() => buildPromptAutocompletePlan(draft, config));
  }
  for (const api_server of ['https://127.0.0.1:5001', 'http://example.test:5001', 'http://127.0.0.1:5001/base?x=1']) {
    assert.throws(() => buildPromptAutocompletePlan('draft', { ...config, api_server }));
  }
  assert.throws(() => buildPromptAutocompletePlan('draft', { ...config, generate_path: '/../outside' }));
  assert.throws(() => buildPromptAutocompletePlan('draft', { ...config, model_id: '../bad' }));
});

test('response must be one complete bounded continuation and review preserves cancel/stale outcomes', () => {
  const response = { choices: [{ finish_reason: 'stop', message: { content: ' and more.' } }] };
  assert.equal(validatePromptAutocompleteResponse(response), ' and more.');
  for (const bad of [null, { choices: [] }, { choices: [{ finish_reason: 'length', message: { content: 'x' } }] },
    { choices: [{ finish_reason: 'stop', message: { content: 'x'.repeat(2049) } }] },
    { choices: [{ finish_reason: 'stop', message: { content: '\u0001' } }] }]) {
    assert.throws(() => validatePromptAutocompleteResponse(bad));
  }
  assert.deepEqual(completePromptAutocompleteReview('draft', 'changed', ' done', true), { status: 'stale', text: 'changed' });
  assert.deepEqual(completePromptAutocompleteReview('draft', 'draft', ' done', false), { status: 'cancelled', text: 'draft' });
  assert.deepEqual(completePromptAutocompleteReview('draft', 'draft', ' done', true), { status: 'inserted', text: 'draft done' });
});
