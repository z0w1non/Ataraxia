import test from 'node:test';
import assert from 'node:assert/strict';
import { createMcpOAuthCredentialApplication } from '../../src/application/mcp-oauth-credential-application.js';

const server = { id: 'mcp-one', name: 'MCP', enabled: true, transport: 'streamable-http',
  endpoint: 'https://mcp.example.test/api', oauth_client_id: 'public-client' };
const metadata = { issuer: 'https://issuer.example.test', tokenEndpoint: 'https://issuer.example.test/token',
  revocationEndpoint: 'https://issuer.example.test/revoke', resourceUri: server.endpoint };
const fresh = { accessToken: 'access-old', refreshToken: 'refresh-old', tokenType: 'Bearer',
  expiresAt: '2026-12-07T12:00:30.000Z', grantedScopes: ['read'] };

function setup({ stored = fresh, response, hasOAuth = true, revokeResponses = [] } = {}) {
  const calls = [];
  const vault = {
    async hasOAuth() { return hasOAuth; },
    async getOAuth() { return stored ? { ...stored, ...metadata } : null; },
    async get() { return null; },
    async setOAuth(...args) { calls.push(['save', args[0], args[1], structuredClone(args[2]), structuredClone(args[3])]); },
    async deleteOAuth(...args) { calls.push(['delete-oauth', ...args]); return { deleted: true }; },
  };
  const postToken = async (...args) => { calls.push(['post', ...args]); return response ?? {
    status: 200, contentType: 'application/json', body: JSON.stringify({ access_token: 'access-new',
      refresh_token: 'refresh-new', token_type: 'Bearer', expires_in: 3600, scope: 'read' }),
  }; };
  const revokeToken = async (...args) => {
    calls.push(['revoke', ...args]);
    const result = revokeResponses.shift();
    if (result instanceof Error) throw result;
    return result ?? { status: 200, contentType: '', body: '' };
  };
  const app = createMcpOAuthCredentialApplication({ vault, postToken, revokeToken,
    saveClientId: async (...args) => { calls.push(['save-client-id', ...args]); },
    now: () => new Date('2026-12-07T12:00:00.000Z'), refreshSkewMs: 60_000 });
  return { app, calls };
}

test('returns a fresh OAuth access token without contacting token endpoint', async () => {
  const { app, calls } = setup({ stored: { ...fresh, expiresAt: '2026-12-07T12:05:00.000Z' } });
  assert.equal(await app.getAccessToken(server), 'access-old');
  assert.deepEqual(calls, []);
});

test('refreshes an expiring grant, rotates tokens and persists the encrypted credential record', async () => {
  const { app, calls } = setup();
  assert.equal(await app.getAccessToken(server), 'access-new');
  assert.equal(calls[0][0], 'post');
  assert.match(calls[0][3], /grant_type=refresh_token/u);
  assert.match(calls[0][3], /refresh_token=refresh-old/u);
  assert.equal(calls[1][0], 'save');
  assert.deepEqual(calls[1][3], { accessToken: 'access-new', refreshToken: 'refresh-new', tokenType: 'Bearer',
    expiresAt: '2026-12-07T13:00:00.000Z', grantedScopes: ['read'] });
});

test('preserves the existing refresh token when server omits a replacement', async () => {
  const { app, calls } = setup({ response: { status: 200, contentType: 'application/json',
    body: JSON.stringify({ access_token: 'access-new', token_type: 'Bearer', expires_in: 3600, scope: 'read' }) } });
  assert.equal(await app.getAccessToken(server), 'access-new');
  assert.equal(calls[1][3].refreshToken, 'refresh-old');
});

test('rejects expired grants without refresh tokens and invalid refresh responses without saving', async () => {
  const noRefresh = setup({ stored: { ...fresh, refreshToken: '', expiresAt: '2026-12-07T12:00:30.000Z' } });
  await assert.rejects(noRefresh.app.getAccessToken(server));
  assert.deepEqual(noRefresh.calls, []);
  const invalidResponse = setup({ response: { status: 400, contentType: 'application/json', body: '{}' } });
  await assert.rejects(invalidResponse.app.getAccessToken(server));
  assert.equal(invalidResponse.calls.filter(([kind]) => kind === 'save').length, 0);
});

test('uses Bearer vault when OAuth client is not configured', async () => {
  const { app, calls } = setup();
  assert.equal(await app.getAccessToken({ ...server, oauth_client_id: '' }), null);
  assert.deepEqual(calls, []);
});

test('coalesces concurrent refreshes for one server and client', async () => {
  let postCount = 0;
  let release;
  const vault = {
    async hasOAuth() { return true; }, async getOAuth() { return { ...fresh, ...metadata }; },
    async get() { return null; }, async setOAuth() {},
  };
  const app = createMcpOAuthCredentialApplication({ vault, now: () => new Date('2026-12-07T12:00:00.000Z'),
    postToken: async () => { postCount += 1; await new Promise((resolve) => { release = resolve; }); return {
      status: 200, contentType: 'application/json', body: JSON.stringify({ access_token: 'access-new',
        token_type: 'Bearer', expires_in: 3600, scope: 'read' }),
    }; } });
  const first = app.getAccessToken(server);
  const second = app.getAccessToken(server);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(postCount, 1);
  release();
  assert.deepEqual(await Promise.all([first, second]), ['access-new', 'access-new']);
});

test('revokes refresh and access tokens before deleting the local grant', async () => {
  const { app, calls } = setup();
  assert.deepEqual(await app.disconnect(server), { disconnected: true, serverId: server.id, clientId: 'public-client' });
  assert.deepEqual(calls.filter(([kind]) => kind === 'revoke').map(([, url, , body]) => [url, new URLSearchParams(body).get('token_type_hint')]), [
    ['https://issuer.example.test/revoke', 'refresh_token'], ['https://issuer.example.test/revoke', 'access_token'],
  ]);
  assert.deepEqual(calls.at(-2), ['save-client-id', server.id, '']);
  assert.deepEqual(calls.at(-1), ['delete-oauth', server, 'public-client']);
});

test('attempts both revocations and retains local grant when either remote revocation fails', async () => {
  const { app, calls } = setup({ revokeResponses: [{ status: 503 }, { status: 200 }] });
  await assert.rejects(app.disconnect(server), { code: 'MCP_OAUTH_REVOCATION_FAILED' });
  assert.equal(calls.filter(([kind]) => kind === 'revoke').length, 2);
  assert.equal(calls.some(([kind]) => kind === 'delete-oauth'), false);
  assert.equal(calls.some(([kind]) => kind === 'save-client-id'), false);
});

test('retains local OAuth grant if metadata has no revocation endpoint or the grant is missing', async () => {
  const { app, calls } = setup({ hasOAuth: false });
  assert.deepEqual(await app.disconnect(server), { disconnected: false });
  assert.equal(calls.length, 0);
  const noEndpointVault = {
    async hasOAuth() { return true; }, async getOAuth() { return { ...fresh, issuer: metadata.issuer,
      tokenEndpoint: metadata.tokenEndpoint, resourceUri: metadata.resourceUri }; },
    async get() { return null; }, async setOAuth() {}, async deleteOAuth() { throw new Error('must retain'); },
  };
  const noEndpointApp = createMcpOAuthCredentialApplication({ now: () => new Date('2026-12-07T12:00:00Z'), vault: noEndpointVault, postToken: async () => {}, revokeToken: async () => { throw new Error('must not call'); } });
  await assert.rejects(noEndpointApp.disconnect(server), { code: 'MCP_OAUTH_REVOCATION_UNAVAILABLE' });
});
