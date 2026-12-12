import { validateMcpServer } from './mcp-server.js';
import { getIpAddressFamily } from './ip-address.js';

function invalid(message) { return Object.assign(new TypeError(message), { code: 'MCP_OAUTH_METADATA_INVALID' }); }

function isLoopback(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/gu, '');
  if (host === 'localhost') return true;
  const family = getIpAddressFamily(host);
  if (family === 4) return Number(host.split('.')[0]) === 127;
  return family === 6 && host === '::1';
}

function metadataUrl(value, label) {
  if (typeof value !== 'string' || !value.trim() || value.length > 1024) throw invalid(`${label} URL is empty or exceeds 1024 characters.`);
  let url;
  try { url = new URL(value); } catch { throw invalid(`${label} URL must be an absolute HTTP(S) URL.`); }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password || url.hash) {
    throw invalid(`${label} URL must be an absolute HTTP(S) URL without user information or a fragment.`);
  }
  if (url.protocol === 'http:' && !isLoopback(url.hostname)) throw invalid(`${label} URL must use HTTPS unless it targets loopback.`);
  return url;
}

function uniqueUrls(values) { return [...new Set(values)]; }

export function getMcpProtectedResourceMetadataUrls(serverValue, wwwAuthenticate = '') {
  const server = validateMcpServer(serverValue);
  if (!server.enabled || server.transport !== 'streamable-http') throw invalid('OAuth discovery requires an enabled MCP HTTP server.');
  if (typeof wwwAuthenticate !== 'string' || wwwAuthenticate.length > 8192) throw invalid('MCP authorization challenge exceeds its 8192-character limit.');
  const endpoint = new URL(server.endpoint);
  const result = [];
  const values = [...wwwAuthenticate.matchAll(/(?:^[A-Za-z][A-Za-z0-9_-]*\s+|,)\s*resource_metadata\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^,\s]+))/giu)];
  if (values.length > 1) throw invalid('MCP authorization challenge contains ambiguous resource metadata URLs.');
  if (values.length === 1) {
    const candidate = values[0][1] === undefined ? values[0][2] : values[0][1].replace(/\\(.)/gu, '$1');
    result.push(metadataUrl(candidate, 'Protected resource metadata').href);
  }
  const basePath = endpoint.pathname.replace(/\/+$/u, '');
  const origin = endpoint.origin;
  result.push(new URL(`/.well-known/oauth-protected-resource${basePath}`, origin).href);
  result.push(new URL('/.well-known/oauth-protected-resource', origin).href);
  return uniqueUrls(result);
}

export function validateMcpProtectedResourceMetadata(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid('MCP protected resource metadata must be an object.');
  const issuers = getMcpAuthorizationServerIssuers(value);
  return { ...structuredClone(value), authorization_servers: issuers };
}

export function getMcpAuthorizationServerIssuers(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
      || !Array.isArray(value.authorization_servers)) throw invalid('MCP protected resource metadata must contain an authorization_servers array.');
  if (value.authorization_servers.length < 1 || value.authorization_servers.length > 4) throw invalid('MCP authorization server count must be between 1 and 4.');
  const seen = new Set();
  return value.authorization_servers.map((entry) => {
    if (typeof entry !== 'string') throw invalid('MCP authorization server issuer must be text.');
    const url = metadataUrl(entry, 'Authorization server issuer');
    if (url.search) throw invalid('MCP authorization server issuer must not contain a query.');
    if (seen.has(url.href)) throw invalid('MCP authorization server metadata contains a duplicate issuer.');
    seen.add(url.href);
    return url.href;
  });
}

export function getMcpAuthorizationServerMetadataUrls(issuerValue) {
  const issuer = metadataUrl(issuerValue, 'Authorization server issuer');
  if (issuer.search) throw invalid('Authorization server issuer must not contain a query.');
  const path = issuer.pathname.replace(/\/+$/u, '');
  return uniqueUrls([
    new URL(`/.well-known/oauth-authorization-server${path}`, issuer.origin).href,
    new URL(`${path}/.well-known/openid-configuration` || '/.well-known/openid-configuration', issuer.origin).href,
  ]);
}

export function validateMcpAuthorizationServerMetadata(value, issuerValue) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid('MCP authorization-server metadata must be a JSON object.');
  const issuer = metadataUrl(issuerValue, 'Authorization server issuer');
  if (value.issuer !== issuer.href) throw invalid('MCP authorization-server metadata issuer did not exactly match the discovered issuer.');
  for (const key of ['authorization_endpoint', 'token_endpoint']) metadataUrl(value[key], `OAuth ${key}`);
  if (value.revocation_endpoint !== undefined) metadataUrl(value.revocation_endpoint, 'OAuth revocation_endpoint');
  for (const key of ['response_types_supported', 'code_challenge_methods_supported']) {
    if (!Array.isArray(value[key]) || value[key].length > 64 || value[key].some((item) => typeof item !== 'string')) {
      throw invalid(`MCP OAuth metadata '${key}' must be a bounded string array.`);
    }
  }
  if (!value.response_types_supported.includes('code')) throw invalid('MCP OAuth authorization server does not support the authorization code response type.');
  if (!value.code_challenge_methods_supported.includes('S256')) throw invalid('MCP OAuth authorization server does not support PKCE S256.');
  return structuredClone(value);
}
