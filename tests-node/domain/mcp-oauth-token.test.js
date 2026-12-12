import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMcpOAuthRevocationRequest,
  createMcpOAuthTokenRequest,
  parseMcpOAuthTokenResponse,
} from '../../src/domain/mcp-oauth-token.js';

const tokenEndpoint = 'https://identity.example.test/token';
const clientId = 'registered-client';
const redirectUri = 'http://127.0.0.1:54321/oauth/callback';
const resourceUri = 'https://resource.example.test/mcp';
const requestedScopes = ['read', 'tools:call'];
const now = new Date('2026-12-07T00:00:00.000Z');

test('builds authorization-code and refresh grants as bounded form data with resource and scope', () => {
  const authorization = createMcpOAuthTokenRequest({ tokenEndpoint, clientId, grantType: 'authorization_code',
    grantValues: { code: 'opaque-code', redirect_uri: redirectUri, code_verifier: 'v'.repeat(43) }, resourceUri, requestedScopes });
  const body = new URLSearchParams(authorization.body);
  assert.equal(authorization.url, tokenEndpoint);
  assert.equal(body.get('grant_type'), 'authorization_code');
  assert.equal(body.get('client_id'), clientId);
  assert.equal(body.get('code'), 'opaque-code');
  assert.equal(body.get('code_verifier'), 'v'.repeat(43));
  assert.equal(body.get('resource'), resourceUri);
  assert.equal(body.get('scope'), requestedScopes.join(' '));
  assert.equal(authorization.headers['Content-Type'], 'application/x-www-form-urlencoded');
  const refresh = new URLSearchParams(createMcpOAuthTokenRequest({ tokenEndpoint, clientId, grantType: 'refresh_token',
    grantValues: { refresh_token: 'refresh-value' }, resourceUri, requestedScopes }).body);
  assert.equal(refresh.get('grant_type'), 'refresh_token');
  assert.equal(refresh.get('refresh_token'), 'refresh-value');
});

test('rejects unsupported grant fields, malformed tokens and unsafe endpoints before the HTTP port', () => {
  for (const input of [
    { tokenEndpoint, clientId, grantType: 'password', grantValues: {}, resourceUri, requestedScopes },
    { tokenEndpoint, clientId, grantType: 'authorization_code', grantValues: { code: 'code', redirect_uri: redirectUri }, resourceUri, requestedScopes },
    { tokenEndpoint, clientId, grantType: 'refresh_token', grantValues: { refresh_token: 'bad token' }, resourceUri, requestedScopes },
    { tokenEndpoint: 'http://identity.example.test/token', clientId, grantType: 'refresh_token', grantValues: { refresh_token: 'r' }, resourceUri, requestedScopes },
    { tokenEndpoint, clientId, grantType: 'refresh_token', grantValues: { refresh_token: 'r', extra: 'x' }, resourceUri, requestedScopes },
  ]) assert.throws(() => createMcpOAuthTokenRequest(input));
});

test('validates bearer token type, expiry and exact requested scopes and returns a bounded credential record', () => {
  const result = parseMcpOAuthTokenResponse(JSON.stringify({ access_token: 'access.token-123', token_type: 'Bearer',
    expires_in: 3600, refresh_token: 'refresh.token-123', scope: 'read tools:call' }), requestedScopes, now);
  assert.deepEqual(result, {
    accessToken: 'access.token-123', refreshToken: 'refresh.token-123', tokenType: 'Bearer',
    expiresAt: '2026-12-07T01:00:00.000Z', grantedScopes: requestedScopes,
  });
  for (const candidate of [
    { access_token: 'bad token', token_type: 'Bearer', expires_in: 30 },
    { access_token: 'access', token_type: 'Basic', expires_in: 30 },
    { access_token: 'access', token_type: 'Bearer', expires_in: 0 },
    { access_token: 'access', token_type: 'Bearer', expires_in: 30, scope: 'read admin' },
    { access_token: 'access', token_type: 'Bearer', expires_in: 30, scope: 'read' },
    { access_token: 'access', token_type: 'Bearer', expires_in: 30, scope: 'read read tools:call' },
  ]) assert.throws(() => parseMcpOAuthTokenResponse(JSON.stringify(candidate), requestedScopes, now));
  assert.throws(() => parseMcpOAuthTokenResponse('é'.repeat(32_769), requestedScopes, now), /64 KiB/);
});

test('builds bounded token revocation requests for the registered client and token hint', () => {
  const request = createMcpOAuthRevocationRequest({ revocationEndpoint: 'https://identity.example.test/revoke',
    clientId, token: 'refresh.token-123', tokenTypeHint: 'refresh_token' });
  const body = new URLSearchParams(request.body);
  assert.equal(request.url, 'https://identity.example.test/revoke');
  assert.equal(body.get('client_id'), clientId);
  assert.equal(body.get('token'), 'refresh.token-123');
  assert.equal(body.get('token_type_hint'), 'refresh_token');
  for (const input of [
    { revocationEndpoint: 'http://identity.example.test/revoke', clientId, token: 't', tokenTypeHint: 'access_token' },
    { revocationEndpoint: 'https://identity.example.test/revoke', clientId, token: 'bad\r\nvalue', tokenTypeHint: 'access_token' },
    { revocationEndpoint: 'https://identity.example.test/revoke', clientId, token: 't', tokenTypeHint: 'id_token' },
  ]) assert.throws(() => createMcpOAuthRevocationRequest(input));
});
