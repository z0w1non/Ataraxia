import { validateOpenApiHttpUrl } from '../domain/openapi.js';

const MAX_BODY_BYTES = 1_048_576;
const METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);

function validateBounds(options = {}) {
  const timeoutMs = options.timeoutMs ?? 20_000;
  const maxResponseBytes = options.maxResponseBytes ?? MAX_BODY_BYTES;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 20_000
      || !Number.isSafeInteger(maxResponseBytes) || maxResponseBytes < 1 || maxResponseBytes > MAX_BODY_BYTES) {
    throw new TypeError('OpenAPI HTTP timeout or response bound is invalid');
  }
  return { timeoutMs, maxResponseBytes };
}

async function readBounded(response, limit) {
  const length = response.headers?.get?.('content-length');
  if (length && /^\d+$/u.test(length) && Number(length) > limit) {
    try { await response.body?.cancel?.(); } catch {}
    throw new TypeError('OpenAPI HTTP response exceeds the configured byte limit');
  }
  if (!response.body?.getReader) {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > limit) throw new TypeError('OpenAPI HTTP response exceeds the configured byte limit');
    return text;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new TypeError('OpenAPI HTTP response exceeds the configured byte limit');
      }
      chunks.push(Buffer.from(value));
    }
  } finally { reader.releaseLock(); }
  return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
}

export function createOpenApiHttpPort({ fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('OpenAPI HTTP port requires fetch');

  async function request(urlValue, init, options) {
    const { timeoutMs, maxResponseBytes } = validateBounds(options);
    const url = validateOpenApiHttpUrl(urlValue, 'OpenAPI HTTP URL', { allowQuery: init.method !== 'GET' || urlValue.includes('?') });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('OpenAPI HTTP request timed out')), timeoutMs);
    try {
      const response = await fetchImpl(url.href, { ...init, redirect: 'manual', credentials: 'omit', cache: 'no-store',
        referrerPolicy: 'no-referrer', signal: controller.signal });
      const body = await readBounded(response, maxResponseBytes);
      return { status: response.status, contentType: response.headers?.get?.('content-type') ?? '', body };
    } finally { clearTimeout(timer); }
  }

  return Object.freeze({
    async getSpecification(server, options = {}) {
      const url = validateOpenApiHttpUrl(server?.spec_url, 'OpenAPI specification URL');
      return request(url.href, { method: 'GET', headers: { Accept: 'application/json' } }, options);
    },
    async sendRequest(requestValue, options = {}) {
      if (!requestValue || !METHODS.has(requestValue.method) || typeof requestValue.uri !== 'string'
          || !requestValue.headers || typeof requestValue.headers !== 'object' || Array.isArray(requestValue.headers)
          || typeof requestValue.body !== 'string' || Buffer.byteLength(requestValue.body, 'utf8') > 524_288) {
        throw new TypeError('OpenAPI HTTP request envelope is invalid');
      }
      const headers = new Headers();
      const entries = Object.entries(requestValue.headers);
      if (entries.length > 64) throw new TypeError('OpenAPI HTTP request has too many headers');
      for (const [name, value] of entries) {
        if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,128}$/u.test(name) || typeof value !== 'string'
            || value.length > 8192 || /[\r\n\x00]/u.test(value)) throw new TypeError('OpenAPI HTTP request header is invalid');
        headers.set(name, value);
      }
      return request(requestValue.uri, { method: requestValue.method, headers,
        ...(requestValue.body ? { body: requestValue.body } : {}) }, options);
    },
  });
}
