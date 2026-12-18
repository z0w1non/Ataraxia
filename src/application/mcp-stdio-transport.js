import { resolveAllowlistedCommand } from '../domain/command-policy.js';
import { utf8ByteLength } from '../domain/utf8-byte-length.js';
import { resolveMcpStdioEnvironment, validateMcpServer } from '../domain/mcp-server.js';

const protocolVersion = '2026-07-28';
const clientInfo = Object.freeze({ name: 'Ataraxia', version: '1.0.0' });
const messageLimitBytes = 1_048_576;
const scheduleDefaultDeadline = (callback, milliseconds) => {
  const timer = setTimeout(callback, milliseconds);
  return () => clearTimeout(timer);
};

function invalid(message) { return Object.assign(new TypeError(message), { code: 'MCP_STDIO_INVALID' }); }

function validateRequest(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request)
      || request.jsonrpc !== '2.0' || !Number.isSafeInteger(request.id) || request.id < 1
      || typeof request.method !== 'string' || !/^[A-Za-z0-9_./-]{1,128}$/u.test(request.method)
      || !request.params || typeof request.params !== 'object' || Array.isArray(request.params)
      || Object.hasOwn(request.params, '_meta')) {
    throw invalid('MCP stdio request is invalid or contains client-owned metadata.');
  }
  const serialized = JSON.stringify(request);
  if (utf8ByteLength(serialized) > messageLimitBytes) throw new RangeError('MCP stdio request exceeds 1 MiB.');
  return serialized;
}

function makeRequest(method, params, id) {
  if (!Number.isSafeInteger(id) || id < 1) throw invalid('MCP stdio request ID must be a positive safe integer.');
  return {
    jsonrpc: '2.0', id, method,
    params: { ...params, _meta: {
      'io.modelcontextprotocol/protocolVersion': protocolVersion,
      'io.modelcontextprotocol/clientInfo': clientInfo,
      'io.modelcontextprotocol/clientCapabilities': {},
    } },
  };
}

function parseResponseLine(line, maximumBytes) {
  if (typeof line !== 'string' || utf8ByteLength(line) > maximumBytes) throw invalid('MCP stdio server emitted an invalid or over-limit line.');
  let message;
  try { message = JSON.parse(line); } catch { throw invalid('MCP stdio server emitted malformed JSON.'); }
  if (!message || typeof message !== 'object' || Array.isArray(message) || message.jsonrpc !== '2.0') {
    throw invalid('MCP stdio server emitted a non-JSON-RPC message.');
  }
  return message;
}

function validateResponse(message, expectedId) {
  if (!Object.hasOwn(message, 'id') || message.id !== expectedId) throw invalid('MCP stdio server returned a mismatched request ID.');
  if (Object.hasOwn(message, 'error')) {
    if (!message.error || !Number.isInteger(message.error.code) || typeof message.error.message !== 'string') {
      throw invalid('MCP stdio server returned a malformed JSON-RPC error.');
    }
    throw Object.assign(new Error(`MCP request failed (${message.error.code}): ${message.error.message}`), {
      code: 'MCP_RPC_ERROR', rpcCode: message.error.code,
    });
  }
  if (!Object.hasOwn(message, 'result') || !message.result || typeof message.result !== 'object' || Array.isArray(message.result)) {
    throw invalid('MCP stdio server response must contain a result object.');
  }
  return message;
}

export function createMcpStdioTransport({ commandSettings, processPort, workingDirectory, pathApi, testCommandRegex, readEnvironment,
  createRequestId, scheduleDeadline = scheduleDefaultDeadline } = {}) {
  if (!Array.isArray(commandSettings?.allowed_commands) || !processPort
      || typeof processPort.start !== 'function' || typeof processPort.writeLine !== 'function'
      || typeof processPort.readLine !== 'function' || typeof processPort.stop !== 'function'
      || typeof readEnvironment !== 'function' || typeof createRequestId !== 'function'
      || typeof scheduleDeadline !== 'function'
      || typeof pathApi?.isAbsolute !== 'function'
      || typeof testCommandRegex !== 'function'
      || typeof workingDirectory !== 'string' || !pathApi.isAbsolute(workingDirectory)) {
    throw new TypeError('MCP stdio transport requires Harness policy, process ports, an absolute working directory, and environment/ID ports.');
  }

  return async function invokeMcpStdio({ server: serverValue, request, signal } = {}) {
    const server = validateMcpServer(serverValue);
    if (!server.enabled) throw invalid('MCP server is disabled.');
    if (server.transport !== 'stdio') throw invalid('MCP stdio transport requires a stdio server.');
    if (signal !== undefined && (typeof signal?.aborted !== 'boolean' || typeof signal?.addEventListener !== 'function'
        || typeof signal?.removeEventListener !== 'function')) {
      throw invalid('MCP stdio abort signal is invalid.');
    }
    if (signal?.aborted) throw Object.assign(new Error('MCP stdio operation was cancelled before process startup.'), { name: 'AbortError' });
    const requestLine = validateRequest(request);
    const command = await resolveAllowlistedCommand(commandSettings, {
      command_id: server.command_id,
      arguments: server.arguments,
    }, testCommandRegex);
    const environment = resolveMcpStdioEnvironment(server, readEnvironment);
    if (signal?.aborted) throw Object.assign(new Error('MCP stdio operation was cancelled before process startup.'), { name: 'AbortError' });
    const operation = new AbortController();
    let expired = false;
    const onAbort = () => operation.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    const cancelDeadline = scheduleDeadline(() => { expired = true; operation.abort(); }, command.timeout_seconds * 1000);
    let session;
    try {
      session = await processPort.start(command, workingDirectory, environment, operation.signal);
      if (!session) throw invalid('MCP stdio process port did not start a process.');
      const checkCancellation = () => {
        if (operation.signal.aborted) throw Object.assign(new Error('MCP stdio operation was cancelled.'), { name: 'AbortError' });
      };
      const writeLine = async (line) => {
        checkCancellation();
        await processPort.writeLine(session, line, operation.signal);
        checkCancellation();
      };
      let nextId = createRequestId();
      async function exchange(message) {
        const line = JSON.stringify(message);
        if (utf8ByteLength(line) > messageLimitBytes) throw new RangeError('MCP stdio request exceeds 1 MiB.');
        await writeLine(line);
        for (let attempt = 0; attempt < 33; attempt += 1) {
          checkCancellation();
          const responseLine = await processPort.readLine(session, messageLimitBytes, Math.min(300, command.timeout_seconds), operation.signal);
          if (responseLine === null || responseLine === undefined) throw invalid('MCP stdio server closed its response stream.');
          const response = parseResponseLine(responseLine, messageLimitBytes);
          if (!Object.hasOwn(response, 'id') && typeof response.method === 'string') continue;
          return validateResponse(response, message.id);
        }
        throw invalid('MCP stdio server emitted too many notifications before a response.');
      }
      if (!Number.isSafeInteger(nextId) || nextId < 1) throw invalid('MCP request ID provider returned an invalid ID.');
      const initialization = makeRequest('initialize', {
        protocolVersion,
        capabilities: {},
        clientInfo,
      }, nextId);
      const initializedResponse = await exchange(initialization);
      if (initializedResponse.result.protocolVersion !== protocolVersion) throw invalid('MCP stdio server negotiated an unsupported protocol version.');
      await writeLine(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }));
      const activeRequest = makeRequest(request.method, request.params, request.id);
      const response = await exchange(activeRequest);
      if (operation.signal.aborted) throw Object.assign(new Error('MCP stdio operation was cancelled.'), { name: 'AbortError' });
      return response;
    } catch (error) {
      if (expired) throw Object.assign(new Error('MCP stdio operation timed out.'), { code: 'MCP_STDIO_TIMEOUT' });
      throw error;
    } finally {
      cancelDeadline();
      signal?.removeEventListener('abort', onAbort);
      if (session) await processPort.stop(session);
    }
  };
}
