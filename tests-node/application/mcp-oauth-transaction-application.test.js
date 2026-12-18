import test from 'node:test';
import assert from 'node:assert/strict';
import { createMcpOAuthTransactionApplication } from '../../src/application/mcp-oauth-transaction-application.js';
import { createNodeMcpOAuthCryptoAdapter } from '../../src/platform/node-mcp-oauth-crypto.js';

const server = { id: 'oauth', name: 'OAuth server', enabled: true, transport: 'streamable-http',
  endpoint: 'https://resource.example.test/mcp', command_id: '', arguments: [] };
const metadata = { issuer: 'https://identity.example.test/', authorization_endpoint: 'https://identity.example.test/authorize',
  token_endpoint: 'https://identity.example.test/token', response_types_supported: ['code'], code_challenge_methods_supported: ['S256'] };
const stateBytes = Buffer.from('0123456789abcdef0123456789abcdef');
const verifierBytes = Buffer.from('abcdef0123456789abcdef0123456789');
const cryptoAdapter = createNodeMcpOAuthCryptoAdapter();

function fixture({ callback, postResponse, authorizationMetadata = metadata, now = () => new Date('2026-12-07T00:00:00.000Z') } = {}) {
  const calls = [];
  const saved = [];
  const handle = { id: 'listener-1' };
  const listener = {
    start: async (options) => { calls.push(['listen', options]); return { handle, redirectUri: 'http://127.0.0.1:54321/oauth/callback' }; },
    wait: async (actual, options) => { calls.push(['wait', actual, options]); return callback ?? `http://127.0.0.1:54321/oauth/callback?code=auth-code&state=${stateBytes.toString('base64url')}&iss=https%3A%2F%2Fidentity.example.test%2F`; },
    stop: async (actual) => { calls.push(['stop', actual]); },
  };
  const app = createMcpOAuthTransactionApplication({
    metadataApplication: { discover: async () => ({ issuer: metadata.issuer, authorizationServerMetadata: authorizationMetadata }) },
    listener,
    openAuthorizationPage: async (url) => { calls.push(['open', new URL(url)]); },
    postToken: async (url, headers, body, options) => {
      calls.push(['token', url, headers, new URLSearchParams(body), options]);
      return postResponse ?? { status: 200, contentType: 'application/json', body: JSON.stringify({
        access_token: 'access-token', refresh_token: 'refresh-token', token_type: 'Bearer', expires_in: 3600, scope: 'read',
      }) };
    },
    saveCredential: async (target, clientId, record, context) => { saved.push({ target, clientId, record: structuredClone(record), context }); },
    ...cryptoAdapter,
    createId: () => 'operation-12345678', randomBytes: (size) => size === 32 ? Buffer.from(stateBytes) : Buffer.alloc(size),
    now,
  });
  return { app, calls, saved };
}

test('OAuth transaction Application requires injected Node crypto ports', () => {
  assert.throws(() => createMcpOAuthTransactionApplication({
    metadataApplication: { discover: async () => ({}) },
    listener: { start: async () => ({}), wait: async () => '', stop: async () => {} },
    openAuthorizationPage: async () => {}, postToken: async () => ({}), saveCredential: async () => {},
    createId: () => 'operation-12345678',
  }), /requires metadata, callback, browser, token and credential ports/);
});

test('starts PKCE authorization only after metadata validation and callback listener readiness', async () => {
  const { app, calls } = fixture();
  const result = await app.begin({ server, clientId: 'registered-client', scopes: ['read'] });
  assert.deepEqual(result, { operationId: 'operation-12345678', serverId: 'oauth', clientId: 'registered-client', expiresAt: '2026-12-07T00:05:00.000Z' });
  assert.deepEqual(calls.map(([name]) => name), ['listen', 'open']);
  const opened = calls[1][1];
  assert.equal(opened.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(opened.searchParams.get('resource'), server.endpoint);
  assert.equal(opened.searchParams.get('redirect_uri'), 'http://127.0.0.1:54321/oauth/callback');
});

test('rejects unsafe authorization endpoints before opening the browser or starting a listener', async () => {
  for (const authorization_endpoint of ['file:///synthetic/report', 'javascript:alert(1)', 'http://identity.example.test/authorize']) {
    const { app, calls } = fixture({ authorizationMetadata: { ...metadata, authorization_endpoint } });
    await assert.rejects(app.begin({ server, clientId: 'registered-client', scopes: ['read'] }));
    assert.deepEqual(calls, []);
  }
});

test('validates the single callback, exchanges code with PKCE and stores tokens without returning them', async () => {
  const { app, calls, saved } = fixture();
  await app.begin({ server, clientId: 'registered-client', scopes: ['read'] });
  const result = await app.complete('operation-12345678');
  assert.deepEqual(result, { connected: true, serverId: 'oauth', clientId: 'registered-client', issuer: metadata.issuer,
    grantedScopes: ['read'], expiresAt: '2026-12-07T01:00:00.000Z' });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].record.accessToken, 'access-token');
  const tokenCall = calls.find(([name]) => name === 'token');
  assert.equal(tokenCall[3].get('code'), 'auth-code');
  assert.equal(tokenCall[3].get('grant_type'), 'authorization_code');
  assert.equal(calls.filter(([name]) => name === 'stop').length, 1);
  await assert.rejects(app.complete('operation-12345678'), /missing|consumed/i);
});

test('rejects forged callbacks before token exchange and always stops the listener', async () => {
  const { app, calls, saved } = fixture({ callback: 'http://127.0.0.1:54321/oauth/callback?code=auth-code&state=forged' });
  await app.begin({ server, clientId: 'registered-client', scopes: ['read'] });
  await assert.rejects(app.complete('operation-12345678'), /state/i);
  assert.equal(calls.some(([name]) => name === 'token'), false);
  assert.equal(saved.length, 0);
  assert.equal(calls.filter(([name]) => name === 'stop').length, 1);
});

test('counts token response size as UTF-8 bytes before parsing or saving credentials', async () => {
  const { app, calls, saved } = fixture({ postResponse: { status: 200, contentType: 'application/json', body: 'é'.repeat(32_769) } });
  await app.begin({ server, clientId: 'registered-client' });
  await assert.rejects(app.complete('operation-12345678'), /exceeds 64 KiB/);
  assert.equal(saved.length, 0);
  assert.equal(calls.filter(([name]) => name === 'stop').length, 1);
});

test('cancels and expires pending operations with listener cleanup and no token effects', async () => {
  const cancelled = fixture();
  await cancelled.app.begin({ server, clientId: 'registered-client' });
  assert.deepEqual(await cancelled.app.cancel('operation-12345678'), { cancelled: true });
  assert.equal(cancelled.calls.filter(([name]) => name === 'stop').length, 1);
  assert.equal(cancelled.saved.length, 0);

  const expired = fixture({ now: (() => { let step = 0; return () => new Date(step++ === 0 ? '2026-12-07T00:00:00.000Z' : '2026-12-07T00:06:00.000Z'); })() });
  await expired.app.begin({ server, clientId: 'registered-client' });
  await assert.rejects(expired.app.complete('operation-12345678'), /expired/i);
  assert.equal(expired.calls.some(([name]) => name === 'token'), false);
  assert.equal(expired.calls.filter(([name]) => name === 'stop').length, 1);
});
