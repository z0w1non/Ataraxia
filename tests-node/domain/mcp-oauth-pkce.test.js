import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {
  createMcpOAuthAuthorizationRequest as createAuthorizationRaw,
  parseMcpOAuthCallback as parseCallbackRaw,
} from '../../src/domain/mcp-oauth-pkce.js';
import { createNodeMcpOAuthCryptoAdapter } from '../../src/platform/node-mcp-oauth-crypto.js';

const authorizationEndpoint = 'https://identity.example.test/authorize?tenant=demo';
const redirectUri = 'http://127.0.0.1:54321/oauth/callback';
const resourceUri = 'https://resource.example.test/mcp';
const clientId = 'registered-client';
const scopeValues = ['read', 'tools:call'];
const byteSequence = (start) => Buffer.from(Array.from({ length: 32 }, (_value, index) => (start + index) % 256));
const randomBytes = (() => { const values = [byteSequence(1), byteSequence(33)]; return () => values.shift(); })();
const cryptoAdapter = createNodeMcpOAuthCryptoAdapter();
const createMcpOAuthAuthorizationRequest = (input) => createAuthorizationRaw({ ...input, hashBase64Url: cryptoAdapter.hashBase64Url });
const parseMcpOAuthCallback = (input) => parseCallbackRaw({ ...input, secureEqual: cryptoAdapter.secureEqual });

test('PKCE Domainとtransaction ApplicationはNode cryptoとBufferを直接参照しない', async () => {
  const source = await readFile(new URL('../../src/domain/mcp-oauth-pkce.js', import.meta.url), 'utf8');
  const applicationSource = await readFile(new URL('../../src/application/mcp-oauth-transaction-application.js', import.meta.url), 'utf8');
  const tokenSource = await readFile(new URL('../../src/domain/mcp-oauth-token.js', import.meta.url), 'utf8');
  const serverSource = await readFile(new URL('../../src/domain/mcp-server.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /node:crypto|\bBuffer\b/u);
  assert.doesNotMatch(applicationSource, /node:crypto|\bBuffer\b/u);
  assert.doesNotMatch(tokenSource, /\bBuffer\b/u);
  assert.doesNotMatch(serverSource, /\bBuffer\b/u);
  assert.throws(() => createAuthorizationRaw({ authorizationEndpoint, clientId, redirectUri,
    resourceUri, randomBytes: () => new Uint8Array(32) }), /hashBase64Url/);
  assert.throws(() => parseCallbackRaw({ callbackUrl: `${redirectUri}?code=x&state=abcdefghijklmnopqrstuvwxyz0123456789_-`,
    redirectUri, expectedState: 'abcdefghijklmnopqrstuvwxyz0123456789_-' }), /secureEqual/);
});

test('creates an Authorization Code request with unpredictable state, PKCE S256, resource, redirect and scopes', () => {
  const request = createMcpOAuthAuthorizationRequest({ authorizationEndpoint, clientId, redirectUri, resourceUri,
    scopes: scopeValues, randomBytes });
  const verifier = byteSequence(33).toString('base64url');
  const expectedChallenge = createHash('sha256').update(verifier, 'ascii').digest('base64url');
  const url = new URL(request.authorizationUrl);
  assert.equal(url.searchParams.get('tenant'), 'demo');
  assert.equal(url.searchParams.get('response_type'), 'code');
  assert.equal(url.searchParams.get('client_id'), clientId);
  assert.equal(url.searchParams.get('redirect_uri'), redirectUri);
  assert.equal(url.searchParams.get('code_challenge'), expectedChallenge);
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('resource'), resourceUri);
  assert.equal(url.searchParams.get('scope'), scopeValues.join(' '));
  assert.equal(request.codeVerifier, verifier);
  assert.match(request.state, /^[A-Za-z0-9_-]{43}$/u);
});

test('validates redirect, client, scope and reserved authorization query parameters before random generation', () => {
  let randomCalls = 0;
  const fixed = () => { randomCalls += 1; return byteSequence(randomCalls); };
  for (const input of [
    { authorizationEndpoint, clientId: '', redirectUri, resourceUri, scopes: [] },
    { authorizationEndpoint, clientId, redirectUri: 'http://192.0.2.1:54321/callback', resourceUri, scopes: [] },
    { authorizationEndpoint, clientId, redirectUri: 'http://127.0.0.1/callback', resourceUri, scopes: [] },
    { authorizationEndpoint: 'https://id.test/authorize?state=attacker', clientId, redirectUri, resourceUri, scopes: [] },
    { authorizationEndpoint, clientId, redirectUri, resourceUri, scopes: ['bad scope'] },
    { authorizationEndpoint, clientId, redirectUri, resourceUri, scopes: Array(33).fill('read') },
  ]) assert.throws(() => createMcpOAuthAuthorizationRequest({ ...input, randomBytes: fixed }));
  assert.equal(randomCalls, 0);
});

test('clears the first random byte sequence if generating the verifier fails', () => {
  const stateBytes = new Uint8Array(32).fill(91);
  let calls = 0;
  assert.throws(() => createMcpOAuthAuthorizationRequest({ authorizationEndpoint, clientId, redirectUri, resourceUri,
    randomBytes: () => { calls += 1; if (calls === 1) return stateBytes; throw new Error('random source unavailable'); } }));
  assert.deepEqual([...stateBytes], Array(32).fill(0));
});

test('accepts one callback code only when its exact loopback route, state and issuer match', () => {
  const callback = parseMcpOAuthCallback({
    callbackUrl: `${redirectUri}?code=opaque-code&state=abcdefghijklmnopqrstuvwxyz0123456789_-&iss=https%3A%2F%2Fidentity.example.test%2Ftenant`,
    redirectUri,
    expectedState: 'abcdefghijklmnopqrstuvwxyz0123456789_-',
    expectedIssuer: 'https://identity.example.test/tenant',
    issuerRequired: true,
  });
  assert.deepEqual(callback, { code: 'opaque-code', issuer: 'https://identity.example.test/tenant', error: '' });
});

test('rejects forged, duplicated, malformed or mismatched callbacks and safely returns authorization errors', () => {
  const base = { redirectUri, expectedState: 'abcdefghijklmnopqrstuvwxyz0123456789_-', expectedIssuer: 'https://identity.example.test/tenant' };
  for (const callbackUrl of [
    `${redirectUri}?code=opaque&state=attacker`,
    `${redirectUri}?code=one&code=two&state=abcdefghijklmnopqrstuvwxyz0123456789_-`,
    `${redirectUri}?code=opaque&state=abcdefghijklmnopqrstuvwxyz0123456789_-&iss=https%3A%2F%2Fattacker.test`,
    `http://127.0.0.1:54321/other?code=opaque&state=abcdefghijklmnopqrstuvwxyz0123456789_-`,
    `${redirectUri}?code=%ZZ&state=abcdefghijklmnopqrstuvwxyz0123456789_-`,
    `${redirectUri}?code=opaque&state=abcdefghijklmnopqrstuvwxyz0123456789_-&error=access_denied`,
  ]) assert.throws(() => parseMcpOAuthCallback({ ...base, callbackUrl }));
  assert.deepEqual(parseMcpOAuthCallback({ ...base, callbackUrl: `${redirectUri}?error=access_denied&state=abcdefghijklmnopqrstuvwxyz0123456789_-` }), {
    code: '', issuer: '', error: 'access_denied',
  });
});
