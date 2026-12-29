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

test('llama.cpp counts chat using the server template and tokenizer', async () => {
  const requests = [];
  const count = createLocalModelTokenCountAdapter({ fetchImpl: async (url, init) => {
    requests.push([url, JSON.parse(init.body)]);
    return url.endsWith('/apply-template') ? response({ prompt: '<user>hello' }) : response({ tokens: [1, 2, 3] });
  } });
  const profile = { ...config, protocol: 'openai-chat-completions', token_count_request_format: 'llama-cpp',
    token_count_path: '/tokenize', token_count_response_field: 'tokens' };
  const messages = [{ role: 'user', content: 'hello' }];
  assert.equal(await count(profile, messages), 3);
  assert.deepEqual(requests, [
    ['http://127.0.0.1:5001/apply-template', { messages }],
    ['http://127.0.0.1:5001/tokenize', { content: '<user>hello', add_special: true, parse_special: true }],
  ]);
  requests.length = 0;
  assert.equal(await count(profile, 'hello'), 3);
  assert.equal(requests.length, 1);
  assert.equal(requests[0][1].content, 'hello');
  await assert.rejects(count({ ...profile, protocol: 'koboldcpp' }, 'hello'), /tokenizer contract/i);
});

test('本文の計数はllama.cppのテンプレートと特殊トークンを加えない', async () => {
  const requests = [];
  const count = createLocalModelTokenCountAdapter({ fetchImpl: async (url, init) => {
    requests.push([url, JSON.parse(init.body)]); return response({ tokens: [1, 2] });
  } });
  const profile = { ...config, protocol: 'openai-chat-completions', token_count_request_format: 'llama-cpp',
    token_count_path: '/tokenize', token_count_response_field: 'tokens' };
  assert.equal(await count(profile, 'hello', { rawText: true }), 2);
  assert.deepEqual(requests, [['http://127.0.0.1:5001/tokenize', { content: 'hello', add_special: false, parse_special: false }]]);
  await assert.rejects(count(profile, [{ role: 'user', content: 'hello' }], { rawText: true }), /raw text/iu);
});

test('取消時は進行中のテンプレート取得を止め、後続の計数と再試行を行わない', async () => {
  const controller = new AbortController();
  const requests = [];
  const count = createLocalModelTokenCountAdapter({ fetchImpl: async (url, { signal }) => {
    requests.push(url);
    controller.abort(new Error('cancelled'));
    signal.throwIfAborted();
  }, sleepImpl: async () => { throw new Error('unexpected retry'); } });
  const profile = { ...config, protocol: 'openai-chat-completions', token_count_request_format: 'llama-cpp',
    token_count_path: '/tokenize', token_count_response_field: 'tokens' };
  await assert.rejects(count(profile, [{ role: 'user', content: 'synthetic' }], { signal: controller.signal }), /cancelled/u);
  assert.deepEqual(requests, ['http://127.0.0.1:5001/apply-template']);
});

test('コンテキストを超える入力でも有界な大きいtokenizer応答から実際の数を取得する', async () => {
  const tokens = Array.from({ length: 14_000 }, () => 123456);
  const count = createLocalModelTokenCountAdapter({ fetchImpl: async () => response({ tokens }) });
  assert.equal(await count({ ...config, token_count_response_field: 'tokens' }, 'long prompt'), tokens.length);
  const bounded = createLocalModelTokenCountAdapter({ maxResponseBytes: 100, fetchImpl: async () => response({ tokens }) });
  await assert.rejects(bounded({ ...config, token_count_response_field: 'tokens' }, 'long prompt'), /size limit/u);
});

test('retries transient tokenizer failure with bounded delays', async () => {
  const requests = [];
  const delays = [];
  const timeouts = [];
  const originalTimeout = AbortSignal.timeout;
  AbortSignal.timeout = (milliseconds) => { timeouts.push(milliseconds); return originalTimeout(milliseconds); };
  const messages = [
    { role: 'system', content: 'System: retain all instructions.' },
    { role: 'user', content: '日本語の依頼\nwith a second line' },
  ];
  const count = createLocalModelTokenCountAdapter({
    timeoutMs: 12_345,
    fetchImpl: async (url, init) => {
      requests.push({ url, body: init.body, signal: init.signal });
      if (requests.length < 3) throw new Error('offline');
      return response({ value: 8 });
    },
    sleepImpl: async (ms) => delays.push(ms),
  });
  try { assert.equal(await count({ ...config, protocol: 'openai-chat-completions' }, messages), 8); }
  finally { AbortSignal.timeout = originalTimeout; }
  assert.equal(requests.length, 3);
  assert.deepEqual(requests.map(({ body }) => body), Array(3).fill(JSON.stringify({ messages })),
    'retryは最初のmessages payloadをbyte単位でそのまま再送する');
  assert.deepEqual(timeouts, [12_345, 12_345, 12_345], '各試行へ設定上限のtimeoutを渡す');
  assert.ok(requests.every(({ signal }) => signal instanceof AbortSignal));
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
