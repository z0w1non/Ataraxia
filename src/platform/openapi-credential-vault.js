import { createHash } from 'node:crypto';
import path from 'node:path';
import { validateOpenApiServer } from '../domain/openapi.js';

function invalid(message, code = 'OPENAPI_CREDENTIAL_INVALID') {
  return Object.assign(new TypeError(message), { code });
}

export function createOpenApiCredentialVault({ safeStorage, fileSystem, credentialsDirectory, platform = process.platform } = {}) {
  if (!safeStorage || typeof safeStorage.isAsyncEncryptionAvailable !== 'function'
      || typeof safeStorage.encryptStringAsync !== 'function' || typeof safeStorage.decryptStringAsync !== 'function'
      || (platform === 'linux' && typeof safeStorage.getSelectedStorageBackend !== 'function')
      || !fileSystem || typeof fileSystem.inspectPath !== 'function' || typeof fileSystem.readJson !== 'function'
      || typeof fileSystem.ensureDirectory !== 'function' || typeof fileSystem.writeJsonAtomically !== 'function'
      || typeof fileSystem.deleteFile !== 'function' || typeof credentialsDirectory !== 'string' || !credentialsDirectory) {
    throw new TypeError('OpenAPI credential vault requires safe storage and file system ports');
  }

  function location(serverInput, schemeName) {
    const server = validateOpenApiServer(serverInput);
    if (typeof schemeName !== 'string' || !/^[A-Za-z0-9_.-]{1,128}$/u.test(schemeName)) throw invalid('OpenAPI credential scheme name is invalid');
    const identityHash = createHash('sha256').update(`${server.id}\n${server.spec_url}\n${schemeName}`, 'utf8').digest('hex');
    return { identityHash, file: path.join(credentialsDirectory, `${identityHash}.json`) };
  }

  async function assertEncryptionAvailable() {
    if (!await safeStorage.isAsyncEncryptionAvailable()) throw invalid('OS-backed credential encryption is unavailable', 'OPENAPI_CREDENTIAL_ENCRYPTION_UNAVAILABLE');
    if (platform === 'linux') {
      const backend = safeStorage.getSelectedStorageBackend();
      if (typeof backend !== 'string' || ['basic_text', 'unknown'].includes(backend)) throw invalid('OS-backed credential encryption is unavailable', 'OPENAPI_CREDENTIAL_ENCRYPTION_UNAVAILABLE');
    }
  }

  async function readRecord(target) {
    const info = await fileSystem.inspectPath(target.file);
    if (!info) return null;
    if (!info.isFile || info.isSymbolicLink) throw invalid('OpenAPI credential file is not a regular file', 'OPENAPI_CREDENTIAL_FILE_UNSAFE');
    const record = await fileSystem.readJson(target.file);
    if (!record || record.version !== 1 || record.identityHash !== target.identityHash
        || typeof record.ciphertext !== 'string'
        || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u.test(record.ciphertext)) {
      throw invalid('OpenAPI credential record is invalid', 'OPENAPI_CREDENTIAL_RECORD_INVALID');
    }
    const ciphertext = Buffer.from(record.ciphertext, 'base64');
    if (!ciphertext.length || ciphertext.length > 16_384 || ciphertext.toString('base64') !== record.ciphertext) {
      throw invalid('OpenAPI credential ciphertext is invalid', 'OPENAPI_CREDENTIAL_RECORD_INVALID');
    }
    return record;
  }

  return Object.freeze({
    async has(server, schemeName) { return (await readRecord(location(server, schemeName))) !== null; },

    async get(server, schemeName) {
      const target = location(server, schemeName);
      const record = await readRecord(target);
      if (!record) return null;
      await assertEncryptionAvailable();
      let decrypted;
      try { decrypted = await safeStorage.decryptStringAsync(Buffer.from(record.ciphertext, 'base64')); }
      catch { throw invalid('OpenAPI credential decryption failed', 'OPENAPI_CREDENTIAL_DECRYPTION_FAILED'); }
      const secret = typeof decrypted === 'string' ? decrypted : decrypted?.result;
      if (typeof secret !== 'string' || !secret || secret.length > 4096 || /[\r\n\x00]/u.test(secret)) throw invalid('Decrypted OpenAPI credential is invalid');
      return secret;
    },

    async set(server, schemeName, secret) {
      if (typeof secret !== 'string' || !secret || secret.length > 4096 || /[\r\n\x00]/u.test(secret)) throw invalid('OpenAPI credential must be non-empty, bounded, and free of header control characters');
      const target = location(server, schemeName);
      await assertEncryptionAvailable();
      let encrypted;
      try { encrypted = await safeStorage.encryptStringAsync(secret); }
      catch { throw invalid('OpenAPI credential encryption failed', 'OPENAPI_CREDENTIAL_ENCRYPTION_FAILED'); }
      if (!Buffer.isBuffer(encrypted) || !encrypted.length || encrypted.length > 16_384) {
        throw invalid('OpenAPI credential encryption returned invalid ciphertext', 'OPENAPI_CREDENTIAL_ENCRYPTION_FAILED');
      }
      const ciphertext = encrypted.toString('base64');
      await fileSystem.ensureDirectory(credentialsDirectory);
      await fileSystem.writeJsonAtomically(target.file, { version: 1, identityHash: target.identityHash, ciphertext });
      return { saved: true };
    },

    async delete(server, schemeName) {
      const target = location(server, schemeName);
      const record = await readRecord(target);
      if (!record) return { deleted: false };
      await fileSystem.deleteFile(target.file);
      return { deleted: true };
    },
  });
}
