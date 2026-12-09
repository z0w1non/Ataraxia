import https from 'node:https';
import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { isPublicInternetIp, validatePublicHttpsPageUrl, validateWebSearchEndpoint } from '../domain/web-research.js';

const MAX_BYTES = 1_048_576;

function limits(options = {}) {
  const timeoutMs = options.timeoutMs ?? 12_000;
  const maxResponseBytes = options.maxResponseBytes ?? MAX_BYTES;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 12_000
      || !Number.isSafeInteger(maxResponseBytes) || maxResponseBytes < 1 || maxResponseBytes > MAX_BYTES) {
    throw new TypeError('Web research HTTP bounds are invalid');
  }
  return { timeoutMs, maxResponseBytes };
}

async function readResponse(response, maximumBytes) {
  const length = response.headers?.get?.('content-length');
  if (length && /^\d+$/u.test(length) && Number(length) > maximumBytes) {
    try { await response.body?.cancel?.(); } catch {}
    throw new TypeError('Web research response exceeds its configured byte limit');
  }
  if (!response.body?.getReader) {
    const body = await response.text();
    if (Buffer.byteLength(body, 'utf8') > maximumBytes) throw new TypeError('Web research response exceeds its configured byte limit');
    return body;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maximumBytes) { await reader.cancel(); throw new TypeError('Web research response exceeds its configured byte limit'); }
      chunks.push(Buffer.from(value));
    }
  } finally { reader.releaseLock(); }
  return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
}

function requestPinnedHttps(url, addresses, timeoutMs, maximumBytes) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let total = 0;
    const chunks = [];
    const hostname = url.hostname.replace(/^\[|\]$/gu, '');
    const lookup = (_host, options, callback) => {
      if (options?.all) callback(null, addresses.map(({ address, family }) => ({ address, family })));
      else callback(null, addresses[0].address, addresses[0].family);
    };
    const request = https.request({ protocol: 'https:', hostname, port: url.port || 443,
      path: `${url.pathname}${url.search}`, method: 'GET', headers: { Accept: 'text/html,application/xhtml+xml', 'User-Agent': 'Ataraxia local reader' },
      ...(isIP(hostname) ? {} : { servername: hostname }), lookup, rejectUnauthorized: true,
    }, (response) => {
      response.on('data', (chunk) => {
        total += chunk.byteLength;
        if (total > maximumBytes) { request.destroy(new TypeError('Webpage response exceeds its configured byte limit')); return; }
        chunks.push(chunk);
      });
      response.on('end', () => {
        if (settled) return;
        settled = true;
        resolve({ status: response.statusCode ?? 0, contentType: response.headers['content-type'] ?? '', body: Buffer.concat(chunks).toString('utf8') });
      });
      response.on('error', (error) => { if (!settled) { settled = true; reject(error); } });
    });
    const timer = setTimeout(() => request.destroy(new Error('Webpage request timed out')), timeoutMs);
    request.on('error', (error) => { if (!settled) { settled = true; reject(error); } });
    request.on('close', () => clearTimeout(timer));
    request.end();
  });
}

export function createWebResearchHttpPort({ fetchImpl = globalThis.fetch,
  resolveHost = (host) => dnsLookup(host, { all: true, verbatim: true }),
  requestPinned = requestPinnedHttps } = {}) {
  if (typeof fetchImpl !== 'function' || typeof resolveHost !== 'function' || typeof requestPinned !== 'function') {
    throw new TypeError('Web research HTTP port requires fetch, DNS, and pinned request adapters');
  }
  return Object.freeze({
    async searchJson(urlValue, options = {}) {
      const { timeoutMs, maxResponseBytes } = limits(options);
      const url = new URL(urlValue);
      const endpoint = validateWebSearchEndpoint(`${url.origin}${url.pathname}`);
      if (url.origin + url.pathname !== endpoint || url.searchParams.get('format') !== 'json'
          || !url.searchParams.has('q') || url.searchParams.get('categories') !== 'general') throw new TypeError('SearXNG request URL is invalid');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(new Error('Web search request timed out')), timeoutMs);
      try {
        const response = await fetchImpl(url.href, { method: 'GET', headers: { Accept: 'application/json' }, redirect: 'manual',
          credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: controller.signal });
        return { status: response.status, contentType: response.headers?.get?.('content-type') ?? '',
          body: await readResponse(response, maxResponseBytes) };
      } finally { clearTimeout(timer); }
    },

    async readPage(urlValue, options = {}) {
      const { timeoutMs, maxResponseBytes } = limits(options);
      const canonicalUrl = validatePublicHttpsPageUrl(urlValue);
      const url = new URL(canonicalUrl);
      const deadline = Date.now() + timeoutMs;
      let timer;
      try {
        const timeout = new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('Webpage request timed out')), timeoutMs);
        });
        const addresses = await Promise.race([resolveHost(url.hostname.replace(/^\[|\]$/gu, '')), timeout]);
        if (!Array.isArray(addresses) || !addresses.length || addresses.some((entry) => !entry || !isPublicInternetIp(entry.address))) {
          throw new TypeError('Webpage host resolved to a local or non-public IP address');
        }
        const remainingMs = Math.max(1, deadline - Date.now());
        const response = await Promise.race([requestPinned(url, addresses, remainingMs, maxResponseBytes), timeout]);
        return { ...response, finalUrl: canonicalUrl };
      } finally { clearTimeout(timer); }
    },
  });
}
