import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalWebRequestApi } from '../../src/platform/local-web-request-api.js';

test('更新APIは同一オリジンの認証済みJSONだけを転送する', async () => {
  let calls = 0, reads = 0;
  const app = { submit: async () => { calls++; return { status: 'running' }; },
    get: () => { calls++; return {}; }, cancel: () => { calls++; return {}; } };
  const origin = 'http://127.0.0.1:1234';
  const api = createLocalWebRequestApi({ origin, token: 'secret', application: app });
  const headers = { host: '127.0.0.1:1234', origin, authorization: 'Bearer secret', 'content-type': 'application/json' };
  const request = { method: 'POST', url: '/api/request/submit', headers,
    readBody: async () => { reads++; return '{"request":"hello"}'; } };
  for (const change of [{ origin: undefined }, { origin: 'http://evil.test' }, { authorization: 'Bearer wrong' },
    { host: 'evil.test' }, { 'content-type': 'text/plain' }]) {
    assert.notEqual((await api({ ...request, headers: { ...headers, ...change } })).status, 200);
  }
  assert.equal(calls, 0); assert.equal(reads, 0);
  assert.equal((await api(request)).status, 200);
  assert.equal(calls, 1);
  assert.equal((await api({ ...request, readBody: async () => '{' })).status, 400);
  assert.equal((await api({ ...request, url: '/api/request/command' })).status, 404);
});
