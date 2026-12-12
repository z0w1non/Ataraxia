import { createMcpOAuthRevocationRequest, createMcpOAuthTokenRequest, parseMcpOAuthTokenResponse } from '../domain/mcp-oauth-token.js';
import { utf8ByteLength } from '../domain/utf8-byte-length.js';

function invalid(message, code = 'MCP_OAUTH_CREDENTIAL_APPLICATION_INVALID') {
  return Object.assign(new TypeError(message), { code });
}

export function createMcpOAuthCredentialApplication({ vault, postToken, revokeToken, saveClientId, now = () => new Date(), refreshSkewMs = 60_000 } = {}) {
  if (!vault || typeof vault.get !== 'function' || typeof vault.hasOAuth !== 'function'
      || typeof vault.getOAuth !== 'function' || typeof vault.setOAuth !== 'function'
      || typeof postToken !== 'function' || (revokeToken !== undefined && typeof revokeToken !== 'function') || typeof now !== 'function'
      || !Number.isSafeInteger(refreshSkewMs) || refreshSkewMs < 0 || refreshSkewMs > 300_000) {
    throw new TypeError('MCP OAuth credential application requires a vault and token endpoint port.');
  }
  const refreshing = new Map();

  function clock() {
    const value = now();
    if (!(value instanceof Date) || !Number.isFinite(value.getTime())) throw invalid('MCP OAuth credential clock is invalid.');
    return value;
  }

  async function refresh(server, clientId, credential) {
    const key = `${server.id}\n${new URL(server.endpoint).href}\n${clientId}`;
    if (refreshing.has(key)) return refreshing.get(key);
    const operation = (async () => {
      if (!credential.refreshToken) throw invalid('MCP OAuth access token expired and no refresh token is available.', 'MCP_OAUTH_REFRESH_UNAVAILABLE');
      const request = createMcpOAuthTokenRequest({ tokenEndpoint: credential.tokenEndpoint, clientId,
        grantType: 'refresh_token', grantValues: { refresh_token: credential.refreshToken },
        resourceUri: credential.resourceUri, requestedScopes: credential.grantedScopes });
      const response = await postToken(request.url, request.headers, request.body,
        { timeoutMs: 15_000, maxResponseBytes: 65_536 });
      if (!response || response.status !== 200 || typeof response.contentType !== 'string'
          || response.contentType.split(';', 1)[0].trim().toLowerCase() !== 'application/json'
          || typeof response.body !== 'string' || utf8ByteLength(response.body) > 65_536) {
        throw invalid('MCP OAuth token refresh failed or returned an invalid response.', 'MCP_OAUTH_REFRESH_FAILED');
      }
      const rotated = parseMcpOAuthTokenResponse(response.body, credential.grantedScopes, clock());
      if (!rotated.refreshToken) rotated.refreshToken = credential.refreshToken;
      const metadata = { issuer: credential.issuer, tokenEndpoint: credential.tokenEndpoint, resourceUri: credential.resourceUri };
      await vault.setOAuth(server, clientId, rotated, metadata);
      const accessToken = rotated.accessToken;
      rotated.accessToken = '';
      rotated.refreshToken = '';
      return accessToken;
    })();
    refreshing.set(key, operation);
    try { return await operation; }
    finally { if (refreshing.get(key) === operation) refreshing.delete(key); }
  }

  return Object.freeze({
    async getAccessToken(server) {
      const clientId = server?.oauth_client_id;
      if (typeof clientId !== 'string' || !clientId) return vault.get(server);
      if (!await vault.hasOAuth(server, clientId)) {
        throw invalid('MCP OAuth grant is not connected.', 'MCP_OAUTH_NOT_CONNECTED');
      }
      const credential = await vault.getOAuth(server, clientId);
      if (!credential) throw invalid('MCP OAuth grant disappeared during lookup.', 'MCP_OAUTH_NOT_CONNECTED');
      const current = clock();
      const expiry = Date.parse(credential.expiresAt);
      if (!Number.isFinite(expiry)) throw invalid('MCP OAuth credential expiry is invalid.', 'MCP_OAUTH_CREDENTIAL_INVALID');
      if (expiry > current.getTime() + refreshSkewMs) return credential.accessToken;
      return refresh(server, clientId, credential);
    },
    async disconnect(server) {
      const clientId = server?.oauth_client_id;
      if (typeof clientId !== 'string' || !clientId) throw invalid('MCP OAuth client ID is not configured.', 'MCP_OAUTH_NOT_CONNECTED');
      if (typeof revokeToken !== 'function' || typeof vault.deleteOAuth !== 'function') {
        throw new TypeError('MCP OAuth revocation dependencies are incomplete.');
      }
      if (!await vault.hasOAuth(server, clientId)) return { disconnected: false };
      const credential = await vault.getOAuth(server, clientId);
      if (!credential) throw invalid('MCP OAuth grant disappeared during revocation.', 'MCP_OAUTH_NOT_CONNECTED');
      if (typeof credential.revocationEndpoint !== 'string' || !credential.revocationEndpoint) {
        throw invalid('MCP authorization server does not advertise a revocation endpoint.', 'MCP_OAUTH_REVOCATION_UNAVAILABLE');
      }
      const tokens = [
        ...(credential.refreshToken ? [{ value: credential.refreshToken, hint: 'refresh_token' }] : []),
        { value: credential.accessToken, hint: 'access_token' },
      ];
      let failed = false;
      for (const token of tokens) {
        const request = createMcpOAuthRevocationRequest({ revocationEndpoint: credential.revocationEndpoint,
          clientId, token: token.value, tokenTypeHint: token.hint });
        try {
          const response = await revokeToken(request.url, request.headers, request.body,
            { timeoutMs: 15_000, maxResponseBytes: 65_536 });
          if (!response || response.status !== 200) failed = true;
        } catch { failed = true; }
      }
      if (failed) throw invalid('MCP OAuth token revocation did not succeed for every token; the local grant was retained.', 'MCP_OAUTH_REVOCATION_FAILED');
      if (saveClientId !== undefined && typeof saveClientId !== 'function') throw new TypeError('MCP OAuth client ID persistence port is invalid.');
      if (saveClientId) await saveClientId(server.id, '');
      try { await vault.deleteOAuth(server, clientId); }
      catch (error) {
        if (saveClientId) {
          try { await saveClientId(server.id, clientId); } catch { /* Preserve the vault deletion failure. */ }
        }
        throw error;
      }
      return { disconnected: true, serverId: server.id, clientId };
    },
    getRefreshingCount() { return refreshing.size; },
  });
}
