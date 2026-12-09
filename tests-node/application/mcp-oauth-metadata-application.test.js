import test from 'node:test';
import assert from 'node:assert/strict';
import { createMcpOAuthMetadataApplication } from '../../src/application/mcp-oauth-metadata-application.js';

const server = { id: 'oauth', name: 'OAuth server', enabled: true, transport: 'streamable-http',
  endpoint: 'https://resource.example.test/mcp/v1', command_id: '', arguments: [] };
const issuer = 'https://identity.example.test/tenant';
const protectedMetadata = { resource: 'https://resource.example.test/mcp/v1', authorization_servers: [issuer] };
const authMetadata = { issuer, authorization_endpoint: 'https://identity.example.test/authorize',
  token_endpoint: 'https://identity.example.test/token', response_types_supported: ['code'], code_challenge_methods_supported: ['S256'] };

test('discovers and validates protected-resource then authorization-server metadata through an injected port', async () => {
  const calls = [];
  const app = createMcpOAuthMetadataApplication({ getMetadata: async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/mcp/v1')) return { status: 200, contentType: 'application/json; charset=utf-8', body: JSON.stringify(protectedMetadata) };
    if (url.endsWith('/.well-known/oauth-authorization-server/tenant')) return { status: 200, contentType: 'application/json', body: JSON.stringify(authMetadata) };
    return { status: 404, contentType: 'application/json', body: '{}' };
  } });
  const result = await app.discover(server);
  assert.deepEqual(result.authorizationServers, [issuer]);
  assert.equal(result.protectedResourceMetadata.resource, protectedMetadata.resource);
  assert.equal(result.authorizationServerMetadata.issuer, issuer);
  assert.equal(calls[0].options.signal, undefined);
  assert.equal(calls.length, 2);
});

test('tries bounded 404 alternatives and rejects malformed transport envelopes before accepting metadata', async () => {
  const calls = [];
  const valid = createMcpOAuthMetadataApplication({ getMetadata: async (url) => {
    calls.push(url);
    return url.endsWith('oauth-protected-resource')
      ? { status: 200, contentType: 'application/json', body: JSON.stringify(protectedMetadata) }
      : { status: 404, contentType: 'text/plain', body: '' };
  } });
  const result = await valid.discoverProtectedResource(server);
  assert.deepEqual(result.authorization_servers, [issuer]);
  assert.equal(calls.length, 2);

  for (const response of [
    { status: 200, contentType: 'text/html', body: '{}' },
    { status: 200, contentType: 'application/json', body: '{' },
    { status: 200, contentType: 'application/json', body: 'x'.repeat(65_537) },
    { status: 503, contentType: 'application/json', body: '{}' },
  ]) {
    const app = createMcpOAuthMetadataApplication({ getMetadata: async () => response });
    await assert.rejects(app.discoverProtectedResource(server));
  }
});

test('refuses metadata with wrong issuer or no PKCE S256 before returning discovery', async () => {
  for (const candidate of [
    { ...authMetadata, issuer: 'https://attacker.example/' },
    { ...authMetadata, code_challenge_methods_supported: ['plain'] },
  ]) {
    const app = createMcpOAuthMetadataApplication({ getMetadata: async (url) => ({
      status: 200,
      contentType: 'application/json',
      body: url.includes('oauth-protected-resource') ? JSON.stringify(protectedMetadata) : JSON.stringify(candidate),
    }) });
    await assert.rejects(app.discover(server));
  }
});
