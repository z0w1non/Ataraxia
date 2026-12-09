import { createHash } from 'node:crypto';
import path from 'node:path';

const identifierPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u;
const tokenPattern = /^[^\0-\x1f\x7f]+$/u;

function invalid(message, code = 'MCP_CREDENTIAL_INVALID') {
  return Object.assign(new TypeError(message), { code });
}

function identityFor(server) {
  if (!server || typeof server !== 'object' || !identifierPattern.test(server.id ?? '')
      || typeof server.endpoint !== 'string' || server.endpoint.length > 512) {
    throw invalid('MCP credential identity is invalid.');
  }
  let endpoint;
  try { endpoint = new URL(server.endpoint); } catch { throw invalid('MCP credential endpoint is invalid.'); }
  if (!['https:', 'http:'].includes(endpoint.protocol) || endpoint.username || endpoint.password
      || endpoint.search || endpoint.hash || !endpoint.hostname
      || (endpoint.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]', '::1'].includes(endpoint.hostname.toLowerCase()))) {
    throw invalid('MCP credential endpoint is invalid.');
  }
  return `${server.id}\n${endpoint.href}`;
}

function digest(text) { return createHash('sha256').update(text, 'utf8').digest('hex'); }

export function createMcpCredentialVault({ safeStorage, fileSystem, credentialsDirectory, platform = process.platform } = {}) {
  if (!safeStorage || typeof safeStorage.isAsyncEncryptionAvailable !== 'function'
      || typeof safeStorage.encryptStringAsync !== 'function' || typeof safeStorage.decryptStringAsync !== 'function'
      || (platform === 'linux' && typeof safeStorage.getSelectedStorageBackend !== 'function')
      || !fileSystem || typeof fileSystem.inspectPath !== 'function' || typeof fileSystem.readJson !== 'function'
      || typeof fileSystem.ensureDirectory !== 'function' || typeof fileSystem.writeJsonAtomically !== 'function'
      || typeof fileSystem.deleteFile !== 'function'
      || typeof credentialsDirectory !== 'string' || !credentialsDirectory) {
    throw new TypeError('MCP credential vault requires safe storage and file system ports.');
  }

  async function assertEncryptionAvailable() {
    if (!await safeStorage.isAsyncEncryptionAvailable()) throw invalid('OS-backed credential encryption is unavailable.', 'MCP_CREDENTIAL_ENCRYPTION_UNAVAILABLE');
    if (platform === 'linux') {
      const backend = safeStorage.getSelectedStorageBackend();
      if (typeof backend !== 'string' || ['basic_text', 'unknown'].includes(backend)) {
        throw invalid('OS-backed credential encryption is unavailable.', 'MCP_CREDENTIAL_ENCRYPTION_UNAVAILABLE');
      }
    }
  }

  function location(server) {
    const identity = identityFor(server);
    const key = digest(identity);
    return { identityHash: key, file: path.join(credentialsDirectory, `${key}.json`) };
  }

  function oauthLocation(server, clientId) {
    const identity = identityFor(server);
    if (typeof clientId !== 'string' || !clientId || clientId.length > 512 || /[\0-\x20\x7f]/u.test(clientId)) {
      throw invalid('MCP OAuth client ID is invalid.');
    }
    const identityHash = digest(`oauth\n${identity}\n${clientId}`);
    return { identityHash, file: path.join(credentialsDirectory, `${identityHash}.json`) };
  }

  function validateOAuthCredential(record, metadata) {
    if (!record || typeof record !== 'object' || Array.isArray(record)
        || typeof record.accessToken !== 'string' || !/^[A-Za-z0-9._~+/-]+=*$/u.test(record.accessToken)
        || record.accessToken.length > 4096
        || typeof record.refreshToken !== 'string' || record.refreshToken.length > 4096
        || (record.refreshToken && !/^[A-Za-z0-9._~+/-]+=*$/u.test(record.refreshToken))
        || record.tokenType !== 'Bearer' || typeof record.expiresAt !== 'string'
        || !Number.isFinite(Date.parse(record.expiresAt)) || !Array.isArray(record.grantedScopes)
        || record.grantedScopes.length > 32 || record.grantedScopes.some((scope) => typeof scope !== 'string'
          || !/^[A-Za-z0-9:._/-]{1,128}$/u.test(scope)) || new Set(record.grantedScopes).size !== record.grantedScopes.length) {
      throw invalid('MCP OAuth credential record is invalid.', 'MCP_OAUTH_CREDENTIAL_INVALID');
    }
    const server = { id: 'oauth-resource', endpoint: metadata?.resourceUri };
    identityFor(server);
    const metadataUrls = [metadata?.issuer, metadata?.tokenEndpoint,
      ...(metadata?.revocationEndpoint === undefined ? [] : [metadata.revocationEndpoint])];
    for (const value of metadataUrls) {
      let url;
      try { url = new URL(value); } catch { throw invalid('MCP OAuth credential metadata URL is invalid.', 'MCP_OAUTH_CREDENTIAL_INVALID'); }
      if (!['https:', 'http:'].includes(url.protocol) || !url.hostname || url.username || url.password || url.hash
          || (url.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]', '::1'].includes(url.hostname.toLowerCase()))) {
        throw invalid('MCP OAuth credential metadata URL is invalid.', 'MCP_OAUTH_CREDENTIAL_INVALID');
      }
    }
  }

  return Object.freeze({
    async set(server, token) {
      const target = location(server);
      if (typeof token !== 'string' || token.length < 1 || token.length > 4096 || !tokenPattern.test(token)) {
        throw invalid('MCP bearer token must contain 1 to 4096 characters without control characters.');
      }
      await assertEncryptionAvailable();
      if (server.oauth_client_id && await this.hasOAuth(server, server.oauth_client_id)) {
        throw invalid('Bearer and OAuth credentials cannot be active for the same MCP server.', 'MCP_CREDENTIAL_AUTH_MODE_CONFLICT');
      }
      const encrypted = await safeStorage.encryptStringAsync(token);
      if (!Buffer.isBuffer(encrypted) || encrypted.length < 1 || encrypted.length > 16_384) {
        throw invalid('MCP credential encryption returned invalid data.');
      }
      await fileSystem.ensureDirectory(credentialsDirectory);
      await fileSystem.writeJsonAtomically(target.file, {
        version: 1,
        identityHash: target.identityHash,
        ciphertext: encrypted.toString('base64'),
      });
      return { stored: true };
    },

    async get(server) {
      const target = location(server);
      const info = await fileSystem.inspectPath(target.file);
      if (!info) return null;
      if (!info.isFile || info.isSymbolicLink) throw invalid('MCP credential file is not a regular file.', 'MCP_CREDENTIAL_FILE_UNSAFE');
      await assertEncryptionAvailable();
      let record;
      try { record = await fileSystem.readJson(target.file); }
      catch { throw invalid('MCP credential record cannot be read.', 'MCP_CREDENTIAL_RECORD_INVALID'); }
      if (!record || record.version !== 1 || record.identityHash !== target.identityHash
          || typeof record.ciphertext !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u.test(record.ciphertext)) {
        throw invalid('MCP credential record is invalid.', 'MCP_CREDENTIAL_RECORD_INVALID');
      }
      const ciphertext = Buffer.from(record.ciphertext, 'base64');
      if (!ciphertext.length || ciphertext.length > 16_384 || ciphertext.toString('base64') !== record.ciphertext) {
        throw invalid('MCP credential ciphertext is invalid.', 'MCP_CREDENTIAL_RECORD_INVALID');
      }
      let decrypted;
      try { decrypted = await safeStorage.decryptStringAsync(ciphertext); }
      catch { throw invalid('MCP credential cannot be decrypted.', 'MCP_CREDENTIAL_DECRYPT_FAILED'); }
      const token = typeof decrypted === 'string' ? decrypted : decrypted?.result;
      if (typeof token !== 'string' || token.length < 1 || token.length > 4096 || !tokenPattern.test(token)) {
        throw invalid('Decrypted MCP credential is invalid.', 'MCP_CREDENTIAL_RECORD_INVALID');
      }
      return token;
    },

    async has(server) {
      const target = location(server);
      const info = await fileSystem.inspectPath(target.file);
      if (!info) return false;
      if (!info.isFile || info.isSymbolicLink) throw invalid('MCP credential file is not a regular file.', 'MCP_CREDENTIAL_FILE_UNSAFE');
      const record = await fileSystem.readJson(target.file);
      if (!record || record.version !== 1 || record.identityHash !== target.identityHash
          || typeof record.ciphertext !== 'string') throw invalid('MCP credential record is invalid.', 'MCP_CREDENTIAL_RECORD_INVALID');
      return true;
    },

    async delete(server) {
      const target = location(server);
      const info = await fileSystem.inspectPath(target.file);
      if (!info) return { deleted: false };
      if (!info.isFile || info.isSymbolicLink) throw invalid('MCP credential file is not a regular file.', 'MCP_CREDENTIAL_FILE_UNSAFE');
      await fileSystem.deleteFile(target.file);
      return { deleted: true };
    },

    async setOAuth(server, clientId, tokenRecord, metadata) {
      validateOAuthCredential(tokenRecord, metadata);
      const target = oauthLocation(server, clientId);
      await assertEncryptionAvailable();
      if (await this.has(server)) throw invalid('Bearer and OAuth credentials cannot be active for the same MCP server.', 'MCP_CREDENTIAL_AUTH_MODE_CONFLICT');
      const serialized = JSON.stringify({ ...tokenRecord, ...metadata });
      const encrypted = await safeStorage.encryptStringAsync(serialized);
      if (!Buffer.isBuffer(encrypted) || encrypted.length < 1 || encrypted.length > 32_768) {
        throw invalid('MCP OAuth credential encryption returned invalid data.', 'MCP_CREDENTIAL_INVALID');
      }
      await fileSystem.ensureDirectory(credentialsDirectory);
      await fileSystem.writeJsonAtomically(target.file, {
        version: 1, identityHash: target.identityHash, ciphertext: encrypted.toString('base64'),
      });
      return { stored: true };
    },

    async getOAuth(server, clientId) {
      const target = oauthLocation(server, clientId);
      const info = await fileSystem.inspectPath(target.file);
      if (!info) return null;
      if (!info.isFile || info.isSymbolicLink) throw invalid('MCP OAuth credential file is not a regular file.', 'MCP_CREDENTIAL_FILE_UNSAFE');
      await assertEncryptionAvailable();
      let envelope;
      try { envelope = await fileSystem.readJson(target.file); }
      catch { throw invalid('MCP OAuth credential envelope cannot be read.', 'MCP_CREDENTIAL_RECORD_INVALID'); }
      if (!envelope || envelope.version !== 1 || envelope.identityHash !== target.identityHash
          || typeof envelope.ciphertext !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u.test(envelope.ciphertext)) {
        throw invalid('MCP OAuth credential envelope is invalid.', 'MCP_CREDENTIAL_RECORD_INVALID');
      }
      const ciphertext = Buffer.from(envelope.ciphertext, 'base64');
      if (!ciphertext.length || ciphertext.length > 32_768 || ciphertext.toString('base64') !== envelope.ciphertext) {
        throw invalid('MCP OAuth credential ciphertext is invalid.', 'MCP_CREDENTIAL_RECORD_INVALID');
      }
      let plaintext;
      try { plaintext = await safeStorage.decryptStringAsync(ciphertext); }
      catch { throw invalid('MCP OAuth credential cannot be decrypted.', 'MCP_CREDENTIAL_DECRYPT_FAILED'); }
      const serialized = typeof plaintext === 'string' ? plaintext : plaintext?.result;
      let value;
      try { value = JSON.parse(serialized); } catch { throw invalid('MCP OAuth credential payload is invalid.', 'MCP_CREDENTIAL_RECORD_INVALID'); }
      const { issuer, tokenEndpoint, revocationEndpoint, resourceUri, ...tokenRecord } = value ?? {};
      const metadata = { issuer, tokenEndpoint, resourceUri,
        ...(typeof revocationEndpoint === 'string' ? { revocationEndpoint } : {}) };
      validateOAuthCredential(tokenRecord, metadata);
      return { ...tokenRecord, ...metadata };
    },

    async hasOAuth(server, clientId) {
      const target = oauthLocation(server, clientId);
      const info = await fileSystem.inspectPath(target.file);
      if (!info) return false;
      if (!info.isFile || info.isSymbolicLink) throw invalid('MCP OAuth credential file is not a regular file.', 'MCP_CREDENTIAL_FILE_UNSAFE');
      const record = await fileSystem.readJson(target.file);
      if (!record || record.version !== 1 || record.identityHash !== target.identityHash
          || typeof record.ciphertext !== 'string') throw invalid('MCP OAuth credential envelope is invalid.', 'MCP_CREDENTIAL_RECORD_INVALID');
      return true;
    },

    async deleteOAuth(server, clientId) {
      const target = oauthLocation(server, clientId);
      const info = await fileSystem.inspectPath(target.file);
      if (!info) return { deleted: false };
      if (!info.isFile || info.isSymbolicLink) throw invalid('MCP OAuth credential file is not a regular file.', 'MCP_CREDENTIAL_FILE_UNSAFE');
      await fileSystem.deleteFile(target.file);
      return { deleted: true };
    },
  });
}
