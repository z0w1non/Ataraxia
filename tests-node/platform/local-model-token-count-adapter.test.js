import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalModelTokenCountAdapter } from '../../src/platform/local-model-token-count-adapter.js';

const config = {
  api_server: 'http://127.0.0.1:5001', protocol: 'koboldcpp',
  token_count_path: '/api/extra/tokencount', token_count_request_format: 'messages',
  token_count_response_field: 'value',
};
function response(value, status = 200) {
  return { status, ok: status >= 200 && status < 300,
    headers: { get: (key) => key === 'content-type' ? 'application/json' : null },
    text: async () => JSON.stringify(value) };
}

test('counts message prompts with the configured local tokenizer contract', async () => {
  let request;
  const count = createLocalModelTokenCountAdapter({ fetchImpl: async (url, init) => {
    request = { url, init }; return response({ value: 23 });
  } });
  const messages = [{ role: 'system', content: 'system context' }, { role: 'user', content: 'hello' }];
  assert.equal(await count(config, messages), 23);
  assert.equal(request.url, 'http://127.0.0.1:5001/api/extra/tokencount');
  assert.deepEqual(JSON.parse(request.init.body), { messages });
  assert.equal(request.init.redirect, 'error');
});

test('counts text prompts and accepts token array responses', async () => {
  const count = createLocalModelTokenCountAdapter({ fetchImpl: async (_url, init) => {
    assert.deepEqual(JSON.parse(init.body), { prompt: 'hello' });
    return response({ tokens: [1, 2, 3] });
  } });
  assert.equal(await count({ ...config, token_count_response_field: 'tokens' }, 'hello'), 3);
});

test('retries transient tokenizer failure with bounded delays', async () => {
  let calls = 0;
  const delays = [];
  const count = createLocalModelTokenCountAdapter({
    fetchImpl: async () => { calls += 1; if (calls < 3) throw new Error('offline'); return response({ value: 8 }); },
    sleepImpl: async (ms) => delays.push(ms),
  });
  assert.equal(await count(config, 'prompt'), 8);
  assert.equal(calls, 3);
  assert.deepEqual(delays, [200, 500]);
});

test('fails closed for non-loopback targets, malformed counts, and unavailable tokenizers', async () => {
  const count = createLocalModelTokenCountAdapter({ fetchImpl: async () => response({ value: -1 }) });
  await assert.rejects(count({ ...config, api_server: 'https://example.com' }, 'prompt'), /loopback/i);
  await assert.rejects(count(config, 'prompt'), /invalid count/i);
  const unavailable = createLocalModelTokenCountAdapter({ fetchImpl: async () => response({ value: 1 }),
    sleepImpl: async () => {} });
  await assert.rejects(unavailable({ ...config, protocol: 'openai-chat-completions', model_id: 'model-a',
    token_count_request_format: 'lmstudio-sdk' }, 'prompt'), /LM Studio SDK/i);
});

test('uses the LM Studio SDK tokenizer adapter without making HTTP requests', async () => {
  let received;
  const count = createLocalModelTokenCountAdapter({
    tokenizeWithSdk: async (...args) => { received = args; return 17; },
    fetchImpl: async () => { throw new Error('HTTP must not be used'); },
  });
  assert.equal(await count({ ...config, api_server: 'http://localhost:1234', protocol: 'openai-chat-completions',
    model_id: 'publisher/model', token_count_request_format: 'lmstudio-sdk' }, 'prompt'), 17);
  assert.equal(received[0].model_id, 'publisher/model');
  assert.equal(received[2], 60_000);
});
