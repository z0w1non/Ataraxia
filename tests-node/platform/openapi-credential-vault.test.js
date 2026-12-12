import test from 'node:test';
import assert from 'node:assert/strict';
import { createOpenApiCredentialVault } from '../../src/platform/openapi-credential-vault.js';

function fixture({ platform = 'win32', backend = 'dpapi', available = true, encryptedBytes, pathApi } = {}) {
  const files = new Map();
  const decryptCalls = [];
  const safeStorage = { isAsyncEncryptionAvailable: async () => available, getSelectedStorageBackend: () => backend,
    encryptStringAsync: async (value) => encryptedBytes ?? Buffer.from(value).reverse(),
    decryptStringAsync: async (value) => { decryptCalls.push(value); return Buffer.from(value).reverse().toString(); } };
  const fileSystem = { inspectPath: async (file) => files.has(file) ? { isFile: true, isSymbolicLink: false } : null,
    readJson: async (file) => files.get(file), ensureDirectory: async () => {},
    writeJsonAtomically: async (file, value) => files.set(file, structuredClone(value)),
    deleteFile: async (file) => files.delete(file) };
  return { files, decryptCalls, vault: createOpenApiCredentialVault({ safeStorage, fileSystem, credentialsDirectory: '/vault', platform, pathApi }) };
}

test('places OpenAPI credential records through the injected Node path API', async () => {
  const calls = [];
  const { files, vault } = fixture({ pathApi: { join: (...segments) => { calls.push(segments); return `mapped:${segments.at(-1)}`; } } });
  await vault.set({ id: 'api', name: 'API', spec_url: 'https://api.example.test/openapi.json', enabled: true }, 'auth', 'synthetic-token');
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], '/vault');
  assert.match([...files.keys()][0], /^mapped:/u);
});

test('encrypts OpenAPI credentials bound to server, specification URL, and scheme identity', async () => {
  const { files, vault } = fixture();
  const server = { id: 'api', name: 'API', spec_url: 'https://api.example.test/openapi.json', enabled: true };
  await vault.set(server, 'bearerAuth', 'sensitive-token');
  const [record] = files.values();
  assert.equal(JSON.stringify(record).includes('sensitive-token'), false);
  assert.equal(await vault.get(server, 'bearerAuth'), 'sensitive-token');
  assert.equal(await vault.get(server, 'apiKey'), null);
  assert.equal(await vault.get({ ...server, id: 'other' }, 'bearerAuth'), null);
  assert.deepEqual(await vault.delete(server, 'bearerAuth'), { deleted: true });
  assert.equal(files.size, 0);
});

test('rejects unsafe endpoints, malformed schemes, control characters, and unavailable OS encryption', async () => {
  const { vault } = fixture();
  const server = { id: 'api', name: 'API', spec_url: 'https://api.example.test/openapi.json', enabled: true };
  for (const [target, scheme, secret] of [[{ ...server, spec_url: 'http://remote.example.test/spec' }, 'auth', 'token'],
    [server, 'bad scheme', 'token'], [server, 'auth', 'bad\nvalue'], [server, 'auth', '']]) {
    await assert.rejects(vault.set(target, scheme, secret));
  }
  const unavailable = createOpenApiCredentialVault({ safeStorage: { isAsyncEncryptionAvailable: async () => false,
    encryptStringAsync: async () => Buffer.from(''), decryptStringAsync: async () => '' },
    fileSystem: { inspectPath: async () => null, readJson: async () => null, ensureDirectory: async () => {}, writeJsonAtomically: async () => {}, deleteFile: async () => {} },
    credentialsDirectory: '/vault', platform: 'win32' });
  await assert.rejects(unavailable.set(server, 'auth', 'secret'));
});

test('rejects malformed and oversized ciphertext before decryption and before persistence', async () => {
  const { files, decryptCalls, vault } = fixture();
  const server = { id: 'api', name: 'API', spec_url: 'https://api.example.test/openapi.json', enabled: true };
  await vault.set(server, 'auth', 'secret');
  const [file, record] = [...files.entries()][0];
  files.set(file, { ...record, ciphertext: 'not-base64!' });
  await assert.rejects(vault.get(server, 'auth'), { code: 'OPENAPI_CREDENTIAL_RECORD_INVALID' });
  assert.equal(decryptCalls.length, 0);

  files.set(file, { ...record, ciphertext: Buffer.alloc(16_385, 1).toString('base64') });
  await assert.rejects(vault.get(server, 'auth'), { code: 'OPENAPI_CREDENTIAL_RECORD_INVALID' });
  assert.equal(decryptCalls.length, 0);

  const oversizedEncryptor = fixture({ encryptedBytes: Buffer.alloc(16_385, 1) });
  await assert.rejects(oversizedEncryptor.vault.set(server, 'auth', 'secret'), { code: 'OPENAPI_CREDENTIAL_ENCRYPTION_FAILED' });
  assert.equal(oversizedEncryptor.files.size, 0);
});

test('rejects Linux plaintext or unknown storage backends before writing', async () => {
  const server = { id: 'api', name: 'API', spec_url: 'https://api.example.test/openapi.json', enabled: true };
  for (const backend of ['basic_text', 'unknown']) {
    const { files, vault } = fixture({ platform: 'linux', backend });
    await assert.rejects(vault.set(server, 'auth', 'secret'), { code: 'OPENAPI_CREDENTIAL_ENCRYPTION_UNAVAILABLE' });
    assert.equal(files.size, 0);
  }
});

test('Linux backend API absence blocks credential writes without preventing vault construction', async () => {
  const server = { id: 'api', name: 'API', spec_url: 'https://api.example.test/openapi.json', enabled: true };
  const files = new Map();
  const vault = createOpenApiCredentialVault({ safeStorage: { isAsyncEncryptionAvailable: async () => true,
    encryptStringAsync: async () => Buffer.from('encrypted'), decryptStringAsync: async () => 'secret' },
    fileSystem: { inspectPath: async (file) => files.has(file) ? { isFile: true, isSymbolicLink: false } : null,
      readJson: async (file) => files.get(file), ensureDirectory: async () => {},
      writeJsonAtomically: async (file, value) => files.set(file, value), deleteFile: async (file) => files.delete(file) },
    credentialsDirectory: '/vault', platform: 'linux' });
  await assert.rejects(vault.set(server, 'auth', 'secret'), { code: 'OPENAPI_CREDENTIAL_ENCRYPTION_UNAVAILABLE' });
  assert.equal(files.size, 0);
});
