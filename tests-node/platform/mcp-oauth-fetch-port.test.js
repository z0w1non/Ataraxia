import test from 'node:test';
import assert from 'node:assert/strict';
import { createMcpOAuthFetchPort } from '../../src/platform/mcp-oauth-fetch-port.js';

function response(status, body, contentType = 'application/json') {
  return { status, headers: { get(name) { return name.toLowerCase() === 'content-type' ? contentType : null; } },
    async text() { return body; }, body: { async cancel() {} } };
}

test('fetches bounded OAuth metadata and posts a form token request without following redirects', async () => {
  const calls = [];
  const port = createMcpOAuthFetchPort({ fetchImpl: async (...args) => { calls.push(args); return response(200, '{}'); } });
  assert.deepEqual(await port.getMetadata('https://issuer.example.test/.well-known/oauth-authorization-server'),
    { status: 200, contentType: 'application/json', body: '{}' });
  assert.deepEqual(await port.postToken('https://issuer.example.test/token', {
    'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json',
  }, 'grant_type=refresh_token', { timeoutMs: 15_000, maxResponseBytes: 65_536 }),
  { status: 200, contentType: 'application/json', body: '{}' });
  assert.equal(calls[0][1].method, 'GET');
  assert.equal(calls[0][1].redirect, 'manual');
  assert.equal(calls[1][1].method, 'POST');
  assert.equal(calls[1][1].redirect, 'manual');
  assert.equal(calls[1][1].body, 'grant_type=refresh_token');
});

test('rejects redirect, oversized response and non-HTTPS external endpoint', async () => {
  const port = createMcpOAuthFetchPort({ fetchImpl: async () => response(302, '') });
  await assert.rejects(port.getMetadata('https://issuer.example.test/metadata'));
  const large = createMcpOAuthFetchPort({ fetchImpl: async () => response(200, 'x'.repeat(65_537)) });
  await assert.rejects(large.getMetadata('https://issuer.example.test/metadata'));
  await assert.rejects(port.postToken('http://issuer.example.test/token', {
    'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json',
  }, 'grant_type=refresh_token'));
});

test('allows cleartext OAuth endpoint only for IPv4 loopback', async () => {
  let called = false;
  const port = createMcpOAuthFetchPort({ fetchImpl: async () => { called = true; return response(200, '{}'); } });
  await port.getMetadata('http://127.0.0.1:8090/.well-known/oauth-authorization-server');
  assert.equal(called, true);
});

test('posts revocation form data through the bounded redirect-rejecting port', async () => {
  let call;
  const port = createMcpOAuthFetchPort({ fetchImpl: async (...args) => { call = args; return response(200, ''); } });
  const result = await port.revokeToken('https://issuer.example.test/revoke', {
    'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json',
  }, 'token=synthetic&token_type_hint=access_token');
  assert.equal(result.status, 200);
  assert.equal(call[1].method, 'POST');
  assert.equal(call[1].redirect, 'manual');
  assert.equal(call[1].body, 'token=synthetic&token_type_hint=access_token');
});
