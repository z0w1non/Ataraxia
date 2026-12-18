import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkspaceEmbeddingPort } from '../../src/platform/workspace-embedding-port.js';

function response(data) {
  const body = JSON.stringify({ data });
  return { status: 200, ok: true, headers: new Headers({ 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(body)) }),
    text: async () => body };
}

test('classifies service unavailability without masking cancellation or invalid responses', async () => {
  const profile = { host: 'localhost', port: 5001, embedding_model_id: 'embed' };
  const offline = createWorkspaceEmbeddingPort({ fetchImpl: async () => { throw new TypeError('connection refused'); } });
  await assert.rejects(offline(profile, ['query']), { code: 'WORKSPACE_EMBEDDING_UNAVAILABLE' });
  const busy = createWorkspaceEmbeddingPort({ fetchImpl: async () => ({ status: 503, ok: false, headers: new Headers() }) });
  await assert.rejects(busy(profile, ['query']), { code: 'WORKSPACE_EMBEDDING_UNAVAILABLE' });
  const bad = createWorkspaceEmbeddingPort({ fetchImpl: async () => response([{ index: 0, embedding: [] }]) });
  await assert.rejects(bad(profile, ['query']), (error) => error instanceof TypeError && error.code !== 'WORKSPACE_EMBEDDING_UNAVAILABLE');
});

test('sends bounded embedding batches only to the selected loopback profile and restores vector order', async () => {
  const calls = [];
  const embed = createWorkspaceEmbeddingPort({ timeoutMs: 5_000, fetchImpl: async (url, options) => {
    calls.push({ url: String(url), options, payload: JSON.parse(options.body) });
    const { input } = JSON.parse(options.body);
    return response(input.map((_, index) => ({ index: input.length - index - 1, embedding: [input.length - index, 1] })));
  } });
  const texts = Array.from({ length: 33 }, (_, index) => `reference ${index}`);
  const result = await embed({ host: '127.0.0.1', port: 5001, embedding_model_id: 'local/embed', embedding_path: '/v1/embeddings' }, texts);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls.map(({ url }) => url), ['http://127.0.0.1:5001/v1/embeddings', 'http://127.0.0.1:5001/v1/embeddings']);
  assert.deepEqual(calls.map(({ options }) => JSON.parse(options.body).input.length), [32, 1]);
  assert.deepEqual(calls.map(({ payload }) => payload), [
    { model: 'local/embed', input: texts.slice(0, 32) },
    { model: 'local/embed', input: texts.slice(32) },
  ], 'every batch must preserve the selected model and exact source text order');
  assert.ok(calls.every(({ options }) => options.signal instanceof AbortSignal && !options.signal.aborted),
    'each request must use a live bounded-timeout signal');
  assert.equal(calls[0].options.redirect, 'error');
  assert.deepEqual(result[0], [1, 1]);
  assert.deepEqual(result[31], [32, 1]);
  assert.deepEqual(result[32], [1, 1]);
});

test('両方の会話protocolを持つ接続profileで同じloopback Embedding endpointを利用できる', async () => {
  const calls = [];
  const embed = createWorkspaceEmbeddingPort({ fetchImpl: async (url, options) => {
    calls.push({ url: String(url), payload: JSON.parse(options.body) });
    return response([{ index: 0, embedding: [0.25, 0.75] }]);
  } });
  for (const [protocol, host, port] of [
    ['koboldcpp', '127.0.0.1', 5001],
    ['openai-chat-completions', 'localhost', 5002],
  ]) {
    const result = await embed({ protocol, host, port, embedding_model_id: 'local/embed', embedding_path: '/v1/embeddings' }, ['local query']);
    assert.deepEqual(result, [[0.25, 0.75]]);
  }
  assert.deepEqual(calls, [
    { url: 'http://127.0.0.1:5001/v1/embeddings', payload: { model: 'local/embed', input: ['local query'] } },
    { url: 'http://localhost:5002/v1/embeddings', payload: { model: 'local/embed', input: ['local query'] } },
  ]);
});

test('rejects remote profile, invalid vectors, and overlong input without fallback', async () => {
  let calls = 0;
  const embed = createWorkspaceEmbeddingPort({ fetchImpl: async () => { calls += 1; return response([{ index: 0, embedding: [1] }]); } });
  await assert.rejects(embed({ host: '192.168.1.5', port: 5001, embedding_model_id: 'embed' }, ['query']), /loopback/u);
  await assert.rejects(embed({ host: 'localhost', port: 5001, embedding_model_id: 'embed' }, ['x'.repeat(16_385)]), /16,384/u);
  const invalid = createWorkspaceEmbeddingPort({ fetchImpl: async () => response([{ index: 0, embedding: [Number.NaN] }]) });
  await assert.rejects(invalid({ host: 'localhost', port: 5001, embedding_model_id: 'embed' }, ['query']), /vector/u);
  assert.equal(calls, 0);
});

test('cancels an active embedding fetch and does not start a later batch', async () => {
  const controller = new AbortController();
  let requestSignal;
  let calls = 0;
  const embed = createWorkspaceEmbeddingPort({ fetchImpl: async (_url, options) => {
    calls += 1;
    requestSignal = options.signal;
    return new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true }));
  } });
  const pending = embed({ host: 'localhost', port: 5001, embedding_model_id: 'embed' }, Array.from({ length: 33 }, (_, i) => `text ${i}`),
    { signal: controller.signal });
  await new Promise((resolve) => setImmediate(resolve));
  controller.abort(new DOMException('Search cancelled.', 'AbortError'));
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(requestSignal.aborted, true);
  assert.equal(calls, 1);
});
