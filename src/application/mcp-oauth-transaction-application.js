import { createMcpOAuthAuthorizationRequest, parseMcpOAuthCallback, validateMcpOAuthClientId, validateMcpOAuthScopes } from '../domain/mcp-oauth-pkce.js';
import { createMcpOAuthTokenRequest, parseMcpOAuthTokenResponse } from '../domain/mcp-oauth-token.js';
import { validateMcpAuthorizationServerMetadata } from '../domain/mcp-oauth-metadata.js';
import { validateMcpServer } from '../domain/mcp-server.js';

function invalid(message) { return Object.assign(new TypeError(message), { code: 'MCP_OAUTH_TRANSACTION_INVALID' }); }

export function createMcpOAuthTransactionApplication({ metadataApplication, listener, openAuthorizationPage, postToken,
  saveCredential, createId, randomBytes, hashBase64Url, secureEqual, now = () => new Date(), lifetimeMs = 300_000 } = {}) {
  if (typeof metadataApplication?.discover !== 'function' || typeof listener?.start !== 'function'
      || typeof listener?.wait !== 'function' || typeof listener?.stop !== 'function'
      || typeof openAuthorizationPage !== 'function' || typeof postToken !== 'function'
      || typeof saveCredential !== 'function' || typeof createId !== 'function' || typeof randomBytes !== 'function'
      || typeof hashBase64Url !== 'function' || typeof secureEqual !== 'function'
      || typeof now !== 'function' || !Number.isSafeInteger(lifetimeMs) || lifetimeMs < 30_000 || lifetimeMs > 600_000) {
    throw new TypeError('MCP OAuth transaction application requires metadata, callback, browser, token and credential ports.');
  }
  const pending = new Map();

  function readNow() {
    const value = now();
    if (!(value instanceof Date) || !Number.isFinite(value.getTime())) throw invalid('MCP OAuth clock returned an invalid timestamp.');
    return value;
  }

  async function stopOperation(operation) {
    if (operation.stopped) return;
    operation.stopped = true;
    try { await listener.stop(operation.handle); } catch { /* cleanup is best effort; preserve transaction result */ }
  }

  function clearSecrets(operation) {
    operation.authorization.codeVerifier = '';
    operation.authorization.state = '';
    operation.authorization.codeChallenge = '';
    operation.authorization.authorizationUrl = '';
  }

  return Object.freeze({
    async begin({ server: serverValue, clientId, scopes = [] } = {}) {
      const server = validateMcpServer(serverValue);
      if (!server.enabled || server.transport !== 'streamable-http') throw invalid('MCP OAuth authorization requires an enabled HTTP server.');
      validateMcpOAuthClientId(clientId);
      const requestedScopes = validateMcpOAuthScopes(scopes);
      if (pending.size >= 4) throw invalid('Too many MCP OAuth authorization transactions are active.');
      if ([...pending.values()].some((entry) => entry.server.id === server.id && entry.clientId === clientId)) {
        throw invalid('An MCP OAuth authorization transaction is already active for this server and client.');
      }
      const startedAt = readNow();
      const discovery = await metadataApplication.discover(server);
      const metadata = validateMcpAuthorizationServerMetadata(discovery?.authorizationServerMetadata, discovery?.issuer);
      let listenerBinding;
      let authorization;
      let operation;
      try {
        listenerBinding = await listener.start({ serverId: server.id, host: '127.0.0.1', path: '/oauth/callback', lifetimeMs });
        if (!listenerBinding || !Object.hasOwn(listenerBinding, 'handle') || typeof listenerBinding.redirectUri !== 'string') {
          throw invalid('OAuth callback listener returned an invalid binding.');
        }
        authorization = createMcpOAuthAuthorizationRequest({
          authorizationEndpoint: metadata.authorization_endpoint,
          clientId,
          redirectUri: listenerBinding.redirectUri,
          resourceUri: server.endpoint,
          scopes: requestedScopes,
          randomBytes,
          hashBase64Url,
        });
        operation = {
          id: createId(), server, clientId, issuer: discovery.issuer, tokenEndpoint: metadata.token_endpoint,
          revocationEndpoint: metadata.revocation_endpoint,
          authorization, handle: listenerBinding.handle, expiresAt: new Date(startedAt.getTime() + lifetimeMs),
          consumed: false, stopped: false, abortController: new AbortController(),
        };
        if (typeof operation.id !== 'string' || !/^[A-Za-z0-9_-]{16,128}$/u.test(operation.id) || pending.has(operation.id)) {
          throw invalid('MCP OAuth operation ID is invalid or already active.');
        }
        await openAuthorizationPage(authorization.authorizationUrl);
        pending.set(operation.id, operation);
        return { operationId: operation.id, serverId: server.id, clientId, expiresAt: operation.expiresAt.toISOString() };
      } catch (error) {
        if (authorization) { authorization.codeVerifier = ''; authorization.state = ''; authorization.authorizationUrl = ''; }
        if (listenerBinding) {
          try { await listener.stop(listenerBinding.handle); } catch { /* Preserve the start failure. */ }
        }
        throw error;
      }
    },

    async complete(operationId) {
      const operation = pending.get(operationId);
      if (!operation || operation.consumed) throw invalid('MCP OAuth authorization transaction is missing or already consumed.');
      operation.consumed = true;
      let tokenRecord;
      try {
        const current = readNow();
        if (current > operation.expiresAt) throw invalid('MCP OAuth authorization transaction expired.');
        const callbackUrl = await listener.wait(operation.handle, {
          signal: operation.abortController.signal,
          timeoutMs: Math.max(1, operation.expiresAt.getTime() - current.getTime()),
        });
        if (typeof callbackUrl !== 'string') throw invalid('MCP OAuth callback listener returned an invalid URL.');
        const callback = parseMcpOAuthCallback({ callbackUrl, redirectUri: operation.authorization.redirectUri,
          expectedState: operation.authorization.state, expectedIssuer: operation.issuer, issuerRequired: true, secureEqual });
        if (callback.error) throw invalid('MCP OAuth authorization was declined by the provider.');
        const request = createMcpOAuthTokenRequest({ tokenEndpoint: operation.tokenEndpoint, clientId: operation.clientId,
          grantType: 'authorization_code', grantValues: { code: callback.code,
            redirect_uri: operation.authorization.redirectUri, code_verifier: operation.authorization.codeVerifier },
          resourceUri: operation.server.endpoint, requestedScopes: operation.authorization.scopes });
        const response = await postToken(request.url, request.headers, request.body, {
          signal: operation.abortController.signal, timeoutMs: 15_000, maxResponseBytes: 65_536,
        });
        if (!response || !Number.isSafeInteger(response.status) || typeof response.contentType !== 'string'
            || typeof response.body !== 'string') throw invalid('MCP OAuth token port returned an invalid response envelope.');
        if (new TextEncoder().encode(response.body).byteLength > 65_536) throw invalid('MCP OAuth token response exceeds 64 KiB.');
        if (response.status !== 200) throw invalid(`MCP OAuth token endpoint returned HTTP ${response.status}.`);
        if (response.contentType.split(';', 1)[0].trim().toLowerCase() !== 'application/json') throw invalid('MCP OAuth token endpoint returned a non-JSON response.');
        tokenRecord = parseMcpOAuthTokenResponse(response.body, operation.authorization.scopes, readNow());
        operation.abortController.signal.throwIfAborted();
        await saveCredential(operation.server, operation.clientId, tokenRecord, {
          issuer: operation.issuer, tokenEndpoint: operation.tokenEndpoint,
          ...(operation.revocationEndpoint ? { revocationEndpoint: operation.revocationEndpoint } : {}),
          resourceUri: operation.authorization.resourceUri,
        });
        return { connected: true, serverId: operation.server.id, clientId: operation.clientId,
          issuer: operation.issuer, grantedScopes: [...tokenRecord.grantedScopes], expiresAt: tokenRecord.expiresAt };
      } finally {
        pending.delete(operation.id);
        if (tokenRecord) { tokenRecord.accessToken = ''; tokenRecord.refreshToken = ''; }
        clearSecrets(operation);
        await stopOperation(operation);
      }
    },

    async cancel(operationId) {
      const operation = pending.get(operationId);
      if (!operation) return { cancelled: false };
      pending.delete(operation.id);
      operation.abortController.abort(new DOMException('OAuth authorization cancelled.', 'AbortError'));
      clearSecrets(operation);
      await stopOperation(operation);
      return { cancelled: true };
    },

    getPendingCount() { return pending.size; },
  });
}
