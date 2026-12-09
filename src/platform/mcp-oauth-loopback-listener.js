import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

function invalid(message) { return Object.assign(new TypeError(message), { code: 'MCP_OAUTH_LISTENER_INVALID' }); }
function abortError() { return new DOMException('OAuth callback listener was stopped.', 'AbortError'); }

export function createMcpOAuthLoopbackListener({ createHttpServer = createServer, createListenerId = randomUUID } = {}) {
  if (typeof createHttpServer !== 'function' || typeof createListenerId !== 'function') {
    throw new TypeError('MCP OAuth callback listener requires HTTP server and ID providers.');
  }
  const active = new Map();

  return Object.freeze({
    async start({ serverId, host = '127.0.0.1', path = '/oauth/callback', lifetimeMs = 300_000 } = {}) {
      if (typeof serverId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u.test(serverId)
          || host !== '127.0.0.1' || path !== '/oauth/callback'
          || !Number.isSafeInteger(lifetimeMs) || lifetimeMs < 30_000 || lifetimeMs > 600_000) {
        throw invalid('MCP OAuth callback listener binding is invalid.');
      }
      const listenerId = createListenerId();
      if (typeof listenerId !== 'string' || !listenerId || active.has(listenerId)) throw invalid('MCP OAuth listener ID is invalid or already active.');
      const handle = { listenerId, serverId, stopped: false, accepted: false, callbackUrl: '', waiter: null, failure: null };
      const server = createHttpServer({ maxHeaderSize: 16_384 }, (request, response) => {
        response.setHeader('Cache-Control', 'no-store');
        response.setHeader('Pragma', 'no-cache');
        response.setHeader('X-Content-Type-Options', 'nosniff');
        response.setHeader('Content-Security-Policy', "default-src 'none'");
        if (request.method !== 'GET' || typeof request.url !== 'string' || request.url.length > 16_384) {
          response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
          response.end('Invalid authorization response.');
          return;
        }
        let callback;
        try { callback = new URL(request.url, handle.redirectUri); }
        catch {
          response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
          response.end('Invalid authorization response.');
          return;
        }
        if (callback.pathname !== path || callback.hash || callback.username || callback.password) {
          response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          response.end('Not found.');
          return;
        }
        if (handle.accepted) {
          response.writeHead(410, { 'Content-Type': 'text/plain; charset=utf-8' });
          response.end('Authorization response already received.');
          return;
        }
        handle.accepted = true;
        handle.callbackUrl = new URL(`${path}${callback.search}`, handle.redirectUri).href;
        response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Authorization response received. Return to Ataraxia.');
        handle.waiter?.resolve(handle.callbackUrl);
      });
      handle.server = server;
      server.on('error', (error) => {
        handle.failure = error;
        handle.waiter?.reject(error);
      });
      active.set(listenerId, handle);
      try {
        await new Promise((resolve, reject) => {
          server.once('listening', resolve);
          server.once('error', reject);
          server.listen(0, '127.0.0.1');
        });
        const address = server.address();
        if (!address || typeof address === 'string' || address.address !== '127.0.0.1'
            || !Number.isSafeInteger(address.port) || address.port < 1024) throw invalid('MCP OAuth callback listener did not bind an explicit IPv4 loopback port.');
        handle.redirectUri = `http://127.0.0.1:${address.port}${path}`;
        return { handle, redirectUri: handle.redirectUri };
      } catch (error) {
        active.delete(listenerId);
        try { server.close(); } catch { /* Preserve bind failure. */ }
        throw error;
      }
    },

    async wait(handleValue, { signal, timeoutMs } = {}) {
      const handle = active.get(handleValue?.listenerId);
      if (!handle || handle !== handleValue || handle.stopped) throw invalid('MCP OAuth callback listener is missing or stopped.');
      if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 600_000) throw invalid('MCP OAuth callback wait timeout is invalid.');
      if (signal !== undefined && (!signal || typeof signal.aborted !== 'boolean'
          || typeof signal.addEventListener !== 'function')) throw invalid('MCP OAuth callback abort signal is invalid.');
      signal?.throwIfAborted?.();
      if (handle.failure) throw handle.failure;
      if (handle.callbackUrl) return handle.callbackUrl;
      if (handle.waiter) throw invalid('MCP OAuth callback listener already has a waiting operation.');
      return new Promise((resolve, reject) => {
        const finish = (callback, value) => {
          clearTimeout(timeout);
          signal?.removeEventListener('abort', onAbort);
          handle.waiter = null;
          callback(value);
        };
        const onAbort = () => finish(reject, signal.reason ?? abortError());
        const timeout = setTimeout(() => finish(reject, Object.assign(new Error('MCP OAuth callback timed out.'), { code: 'MCP_OAUTH_CALLBACK_TIMEOUT' })), timeoutMs);
        handle.waiter = { resolve: (value) => finish(resolve, value), reject: (error) => finish(reject, error) };
        signal?.addEventListener('abort', onAbort, { once: true });
        if (signal?.aborted) onAbort();
      });
    },

    async stop(handleValue) {
      const handle = active.get(handleValue?.listenerId);
      if (!handle || handle !== handleValue) return { stopped: false };
      active.delete(handle.listenerId);
      handle.stopped = true;
      handle.waiter?.reject(abortError());
      await new Promise((resolve) => {
        if (!handle.server.listening) { resolve(); return; }
        handle.server.close(() => resolve());
      });
      return { stopped: true };
    },

    getActiveCount() { return active.size; },
  });
}
