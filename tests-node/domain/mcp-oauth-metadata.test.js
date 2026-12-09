import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getMcpAuthorizationServerMetadataUrls,
  getMcpAuthorizationServerIssuers,
  getMcpProtectedResourceMetadataUrls,
  validateMcpAuthorizationServerMetadata,
  validateMcpProtectedResourceMetadata,
} from '../../src/domain/mcp-oauth-metadata.js';

const server = { id: 'oauth', name: 'OAuth server', enabled: true, transport: 'streamable-http',
  endpoint: 'https://resource.example.test/mcp/v1', command_id: '', arguments: [] };
const issuer = 'https://identity.example.test/tenant';
const metadata = {
  issuer,
  authorization_endpoint: 'https://identity.example.test/authorize',
  token_endpoint: 'https://identity.example.test/token',
  revocation_endpoint: 'https://identity.example.test/revoke',
  response_types_supported: ['code'],
  code_challenge_methods_supported: ['S256'],
};

test('builds bounded protected-resource and authorization-server discovery candidates', () => {
  assert.deepEqual(getMcpProtectedResourceMetadataUrls(server), [
    'https://resource.example.test/.well-known/oauth-protected-resource/mcp/v1',
    'https://resource.example.test/.well-known/oauth-protected-resource',
  ]);
  assert.deepEqual(getMcpProtectedResourceMetadataUrls(server, 'Bearer realm="mcp", resource_metadata="https://identity.example.test/prm"'), [
    'https://identity.example.test/prm',
    'https://resource.example.test/.well-known/oauth-protected-resource/mcp/v1',
    'https://resource.example.test/.well-known/oauth-protected-resource',
  ]);
  assert.deepEqual(getMcpAuthorizationServerMetadataUrls(issuer), [
    'https://identity.example.test/.well-known/oauth-authorization-server/tenant',
    'https://identity.example.test/tenant/.well-known/openid-configuration',
  ]);
});

test('validates advertised issuers and authorization-server metadata before authorization', () => {
  const protectedMetadata = validateMcpProtectedResourceMetadata({ authorization_servers: [issuer] });
  assert.deepEqual(getMcpAuthorizationServerIssuers(protectedMetadata), [issuer]);
  assert.deepEqual(validateMcpAuthorizationServerMetadata(metadata, issuer), metadata);
  assert.throws(() => validateMcpAuthorizationServerMetadata({ ...metadata, issuer: 'https://attacker.example/' }, issuer), /issuer/i);
  assert.throws(() => validateMcpAuthorizationServerMetadata({ ...metadata, code_challenge_methods_supported: ['plain'] }, issuer), /S256/i);
  assert.throws(() => validateMcpAuthorizationServerMetadata({ ...metadata, response_types_supported: ['token'] }, issuer), /code/i);
});

test('rejects ambiguous, unsafe, oversized, or structurally invalid discovery metadata', () => {
  assert.throws(() => getMcpProtectedResourceMetadataUrls(server, 'Bearer resource_metadata="https://id.test/a", resource_metadata="https://id.test/b"'), /ambiguous/i);
  assert.throws(() => getMcpProtectedResourceMetadataUrls(server, `Bearer ${'x'.repeat(8193)}`), /8192/i);
  assert.throws(() => getMcpProtectedResourceMetadataUrls(server, 'Bearer resource_metadata="http://identity.example.test/prm"'), /HTTPS|loopback/i);
  assert.throws(() => getMcpAuthorizationServerIssuers({ authorization_servers: [issuer, issuer] }), /duplicate/i);
  assert.throws(() => validateMcpProtectedResourceMetadata({ authorization_servers: [] }), /between 1 and 4/i);
  assert.throws(() => getMcpAuthorizationServerMetadataUrls('https://identity.example.test/tenant?x=1'), /query/i);
  assert.throws(() => validateMcpAuthorizationServerMetadata({ ...metadata, token_endpoint: 'http://token.example.test/' }, issuer), /HTTPS|loopback/i);
  assert.throws(() => validateMcpAuthorizationServerMetadata({ ...metadata, code_challenge_methods_supported: ['S256', ...Array(64).fill('S256')] }, issuer), /bounded/i);
});
