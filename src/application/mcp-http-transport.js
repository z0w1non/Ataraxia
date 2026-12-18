import { validateMcpServer } from '../domain/mcp-server.js';

const protocolVersion = '2026-07-28';
const clientInfo = Object.freeze({ name: 'Ataraxia', version: '1.0.0' });

function invalid(message) { return Object.assign(new TypeError(message), { code: 'MCP_HTTP_TRANSPORT_INVALID' }); }

function validateSignal(signal) {
  if (signal === undefined) return;
  if (!signal || typeof signal.aborted !== 'boolean' || typeof signal.addEventListener !== 'function') {
    throw invalid('MCP HTTP cancellation signal is invalid.');
  }
  signal.throwIfAborted?.();
  if (signal.aborted) throw Object.assign(new Error('MCP HTTP operation was cancelled.'), { name: 'AbortError' });
}

function validateRequest(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request) || request.jsonrpc !== '2.0'
      || !Number.isSafeInteger(request.id) || request.id < 1
      || typeof request.method !== 'string' || !/^[A-Za-z0-9_./-]{1,128}$/u.test(request.method)
      || !request.params || typeof request.params !== 'object' || Array.isArray(request.params)) {
    throw invalid('MCP HTTP operation must be a bounded JSON-RPC request.');
  }
  return request;
}

function responseFor(messages, id, label) {
  if (!Array.isArray(messages) || messages.length > 128) throw invalid(`MCP HTTP ${label} response stream is invalid.`);
  let correlated;
  for (const message of messages) {
    if (!message || typeof message !== 'object' || Array.isArray(message) || message.jsonrpc !== '2.0') {
      throw invalid(`MCP HTTP ${label} response contains a malformed JSON-RPC message.`);
    }
    if (message.id === id) correlated = message;
  }
  if (!correlated) throw invalid(`MCP HTTP ${label} response did not match its request ID.`);
  if (Object.hasOwn(correlated, 'error')) throw Object.assign(new Error(`MCP HTTP ${label} request failed.`), {
    code: 'MCP_RPC_ERROR', rpcCode: Number.isInteger(correlated.error?.code) ? correlated.error.code : undefined,
  });
  if (!correlated.result || typeof correlated.result !== 'object' || Array.isArray(correlated.result)) {
    throw invalid(`MCP HTTP ${label} response result is invalid.`);
  }
  return correlated;
}

export function createMcpStreamableHttpTransport({ sendHttp, createRequestId, getBearerToken = async () => null } = {}) {
  if (typeof sendHttp !== 'function' || typeof createRequestId !== 'function') {
    throw new TypeError('MCP Streamable HTTP transport requires HTTP and request ID ports.');
  }
  if (typeof getBearerToken !== 'function') throw new TypeError('MCP Streamable HTTP transport requires a credential provider.');

  const invokeMcpHttp = async function invokeMcpHttp({ server: serverValue, request: requestValue, signal, transportContext } = {}) {
    const server = validateMcpServer(serverValue);
    if (!server.enabled || server.transport !== 'streamable-http') throw invalid('MCP HTTP server is disabled or uses another transport.');
    validateSignal(signal);
    const request = validateRequest(requestValue);
    if (request.method === 'initialize' || request.method === 'notifications/initialized') {
      throw invalid('MCP initialization methods are owned by the transport.');
    }

    const context = transportContext ?? {};
    const bearerToken = await getBearerToken(server);
    validateSignal(signal);
    if (bearerToken !== null && (typeof bearerToken !== 'string' || !bearerToken || bearerToken.length > 4096
        || /[\0-\x20\x7f]/u.test(bearerToken))) throw invalid('MCP HTTP bearer credential is invalid.');
    if (context.initialized && (context.serverId !== server.id || context.endpoint !== server.endpoint
        || context.protocolVersion !== protocolVersion)) throw invalid('MCP HTTP transport context does not match its server.');
    if (!context.initialized && context.serverId !== undefined) throw invalid('MCP HTTP initialization failed; close the session first.');

    if (!context.initialized) {
      const identifiers = new Set([request.id]);
      let initializationId;
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const candidate = createRequestId();
        if (Number.isSafeInteger(candidate) && candidate > 0 && !identifiers.has(candidate)) {
          initializationId = candidate;
          identifiers.add(candidate);
          break;
        }
      }
      if (initializationId === undefined) throw invalid('MCP HTTP request ID provider did not produce a unique ID.');

      const initialized = await sendHttp(server, {
        jsonrpc: '2.0', id: initializationId, method: 'initialize',
        params: { protocolVersion, capabilities: {}, clientInfo },
      }, { signal, bearerToken: bearerToken ?? undefined });
      if (!initialized || initialized.status !== 200) throw invalid('MCP HTTP server did not accept initialization.');
      const sessionId = initialized.sessionId;
      if (sessionId !== undefined && (typeof sessionId !== 'string' || !sessionId || sessionId.length > 1024 || /[\0\r\n]/u.test(sessionId))) {
        throw invalid('MCP HTTP server session ID is invalid.');
      }
      context.serverId = server.id;
      context.endpoint = server.endpoint;
      context.protocolVersion = protocolVersion;
      context.sessionId = sessionId;
      const initializedResponse = responseFor(initialized.messages, initializationId, 'initialize');
      if (initializedResponse.result.protocolVersion !== protocolVersion) throw invalid('MCP HTTP server negotiated an unsupported protocol version.');

      validateSignal(signal);
      const notification = await sendHttp(server, { jsonrpc: '2.0', method: 'notifications/initialized' }, {
        signal, sessionId, protocolVersion, notification: true, bearerToken: bearerToken ?? undefined,
      });
      if (!notification || ![200, 202].includes(notification.status)
          || (notification.messages?.length ?? 0) > 0) throw invalid('MCP HTTP initialized notification was not accepted.');
      if (notification.sessionId !== undefined && notification.sessionId !== sessionId) {
        throw invalid('MCP HTTP server changed its session ID during initialization.');
      }
      context.initialized = true;
    }

    validateSignal(signal);
    const operation = await sendHttp(server, request, { signal, sessionId: context.sessionId, protocolVersion, bearerToken: bearerToken ?? undefined });
    if (!operation || operation.status !== 200) throw invalid('MCP HTTP server did not return a JSON-RPC response.');
    return responseFor(operation.messages, request.id, request.method);
  };
  invokeMcpHttp.closeSession = async ({ server: serverValue, transportContext } = {}) => {
    const context = transportContext;
    if (!context || (!context.initialized && context.serverId === undefined)) return;
    const server = validateMcpServer(serverValue);
    if (server.id !== context.serverId || server.endpoint !== context.endpoint) throw invalid('MCP HTTP session cleanup target does not match its server.');
    try {
      if (context.sessionId) await sendHttp(server, undefined, {
        sessionId: context.sessionId, protocolVersion, terminateSession: true,
        bearerToken: (await getBearerToken(server)) ?? undefined,
      });
    } finally {
      delete context.initialized;
      delete context.sessionId;
      delete context.serverId;
      delete context.endpoint;
      delete context.protocolVersion;
    }
  };
  return invokeMcpHttp;
}
