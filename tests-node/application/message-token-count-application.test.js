import test from 'node:test';
import assert from 'node:assert/strict';
import { createMessageTokenCountApplication } from '../../src/application/message-token-count-application.js';

test('counts the exact selected message with its conversational role and active tokenizer config', async () => {
  const config = { api_server: 'http://127.0.0.1:5001', token_count_request_format: 'messages' };
  const calls = [];
  const app = createMessageTokenCountApplication({
    getCompletionConfig: () => config,
    countTokens: async (...args) => { calls.push(args); return 17; },
  });
  const text = 'Exact body\nwith tokens';
  assert.deepEqual(await app.countBody({ text, sourceKind: 'user_query' }), { token_count: 17 });
  assert.deepEqual(calls, [[config, [{ role: 'user', content: text }]]]);
  assert.equal(text, 'Exact body\nwith tokens');
});

test('maps report and role-result bodies to assistant messages', async () => {
  const calls = [];
  const app = createMessageTokenCountApplication({ getCompletionConfig: () => ({}),
    countTokens: async (_config, messages) => { calls.push(messages); return 0; } });
  for (const sourceKind of ['assistant_report', 'role_result', 'final_answer']) {
    assert.deepEqual(await app.countBody({ text: 'result', sourceKind }), { token_count: 0 });
  }
  assert.deepEqual(calls, Array.from({ length: 3 }, () => [{ role: 'assistant', content: 'result' }]));
});

test('rejects unsupported input before the tokenizer port and propagates tokenizer failure', async () => {
  let calls = 0;
  const app = createMessageTokenCountApplication({ getCompletionConfig: () => ({}),
    countTokens: async () => { calls += 1; return -1; } });
  for (const input of [null, {}, { text: '', sourceKind: 'user_query' },
    { text: 'x'.repeat(65_537), sourceKind: 'user_query' }, { text: 'x', sourceKind: 'other' }]) {
    await assert.rejects(app.countBody(input));
  }
  assert.equal(calls, 0);
  await assert.rejects(app.countBody({ text: 'x', sourceKind: 'user_query' }), /invalid token count/u);
  assert.equal(calls, 1);
});
