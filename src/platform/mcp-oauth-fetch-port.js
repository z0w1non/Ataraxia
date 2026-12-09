const responseLimit = 65_536;

function invalid(message, code = 'MCP_OAUTH_FETCH_INVALID') {
  return Object.assign(new TypeError(message), { code });
}

function validateEndpoint(value) {
  let url;
  try { url = new URL(value); } catch { throw invalid('MCP OAuth endpoint must be an absolute URL.'); }
  const loopback = ['localhost', '127.0.0.1', '[::1]', '::1'].includes(url.hostname.toLowerCase());
  if (!['https:', 'http:'].includes(url.protocol) || !url.hostname || url.username || url.password || url.hash
      || (url.protocol === 'http:' && !loopback)) throw invalid('MCP OAuth endpoint must use HTTPS unless it targets loopback.');
  return url.href;
}

function signalFor(signal, timeoutMs) {
  if (signal !== undefined && (!signal || typeof signal.aborted !== 'boolean'
      || typeof signal.addEventListener !== 'function')) throw invalid('MCP OAuth cancellation signal is invalid.');
  signal?.throwIfAborted?.();
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

async function readBody(response, limit) {
  const declared = response.headers.get('content-length');
  if (declared !== null) {
    const bytes = Number(declared);
    if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > limit) {
      await response.body?.cancel();
      throw invalid('MCP OAuth response exceeds its size limit.', 'MCP_OAUTH_RESPONSE_TOO_LARGE');
    }
  }
  if (!response.body?.getReader) {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > limit) throw invalid('MCP OAuth response exceeds its size limit.', 'MCP_OAUTH_RESPONSE_TOO_LARGE');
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
        throw invalid('MCP OAuth response exceeds its size limit.', 'MCP_OAUTH_RESPONSE_TOO_LARGE');
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export function createMcpOAuthFetchPort({ fetchImpl = globalThis.fetch, timeoutMs = 15_000,
  maxResponseBytes = responseLimit } = {}) {
  if (typeof fetchImpl !== 'function' || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60_000
      || !Number.isSafeInteger(maxResponseBytes) || maxResponseBytes < 1 || maxResponseBytes > responseLimit) {
    throw new TypeError('MCP OAuth fetch port configuration is invalid.');
  }

  async function send(urlValue, init, { signal, timeoutMs: requestTimeout = timeoutMs,
    maxResponseBytes: requestLimit = maxResponseBytes } = {}) {
    const url = validateEndpoint(urlValue);
    if (!Number.isSafeInteger(requestTimeout) || requestTimeout < 1 || requestTimeout > 60_000
        || !Number.isSafeInteger(requestLimit) || requestLimit < 1 || requestLimit > responseLimit) {
      throw invalid('MCP OAuth request limits are invalid.');
    }
    const response = await fetchImpl(url, { ...init, redirect: 'manual', signal: signalFor(signal, requestTimeout) });
    if (!response || !Number.isSafeInteger(response.status) || typeof response.headers?.get !== 'function') {
      throw invalid('MCP OAuth fetch returned an invalid response.');
    }
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      throw invalid('MCP OAuth redirects are not allowed.', 'MCP_OAUTH_REDIRECT_REJECTED');
    }
    return { status: response.status, contentType: response.headers.get('content-type') ?? '',
      body: await readBody(response, requestLimit) };
  }

  return Object.freeze({
    getMetadata(url, { signal } = {}) {
      return send(url, { method: 'GET', headers: { Accept: 'application/json' } }, { signal });
    },
    postToken(url, headers, body, options = {}) {
      if (!headers || headers['Content-Type'] !== 'application/x-www-form-urlencoded'
          || headers.Accept !== 'application/json' || typeof body !== 'string'
          || Buffer.byteLength(body, 'utf8') > responseLimit) throw invalid('MCP OAuth token request is invalid.');
      return send(url, { method: 'POST', headers, body }, options);
    },
    revokeToken(url, headers, body, options = {}) {
      if (!headers || headers['Content-Type'] !== 'application/x-www-form-urlencoded'
          || headers.Accept !== 'application/json' || typeof body !== 'string'
          || Buffer.byteLength(body, 'utf8') > responseLimit) throw invalid('MCP OAuth revocation request is invalid.');
      return send(url, { method: 'POST', headers, body }, options);
    },
  });
}
