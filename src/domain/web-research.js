import { getIpAddressFamily } from './ip-address.js';
export { formatWebPageContext, formatWebSearchContext } from './web-research-context.js';

const ACTIVE_TAGS = /<(script|style|noscript|svg|template|iframe|object)\b[^>]*>[\s\S]*?<\/\1\s*>/giu;

export function validateWebSearchEndpoint(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 2048) throw new TypeError('Web search endpoint is required and bounded');
  let url;
  try { url = new URL(value.trim()); } catch { throw new TypeError('Web search endpoint must be an absolute HTTP(S) URL'); }
  const authority = value.trim().match(/^[A-Za-z][A-Za-z0-9+.-]*:\/\/([^/?#]*)/u)?.[1] ?? '';
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password || authority.includes('@')
      || value.includes('?') || value.includes('#')) throw new TypeError('Web search endpoint contains an unsupported scheme or URL component');
  if (url.protocol === 'http:') {
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/gu, '');
    const loopback = host === 'localhost' || host.endsWith('.localhost')
      || (getIpAddressFamily(host) === 4 && host.startsWith('127.')) || host === '::1';
    if (!loopback) throw new TypeError('Non-loopback web search endpoints must use HTTPS');
  }
  return url.href;
}

export function createSearxngSearchUrl(endpoint, query, maximumResults = 5) {
  const base = new URL(validateWebSearchEndpoint(endpoint));
  if (!Number.isInteger(maximumResults) || maximumResults < 1 || maximumResults > 10) throw new TypeError('Web search result count must be from 1 to 10');
  if (typeof query !== 'string' || !query.trim() || query.trim().length > 512) throw new TypeError('Web search query is empty or exceeds its 512 character limit');
  const path = base.pathname.replace(/\/$/u, '');
  if (!/\/search$/iu.test(path)) base.pathname = `${path}/search`;
  base.search = `format=json&q=${encodeURIComponent(query.trim())}&categories=general`;
  return base.href;
}

function plainText(value, maximumLength) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/gu, '').replace(/\s+/gu, ' ').trim().slice(0, maximumLength);
}

function normalizedResultUrl(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 4096) return null;
  let url;
  try { url = new URL(value.trim()); } catch { return null; }
  const authority = value.trim().match(/^[A-Za-z][A-Za-z0-9+.-]*:\/\/([^/?#]*)/u)?.[1] ?? '';
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password || authority.includes('@')) return null;
  url.hash = '';
  return url.href.replace(/\/$/u, '');
}

export function normalizeSearxngResults(payload, maximumResults = 5, maximumTitleLength = 120, maximumSnippetLength = 1200) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) || !Array.isArray(payload.results)) throw new TypeError('SearXNG response has no results array');
  if (!Number.isInteger(maximumResults) || maximumResults < 1 || maximumResults > 10
      || !Number.isInteger(maximumTitleLength) || maximumTitleLength < 1 || maximumTitleLength > 120
      || !Number.isInteger(maximumSnippetLength) || maximumSnippetLength < 1 || maximumSnippetLength > 2000) throw new TypeError('Web search result limits are invalid');
  const seen = new Set();
  const output = [];
  for (const item of payload.results) {
    if (output.length >= maximumResults) break;
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const title = plainText(item.title, maximumTitleLength);
    const url = normalizedResultUrl(item.url);
    if (!title || !url || seen.has(url.toLowerCase())) continue;
    seen.add(url.toLowerCase());
    output.push({ id: `web-${String(output.length + 1).padStart(3, '0')}`, title, url,
      snippet: plainText(item.content, maximumSnippetLength), published_date: plainText(item.publishedDate, 64) });
  }
  return output;
}

function ipBytes(address) {
  const value = address.toLowerCase().replace(/^\[|\]$/gu, '').split('%', 1)[0];
  if (getIpAddressFamily(value) === 4) return { version: 4, bytes: value.split('.').map(Number) };
  if (getIpAddressFamily(value) !== 6) return null;
  let groups = value.split('::');
  if (groups.length > 2) return null;
  const left = groups[0] ? groups[0].split(':') : [];
  const right = groups.length === 2 && groups[1] ? groups[1].split(':') : [];
  const missing = 8 - left.length - right.length;
  if (missing < 0 || (groups.length === 1 && missing !== 0)) return null;
  const all = [...left, ...Array(missing).fill('0'), ...right];
  if (all.length !== 8 || all.some((part) => !/^[0-9a-f]{1,4}$/u.test(part))) return null;
  return { version: 6, bytes: all.flatMap((part) => { const n = Number.parseInt(part, 16); return [n >> 8, n & 255]; }) };
}

function prefixMatches(bytes, prefix, bits) {
  for (let index = 0; index < Math.ceil(bits / 8); index += 1) {
    const remaining = bits - index * 8;
    const mask = remaining >= 8 ? 255 : 256 - (1 << (8 - remaining));
    if ((bytes[index] & mask) !== (prefix[index] & mask)) return false;
  }
  return true;
}

export function isPublicInternetIp(value) {
  const ip = ipBytes(value);
  if (!ip) return false;
  const b = ip.bytes;
  if (ip.version === 4) {
    const blocked = [
      [[0], 8], [[10], 8], [[100, 64], 10], [[127], 8], [[169, 254], 16], [[172, 16], 12],
      [[192, 0, 0], 24], [[192, 0, 2], 24], [[192, 88, 99], 24], [[192, 168], 16],
      [[198, 18], 15], [[198, 51, 100], 24], [[203, 0, 113], 24], [[224], 4], [[240], 4],
    ];
    return !blocked.some(([prefix, bits]) => prefixMatches(b, prefix, bits));
  }
  const mapped = b.slice(0, 10).every((byte) => byte === 0) && b[10] === 255 && b[11] === 255;
  if (mapped) return isPublicInternetIp(`${b[12]}.${b[13]}.${b[14]}.${b[15]}`);
  const globalUnicast = (b[0] & 0xe0) === 0x20;
  const special = prefixMatches(b, [0x20, 0x01, 0x00, 0x00], 32)
    || prefixMatches(b, [0x20, 0x01, 0x0d, 0xb8], 32)
    || prefixMatches(b, [0x20, 0x02], 16);
  return globalUnicast && !special;
}

export function validatePublicHttpsPageUrl(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 4096) throw new TypeError('Webpage source URL is invalid');
  let url;
  try { url = new URL(value.trim()); } catch { throw new TypeError('Webpage source must be an absolute public HTTPS URL'); }
  const authority = value.trim().match(/^https:\/\/([^/?#]*)/iu)?.[1] ?? '';
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password || authority.includes('@')) throw new TypeError('Webpage source must be an absolute public HTTPS URL without credentials');
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/gu, '');
  if (getIpAddressFamily(hostname)) {
    if (!isPublicInternetIp(hostname)) throw new TypeError('Webpage source cannot target a local or non-public IP address');
  } else if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')
      || hostname.endsWith('.internal') || !hostname.includes('.')) {
    throw new TypeError('Webpage source host must be a public internet hostname');
  }
  url.hash = '';
  return url.href;
}

function decodeHtml(value) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return value.replace(/&(#(?:x[0-9a-f]+|[0-9]+)|[a-z]+);/giu, (entity, name) => {
    if (name[0] === '#') {
      const hex = name[1]?.toLowerCase() === 'x';
      const code = Number.parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
    }
    return named[name.toLowerCase()] ?? entity;
  });
}

export function extractWebPageHtml(html, maximumCharacters = 20_000) {
  if (typeof html !== 'string' || !html.trim()) throw new TypeError('Webpage response is empty');
  if (!Number.isInteger(maximumCharacters) || maximumCharacters < 1 || maximumCharacters > 100_000) throw new TypeError('Webpage text limit is invalid');
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/iu);
  let title = titleMatch ? decodeHtml(titleMatch[1].replace(/<[^>]+>/gu, ' ')).replace(/\s+/gu, ' ').trim() : '';
  let content = html.replace(ACTIVE_TAGS, ' ').replace(/<!--[\s\S]*?-->/gu, ' ')
    .replace(/<\s*br\s*\/?\s*>|<\/\s*(p|div|article|section|main|li|h[1-6]|tr|blockquote)\s*>/giu, '\n')
    .replace(/<[^>]*>/gu, ' ');
  content = decodeHtml(content).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/gu, '').replace(/[ \t\f\v]+/gu, ' ')
    .replace(/ *\n */gu, '\n').replace(/\n{3,}/gu, '\n\n').trim();
  if (title.length > 200) title = title.slice(0, 200);
  if (!content) throw new TypeError('Webpage response did not contain readable text');
  if (content.length > maximumCharacters) content = content.slice(0, maximumCharacters).trimEnd();
  return { title, text: content };
}

