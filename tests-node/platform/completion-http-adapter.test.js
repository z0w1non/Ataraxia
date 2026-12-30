import test from 'node:test';
import assert from 'node:assert/strict';
import { createCompletionHttpAdapter } from '../../src/platform/completion-http-adapter.js';

function config(overrides = {}) {
  return { api_server: 'http://127.0.0.1:5001', generate_path: '/v1/chat/completions', ...overrides };
}

test('llama.cpp receives its repeat penalty name without internal context budget fields', async () => {
  const bodies = [];
  const send = createCompletionHttpAdapter({ fetchImpl: async (_url, options) => {
    bodies.push(JSON.parse(options.body));
    return new Response('{}', { headers: { 'content-type': 'application/json' } });
  } });
  const request = { messages: [], context_size: 8192, repetition_penalty: 1.15, top_k: 40 };
  await send(config({ local_backend: 'llama-cpp', protocol: 'openai-chat-completions', token_count_request_format: 'llama-cpp' }), request);
  assert.deepEqual(bodies[0], { messages: [], repeat_penalty: 1.15, top_k: 40 });
  await send(config({ protocol: 'koboldcpp' }), request);
  assert.deepEqual(bodies[1], { messages: [], repetition_penalty: 1.15, top_k: 40 });
  assert.equal(request.context_size, 8192);
});

test('posts JSON to the configured endpoint with bounded timeout and no redirects', async () => {
  const calls = [];
  const send = createCompletionHttpAdapter({
    fetchImpl: async (...args) => {
      calls.push(args);
      return new Response('{"choices":[]}', { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  const request = { messages: [{ role: 'user', content: 'hello' }], stream: false };
  const response = await send(config(), request);
  assert.deepEqual(response, { choices: [] });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'http://127.0.0.1:5001/v1/chat/completions');
  assert.equal(calls[0][1].method, 'POST');
  assert.equal(calls[0][1].redirect, 'error');
  assert.equal(calls[0][1].headers['content-type'], 'application/json; charset=utf-8');
  assert.equal(calls[0][1].body, JSON.stringify(request));
  assert.ok(calls[0][1].signal instanceof AbortSignal);
});

test('rejects unsafe server and endpoint values before invoking fetch', async () => {
  let calls = 0;
  const send = createCompletionHttpAdapter({ fetchImpl: async () => { calls += 1; } });
  for (const value of [
    config({ api_server: 'file:///tmp/model' }),
    config({ api_server: 'http://user:password@127.0.0.1' }),
    config({ api_server: 'http://127.0.0.1?token=x' }),
    config({ generate_path: '/../admin' }),
    config({ generate_path: '//other-host/path' }),
  ]) await assert.rejects(send(value, {}));
  assert.equal(calls, 0);
});

test('rejects non-success status, non-JSON response, malformed JSON, and non-object JSON', async () => {
  const cases = [
    new Response('failure', { status: 503 }),
    new Response('plain', { status: 200, headers: { 'content-type': 'text/plain' } }),
    new Response('{', { status: 200, headers: { 'content-type': 'application/json' } }),
    new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } }),
  ];
  for (const result of cases) {
    const send = createCompletionHttpAdapter({ fetchImpl: async () => result });
    await assert.rejects(send(config(), {}));
  }
});

test('rejects oversized response bodies and invalid adapter dependencies', async () => {
  const send = createCompletionHttpAdapter({ fetchImpl: async () => new Response('{"value":"123456"}', {
    status: 200, headers: { 'content-type': 'application/json' },
  }), maxResponseBytes: 8 });
  await assert.rejects(send(config(), {}), /size limit/i);
  assert.throws(() => createCompletionHttpAdapter({ fetchImpl: null }), /fetch/i);
  assert.throws(() => createCompletionHttpAdapter({ fetchImpl: async () => {}, maxResponseBytes: 0 }), /size/i);
});

test('aborts an in-flight completion request when its configured timeout expires', async () => {
  const send = createCompletionHttpAdapter({
    timeoutMs: 5,
    fetchImpl: (_url, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true });
    }),
  });
  const pending = send(config(), {});
  // AbortSignal.timeout はイベントループを維持しないため、失敗期限だけを保持する。
  let deadline;
  try {
    await Promise.race([assert.rejects(pending, /timed out|abort/i),
      new Promise((_, reject) => { deadline = setTimeout(() => reject(new Error('取消期限を超過しました。')), 1000); })]);
  } finally { clearTimeout(deadline); }
});

test('aborts a completion request when the owning UI operation is canceled', async () => {
  const controller = new AbortController();
  let requestSignal;
  const send = createCompletionHttpAdapter({ fetchImpl: (_url, options) => new Promise((_resolve, reject) => {
    requestSignal = options.signal;
    options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true });
  }) });
  const pending = send(config(), {}, { signal: controller.signal });
  const rejected = assert.rejects(pending);
  controller.abort(new DOMException('Canceled by user', 'AbortError'));
  await rejected;
  assert.equal(requestSignal.aborted, true);
});
