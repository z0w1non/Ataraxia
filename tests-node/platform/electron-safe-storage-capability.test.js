import test from 'node:test';
import assert from 'node:assert/strict';
import { isOsBackedSafeStorageAvailable } from '../../src/platform/electron-safe-storage-capability.js';

const storage = ({ available = true, backend = 'os_crypt', includeBackend = true } = {}) => ({
  isAsyncEncryptionAvailable: async () => available,
  ...(includeBackend ? { getSelectedStorageBackend: () => backend } : {}),
});

test('Linux credential encryption requires an available keyring-backed storage backend', async () => {
  for (const backend of ['basic_text', 'unknown', null]) {
    assert.equal(await isOsBackedSafeStorageAvailable({ safeStorage: storage({ backend }), platform: 'linux' }), false);
  }
  assert.equal(await isOsBackedSafeStorageAvailable({ safeStorage: storage({ includeBackend: false }), platform: 'linux' }), false);
  assert.equal(await isOsBackedSafeStorageAvailable({ safeStorage: storage({ backend: 'gnome_libsecret' }), platform: 'linux' }), true);
});

test('Windows and macOS use Electron availability without requiring the Linux backend API', async () => {
  for (const platform of ['win32', 'darwin']) {
    assert.equal(await isOsBackedSafeStorageAvailable({
      safeStorage: storage({ includeBackend: false }), platform,
    }), true);
    assert.equal(await isOsBackedSafeStorageAvailable({
      safeStorage: storage({ available: false, includeBackend: false }), platform,
    }), false);
  }
});

test('storage capability failures fail closed instead of escaping into startup', async () => {
  const safeStorage = { isAsyncEncryptionAvailable: async () => { throw new Error('synthetic backend failure'); } };
  assert.equal(await isOsBackedSafeStorageAvailable({ safeStorage, platform: 'linux' }), false);
});

test('unsupported platforms fail closed instead of inheriting Windows/macOS assumptions', async () => {
  for (const platform of ['freebsd', 'aix', '', null, undefined]) {
    assert.equal(await isOsBackedSafeStorageAvailable({ safeStorage: storage(), platform }), false);
  }
});
