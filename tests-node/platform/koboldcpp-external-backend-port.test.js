import test from 'node:test';
import assert from 'node:assert/strict';
import { createKoboldCppExternalBackendPort } from '../../src/platform/koboldcpp-external-backend-port.js';
import { createKoboldCppExternalBackendRuntime } from '../../src/composition/koboldcpp-external-backend-runtime.js';

const response = value => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });
const runtime = options => createKoboldCppExternalBackendRuntime({ id: 'kobold-external', mode: 'external',
  endpoint: 'http://127.0.0.1:5001', authorize: () => true, ...options });

test('explicit origins are restricted and no process control is exposed', () => {
  for (const endpoint of ['http://localhost:5001', 'http://127.1:5001', 'http://127.0.0.1:5001/path',
    'http://user:secret@127.0.0.1:5001', 'https://127.0.0.1:5001']) {
    assert.throws(() => runtime({ endpoint }), TypeError);
  }
  for (const endpoint of ['http://example.test', 'https://user:secret@example.test', 'https://example.test/?token=secret',
    'https://example.test/#secret', 'https://example.test/api']) {
    assert.throws(() => runtime({ mode: 'remote', endpoint }), TypeError);
  }
  const app = runtime({ mode: 'remote', endpoint: 'https://example.test' });
  assert.equal(app.status().mode, 'remote');
  assert.equal(app.start, undefined);
  assert.equal(app.stop, undefined);
  assert.equal(app.status().owned, false);
});

test('lifecycle authorizes before fetching fixed endpoints without credentials', async () => {
  const requests = [], permissions = [];
  const app = runtime({ authorize: request => { permissions.push(request); return true; }, fetchImpl: async (url, options) => {
    requests.push({ url, options });
    return response(url.endsWith('/version') ? { version: '1.0' } : { result: 'model' });
  } });
  assert.equal((await app.inspect()).condition, 'available');
  assert.equal(requests.length, 0);
  assert.equal((await app.connect()).state, 'connected');
  assert.deepEqual(permissions, [{ id: 'kobold-external', mode: 'external', action: 'connect' }]);
  assert.deepEqual(requests.map(item => item.url), ['http://127.0.0.1:5001/api/extra/version', 'http://127.0.0.1:5001/api/v1/model']);
  for (const { options } of requests) {
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    assert.deepEqual(options.headers, { accept: 'application/json' });
  }
  assert.equal((await app.disconnect()).state, 'stopped');
  let called = false;
  const denied = runtime({ authorize: () => false, fetchImpl: async () => { called = true; } });
  await assert.rejects(denied.connect(), { code: 'BACKEND_APPROVAL_REQUIRED' });
  assert.equal(called, false);
});

test('invalid models, oversized responses and network failures never connect or expose details', async () => {
  const invalid = runtime({ fetchImpl: async url => response(url.endsWith('/version') ? { version: '1' } : { result: 'koboldcpp/protected-model' }) });
  await assert.rejects(invalid.connect(), { code: 'BACKEND_NOT_READY' });
  assert.equal(invalid.status().state, 'stopped');
  const oversized = runtime({ maxResponseBytes: 8, fetchImpl: async () => response({ version: 'too long' }) });
  await assert.rejects(oversized.connect(), { code: 'BACKEND_PROBE_RESPONSE_TOO_LARGE' });
  const declared = runtime({ maxResponseBytes: 8, fetchImpl: async () => new Response('x', { headers: { 'content-length': '99' } }) });
  await assert.rejects(declared.connect(), { code: 'BACKEND_PROBE_RESPONSE_TOO_LARGE' });
  const failed = runtime({ mode: 'remote', endpoint: 'https://example.test', fetchImpl: async () => { throw new Error('secret'); } });
  await assert.rejects(failed.connect(), error => error.code === 'BACKEND_PROBE_FAILED' && !error.message.includes('secret'));
});

test('cancellation and timeout bound even a fetch that ignores its signal', async () => {
  let entered;
  const started = new Promise(resolve => { entered = resolve; });
  const app = runtime({ fetchImpl: async () => { entered(); return new Promise(() => {}); } });
  const controller = new AbortController();
  const connecting = app.connect({ signal: controller.signal });
  await started;
  controller.abort();
  await assert.rejects(connecting);
  assert.equal(app.status().state, 'stopped');
  const timed = runtime({ timeoutMs: 10, fetchImpl: async () => new Promise(() => {}) });
  await assert.rejects(timed.connect(), { code: 'BACKEND_PROBE_TIMEOUT' });
});

test('port refuses a descriptor from a different connection mode', async () => {
  const port = createKoboldCppExternalBackendPort({ mode: 'external', endpoint: 'http://127.0.0.1:5001',
    fetchImpl: async () => { throw new Error('must not fetch'); } });
  await assert.rejects(port.probe({ mode: 'remote' }), TypeError);
  assert.deepEqual(Object.keys(port).sort(), ['inspect', 'probe']);
});

test('rejects redirect, oversized response and non-HTTPS remote endpoint', async () => {
  assert.throws(() => runtime({ mode: 'remote', endpoint: 'http://example.test' }), TypeError);
  const app = runtime({ maxResponseBytes: 4, fetchImpl: async (_url, options) => {
    assert.equal(options.redirect, 'error');
    return response({ version: '1' });
  } });
  await assert.rejects(app.connect(), { code: 'BACKEND_PROBE_RESPONSE_TOO_LARGE' });
});
