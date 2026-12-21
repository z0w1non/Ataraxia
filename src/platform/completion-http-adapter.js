import { completionWireRequest } from '../domain/model-request-parameters.js';

const endpointPathPattern = /^\/[A-Za-z0-9._~!$&'()*+,;=:@%/-]*$/;

function validateEndpoint(config) {
  if (config === null || typeof config !== 'object') throw new TypeError('Completion configuration is required.');
  if (typeof config.api_server !== 'string' || typeof config.generate_path !== 'string') {
    throw new TypeError('Completion server and endpoint path are required.');
  }
  let base;
  try {
    base = new URL(config.api_server);
  } catch {
    throw new TypeError('Completion server must be an absolute HTTP(S) URL.');
  }
  if (!['http:', 'https:'].includes(base.protocol) || !base.hostname || base.username || base.password
      || base.search || base.hash) {
    throw new TypeError('Completion server must be an absolute HTTP(S) URL without credentials, query, or fragment.');
  }
  const endpoint = config.generate_path;
  if (!endpointPathPattern.test(endpoint) || endpoint.startsWith('//') || endpoint.split('/').some((part) => part === '..')) {
    throw new TypeError('Completion endpoint contains unsupported characters or traversal segments.');
  }
  return new URL(endpoint, base).href;
}

async function readBoundedText(response, maximumBytes) {
  const declaredLength = response.headers.get('content-length');
  if (declaredLength !== null && Number(declaredLength) > maximumBytes) {
    await response.body?.cancel();
    throw new RangeError('Completion response exceeds the configured size limit.');
  }
  if (!response.body?.getReader) {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maximumBytes) {
      throw new RangeError('Completion response exceeds the configured size limit.');
    }
    return text;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let byteLength = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      byteLength += value.byteLength;
      if (byteLength > maximumBytes) {
        await reader.cancel();
        throw new RangeError('Completion response exceeds the configured size limit.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

async function readCompletionEvents(response, maximumBytes, onText) {
  if (!response.body?.getReader) throw new TypeError('Completion event stream is unavailable.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let buffer = '', data = [], content = '', finishReason, usage, bytes = 0, doneEvent = false;
  function dispatch() {
    if (!data.length) return;
    const payload = data.join('\n'); data = [];
    if (payload === '[DONE]') { doneEvent = true; return; }
    let event;
    try { event = JSON.parse(payload); } catch { throw new TypeError('Completion service returned an invalid event.'); }
    if (event.error) throw new Error('Completion service returned a stream error.');
    usage = event.usage ?? usage;
    const choice = event.choices?.find(item => (item.index ?? 0) === 0);
    const delta = choice?.delta?.content ?? choice?.text;
    if (delta !== undefined && delta !== null && typeof delta !== 'string') throw new TypeError('Invalid completion delta.');
    if (delta) { content += delta; onText?.(content); }
    if (choice?.finish_reason != null) finishReason = choice.finish_reason;
  }
  function lines(final = false) {
    let newline;
    while ((newline = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, newline).replace(/\r$/u, ''); buffer = buffer.slice(newline + 1);
      if (!line) dispatch();
      else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /u, ''));
    }
    if (final && (buffer || data.length)) throw new TypeError('Completion event stream ended mid-event.');
  }
  try {
    while (!doneEvent) {
      const chunk = await reader.read();
      if (chunk.done) { buffer += decoder.decode(); lines(true); break; }
      bytes += chunk.value.byteLength;
      if (bytes > maximumBytes) throw new RangeError('Completion response exceeds the configured size limit.');
      buffer += decoder.decode(chunk.value, { stream: true }); lines();
    }
    if (!finishReason) throw new TypeError('Completion event stream ended without a finish reason.');
    return { choices: [{ finish_reason: finishReason, message: { content } }], ...(usage ? { usage } : {}) };
  } finally {
    try { await reader.cancel(); } finally { reader.releaseLock(); }
  }
}

export function createCompletionHttpAdapter({ fetchImpl = globalThis.fetch, timeoutMs = 300_000, maxResponseBytes = 1_048_576 } = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('Completion adapter requires fetch.');
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1) throw new RangeError('Completion timeout must be positive.');
  if (!Number.isSafeInteger(maxResponseBytes) || maxResponseBytes < 1) {
    throw new RangeError('Completion response size limit must be positive.');
  }
  return async function sendCompletion(config, request, { signal: operationSignal, onText } = {}) {
    const url = validateEndpoint(config);
    if (request === null || typeof request !== 'object' || Array.isArray(request)) {
      throw new TypeError('Completion request must be an object.');
    }
    if (operationSignal !== undefined
        && (!operationSignal || typeof operationSignal.addEventListener !== 'function' || typeof operationSignal.aborted !== 'boolean')) {
      throw new TypeError('Completion cancellation signal is invalid.');
    }
    operationSignal?.throwIfAborted?.();
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const signal = operationSignal ? AbortSignal.any([timeoutSignal, operationSignal]) : timeoutSignal;
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8', accept: request.stream ? 'text/event-stream, application/json' : 'application/json' },
      body: JSON.stringify(completionWireRequest(config, request)),
      redirect: 'error',
      signal,
    });
    if (!response || typeof response.status !== 'number' || typeof response.headers?.get !== 'function') {
      throw new TypeError('Completion transport returned an invalid response.');
    }
    if (!response.ok) throw new Error(`Completion service returned HTTP ${response.status}.`);
    const contentType = response.headers.get('content-type') ?? '';
    if (request.stream && /^text\/event-stream(?:\s*;|\s*$)/iu.test(contentType)) {
      return readCompletionEvents(response, maxResponseBytes, onText);
    }
    if (!/^application\/(?:[a-z0-9.+-]+\+)?json(?:\s*;|\s*$)/i.test(contentType)) {
      throw new TypeError('Completion service returned a non-JSON response.');
    }
    let parsed;
    try {
      parsed = JSON.parse(await readBoundedText(response, maxResponseBytes));
    } catch (error) {
      if (error instanceof RangeError) throw error;
      throw new TypeError('Completion service returned invalid JSON.');
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new TypeError('Completion service response must be a JSON object.');
    }
    return parsed;
  };
}
