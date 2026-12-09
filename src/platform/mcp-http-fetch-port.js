import { validateMcpServer } from '../domain/mcp-server.js';

const maximumMessageBytes = 1_048_576;

function invalid(message) { return Object.assign(new TypeError(message), { code: 'MCP_HTTP_FETCH_INVALID' }); }

async function readBoundedText(response, limit) {
  const contentLength = response.headers.get('content-length');
  if (contentLength !== null) {
    const declared = Number(contentLength);
    if (!Number.isSafeInteger(declared) || declared < 0 || declared > limit) {
      await response.body?.cancel();
      throw new RangeError('MCP HTTP response exceeds its size limit.');
    }
  }
  if (!response.body?.getReader) {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > limit) throw new RangeError('MCP HTTP response exceeds its size limit.');
    return text;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) {
        await reader.cancel();
        throw new RangeError('MCP HTTP response exceeds its size limit.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

function parseJsonMessages(text) {
  let message;
  try { message = JSON.parse(text); } catch { throw invalid('MCP HTTP server returned malformed JSON.'); }
  if (!message || typeof message !== 'object' || Array.isArray(message)) throw invalid('MCP HTTP JSON response must contain one JSON-RPC object.');
  return [message];
}

function parseEventStream(text) {
  const messages = [];
  for (const event of text.split(/\r?\n\r?\n/u)) {
    if (!event.trim()) continue;
    const data = [];
    for (const line of event.split(/\r?\n/u)) {
      if (!line || line.startsWith(':')) continue;
      const separator = line.indexOf(':');
      const field = separator < 0 ? line : line.slice(0, separator);
      if (field === 'data') data.push(separator < 0 ? '' : line.slice(separator + (line[separator + 1] === ' ' ? 2 : 1)));
    }
    if (!data.length) continue;
    if (messages.length >= 128) throw invalid('MCP HTTP event stream exceeds its event limit.');
    const payload = data.join('\n');
    let message;
    try { message = JSON.parse(payload); } catch { throw invalid('MCP HTTP event stream contains malformed JSON.'); }
    if (!message || typeof message !== 'object' || Array.isArray(message)) throw invalid('MCP HTTP event must contain a JSON-RPC object.');
    messages.push(message);
  }
  if (!messages.length) throw invalid('MCP HTTP event stream did not contain a JSON-RPC message.');
  return messages;
}

export function createMcpHttpFetchPort({ fetchImpl = globalThis.fetch, timeoutMs = 300_000,
  maxRequestBytes = maximumMessageBytes, maxResponseBytes = maximumMessageBytes } = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('MCP HTTP port requires fetch.');
  for (const [name, value] of Object.entries({ timeoutMs, maxRequestBytes, maxResponseBytes })) {
    if (!Number.isSafeInteger(value) || value < 1) throw new RangeError(`MCP HTTP ${name} must be a positive integer.`);
  }

  return async function sendMcpHttp(serverValue, request, { signal: operationSignal, sessionId, protocolVersion,
    notification = false, terminateSession = false, bearerToken } = {}) {
    const server = validateMcpServer(serverValue);
    if (!server.enabled || server.transport !== 'streamable-http') throw invalid('MCP HTTP target is disabled or uses another transport.');
    if (bearerToken !== undefined && (typeof bearerToken !== 'string' || !bearerToken
        || bearerToken.length > 4096 || /[\0-\x20\x7f]/u.test(bearerToken))) throw invalid('MCP bearer credential is invalid.');
    if (terminateSession) {
      if (typeof sessionId !== 'string' || !sessionId || sessionId.length > 1024 || /[\0\r\n]/u.test(sessionId)
          || protocolVersion !== '2026-07-28') throw invalid('MCP HTTP session termination request is invalid.');
      const signal = AbortSignal.timeout(timeoutMs);
      const headers = { 'Mcp-Session-Id': sessionId, 'MCP-Protocol-Version': protocolVersion };
      if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;
      const response = await fetchImpl(server.endpoint, { method: 'DELETE', redirect: 'manual', signal, headers });
      if (!response || !Number.isSafeInteger(response.status) || typeof response.headers?.get !== 'function') {
        throw invalid('MCP HTTP session termination returned an invalid response.');
      }
      await response.body?.cancel();
      if (![200, 202, 204, 404, 405].includes(response.status)) {
        throw Object.assign(new Error(`MCP HTTP session termination returned status ${response.status}.`), { code: 'MCP_HTTP_STATUS' });
      }
      return { status: response.status, sessionId, messages: [] };
    }
    if (!request || typeof request !== 'object' || Array.isArray(request) || request.jsonrpc !== '2.0'
        || typeof request.method !== 'string' || !/^[A-Za-z0-9_./-]{1,128}$/u.test(request.method)
        || (!notification && (!Number.isSafeInteger(request.id) || request.id < 1))
        || (notification && Object.hasOwn(request, 'id'))) throw invalid('MCP HTTP JSON-RPC request is invalid.');
    if (operationSignal !== undefined && (!operationSignal || typeof operationSignal.aborted !== 'boolean'
        || typeof operationSignal.addEventListener !== 'function')) throw invalid('MCP HTTP abort signal is invalid.');
    operationSignal?.throwIfAborted?.();
    if (sessionId !== undefined && (typeof sessionId !== 'string' || !sessionId || sessionId.length > 1024 || /[\0\r\n]/u.test(sessionId))) {
      throw invalid('MCP HTTP session ID is invalid.');
    }
    if (protocolVersion !== undefined && protocolVersion !== '2026-07-28') throw invalid('MCP HTTP protocol version is unsupported.');
    const body = JSON.stringify(request);
    if (Buffer.byteLength(body, 'utf8') > maxRequestBytes) throw new RangeError('MCP HTTP request exceeds its size limit.');
    const headers = {
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
    };
    if (sessionId) headers['Mcp-Session-Id'] = sessionId;
    if (protocolVersion) headers['MCP-Protocol-Version'] = protocolVersion;
    if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const signal = operationSignal ? AbortSignal.any([timeoutSignal, operationSignal]) : timeoutSignal;
    const response = await fetchImpl(server.endpoint, {
      method: 'POST', headers, body, redirect: 'manual', signal,
    });
    if (!response || !Number.isSafeInteger(response.status) || typeof response.headers?.get !== 'function') {
      throw invalid('MCP HTTP fetch returned an invalid response.');
    }
    const responseSessionId = response.headers.get('mcp-session-id') ?? sessionId;
    if (responseSessionId !== undefined && (!responseSessionId || responseSessionId.length > 1024 || /[\0\r\n]/u.test(responseSessionId))) {
      await response.body?.cancel();
      throw invalid('MCP HTTP server returned an invalid session ID.');
    }
    if (sessionId && responseSessionId && responseSessionId !== sessionId) {
      await response.body?.cancel();
      throw invalid('MCP HTTP server changed its active session ID.');
    }
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      throw invalid('MCP HTTP redirects are not allowed.');
    }
    if (notification && response.status === 202) {
      await response.body?.cancel();
      return { status: 202, sessionId: responseSessionId, messages: [] };
    }
    if (response.status !== 200) {
      await response.body?.cancel();
      throw Object.assign(new Error(`MCP HTTP server returned status ${response.status}.`), { code: 'MCP_HTTP_STATUS' });
    }
    const contentType = (response.headers.get('content-type') ?? '').split(';', 1)[0].trim().toLowerCase();
    if (!['application/json', 'text/event-stream'].includes(contentType)) {
      await response.body?.cancel();
      throw invalid('MCP HTTP server returned an unsupported content type.');
    }
    const text = await readBoundedText(response, maxResponseBytes);
    const messages = notification && !text.trim() ? []
      : contentType === 'application/json' ? parseJsonMessages(text) : parseEventStream(text);
    return { status: response.status, sessionId: responseSessionId, messages };
  };
}
