import test from 'node:test';
import assert from 'node:assert/strict';
import { createMcpCredentialVault } from '../../src/platform/mcp-credential-vault.js';

function fixture({ backend = 'os_crypt', available = true, pathApi } = {}) {
  const values = new Map();
  const calls = [];
  const safeStorage = {
    isAsyncEncryptionAvailable: async () => available,
    getSelectedStorageBackend: () => backend,
    encryptStringAsync: async (text) => Buffer.from(Buffer.from(text, 'utf8').toString('base64url')),
    decryptStringAsync: async (bytes) => ({ result: Buffer.from(Buffer.from(bytes).toString(), 'base64url').toString('utf8') }),
  };
  const fileSystem = {
    ensureDirectory: async () => {},
    inspectPath: async (file) => values.has(file) ? { isFile: true, isSymbolicLink: false } : null,
    readJson: async (file) => structuredClone(values.get(file)),
    writeJsonAtomically: async (file, value) => { calls.push('write'); values.set(file, structuredClone(value)); },
    deleteFile: async (file) => { calls.push('delete'); values.delete(file); },
  };
  const vault = createMcpCredentialVault({ safeStorage, fileSystem, credentialsDirectory: '/user/credentials', platform: 'linux', pathApi });
  return { vault, values, calls };
}

const server = { id: 'mcp-one', endpoint: 'https://mcp.example.test/api' };

test('places credential records through the injected Node path API', async () => {
  const calls = [];
  const { vault, values } = fixture({ pathApi: { join: (...segments) => { calls.push(segments); return `mapped:${segments.at(-1)}`; } } });
  await vault.set(server, 'synthetic-token');
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], '/user/credentials');
  assert.match([...values.keys()][0], /^mapped:/u);
});

test('stores only encrypted credential bytes bound to the canonical server endpoint', async () => {
  const { vault, values } = fixture();
  const secret = 'token-SYNTHETIC-DO-NOT-LOG';
  await vault.set(server, secret);
  const record = [...values.values()][0];
  assert.equal(record.version, 1);
  assert.equal(Buffer.from(record.ciphertext, 'base64').toString().includes(secret), false);
  assert.equal(await vault.get(server), secret);
  assert.equal(await vault.get({ ...server, endpoint: 'https://other.example.test/api' }), null);
});

test('refuses insecure or unavailable encryption before filesystem access', async () => {
  for (const options of [{ backend: 'basic_text' }, { backend: 'unknown' }, { available: false }]) {
    const { vault, calls } = fixture(options);
    await assert.rejects(vault.set(server, 'valid-token'));
    assert.deepEqual(calls, []);
  }
});

test('Linux backend API absence blocks credential writes without preventing vault construction', async () => {
  const { isAsyncEncryptionAvailable, encryptStringAsync, decryptStringAsync } = {
    isAsyncEncryptionAvailable: async () => true,
    encryptStringAsync: async () => Buffer.from('encrypted'),
    decryptStringAsync: async () => 'token',
  };
  const writes = [];
  const vault = createMcpCredentialVault({ safeStorage: { isAsyncEncryptionAvailable, encryptStringAsync, decryptStringAsync },
    fileSystem: { inspectPath: async () => null, readJson: async () => null, ensureDirectory: async () => {},
      writeJsonAtomically: async (...args) => writes.push(args), deleteFile: async () => {} },
    credentialsDirectory: '/vault', platform: 'linux' });
  await assert.rejects(vault.set(server, 'valid-token'), { code: 'MCP_CREDENTIAL_ENCRYPTION_UNAVAILABLE' });
  assert.deepEqual(writes, []);
});

test('validates token size and control characters before persistence', async () => {
  const { vault, calls } = fixture();
  for (const token of ['', 'bad\r\ntoken', 'x'.repeat(4097)]) await assert.rejects(vault.set(server, token));
  assert.deepEqual(calls, []);
});

test('deletes idempotently and rejects malformed ciphertext records', async () => {
  const { vault, values, calls } = fixture();
  await vault.delete(server);
  assert.deepEqual(calls, []);
  await vault.set(server, 'synthetic');
  const file = [...values.keys()][0];
  values.set(file, { version: 1, ciphertext: 'not-base64!' });
  await assert.rejects(vault.get(server));
  await vault.delete(server);
  assert.equal(values.has(file), false);
});

test('stores OAuth tokens encrypted and binds them to server endpoint and public client ID', async () => {
  const { vault, values } = fixture();
  const record = { accessToken: 'access-SYNTHETIC', refreshToken: 'refresh-SYNTHETIC',
    tokenType: 'Bearer', expiresAt: '2026-12-08T00:00:00.000Z', grantedScopes: ['read'] };
  const metadata = { issuer: 'https://issuer.example.test', tokenEndpoint: 'https://issuer.example.test/token',
    resourceUri: server.endpoint };
  await vault.setOAuth(server, 'public-client', record, metadata);
  const persisted = [...values.values()][0];
  assert.equal(Buffer.from(persisted.ciphertext, 'base64').toString().includes('access-SYNTHETIC'), false);
  assert.deepEqual(await vault.getOAuth(server, 'public-client'), { ...record, ...metadata });
  assert.equal(await vault.getOAuth(server, 'other-client'), null);
  assert.equal(await vault.getOAuth({ ...server, endpoint: 'https://other.example.test/api' }, 'public-client'), null);
});

test('rejects malformed OAuth records before persistence and supports status and removal', async () => {
  const { vault, calls } = fixture();
  const metadata = { issuer: 'https://issuer.example.test', tokenEndpoint: 'https://issuer.example.test/token', resourceUri: server.endpoint };
  await assert.rejects(vault.setOAuth(server, 'client', { accessToken: 'x' }, metadata));
  assert.deepEqual(calls, []);
  await vault.setOAuth(server, 'client', { accessToken: 'access', refreshToken: '', tokenType: 'Bearer',
    expiresAt: '2026-12-08T00:00:00.000Z', grantedScopes: [] }, metadata);
  assert.equal(await vault.hasOAuth(server, 'client'), true);
  assert.deepEqual(await vault.deleteOAuth(server, 'client'), { deleted: true });
  assert.equal(await vault.hasOAuth(server, 'client'), false);
});
