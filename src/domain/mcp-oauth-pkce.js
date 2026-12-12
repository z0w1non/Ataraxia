import { validateMcpServer } from './mcp-server.js';

function invalid(message) { return Object.assign(new TypeError(message), { code: 'MCP_OAUTH_PKCE_INVALID' }); }

function base64UrlEncode(bytes) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let encoded = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index];
    const second = bytes[index + 1];
    const third = bytes[index + 2];
    encoded += alphabet[first >> 2];
    encoded += alphabet[((first & 3) << 4) | ((second ?? 0) >> 4)];
    if (second !== undefined) encoded += alphabet[((second & 15) << 2) | ((third ?? 0) >> 6)];
    if (third !== undefined) encoded += alphabet[third & 63];
  }
  return encoded;
}

function absoluteHttpUrl(value, label) {
  if (typeof value !== 'string' || !value || value.length > 1024) throw invalid(`${label} URL is invalid.`);
  let url;
  try { url = new URL(value); } catch { throw invalid(`${label} URL must be absolute HTTP(S).`); }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password || url.hash) {
    throw invalid(`${label} URL must be absolute HTTP(S) without user information or a fragment.`);
  }
  if (url.protocol === 'http:' && !(url.hostname === 'localhost' || url.hostname === '::1'
      || url.hostname === '[::1]' || /^127(?:\.\d{1,3}){3}$/u.test(url.hostname))) {
    throw invalid(`${label} URL must use HTTPS unless it targets loopback.`);
  }
  return url;
}

function validateLoopbackRedirect(value, { callback = false } = {}) {
  const url = absoluteHttpUrl(value, callback ? 'OAuth callback' : 'OAuth redirect');
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw invalid('OAuth redirect must use HTTP(S).');
  const loopback = url.hostname === 'localhost' || url.hostname === '::1' || url.hostname === '[::1]'
    || /^127(?:\.\d{1,3}){3}$/u.test(url.hostname);
  if (!loopback || url.port === '' || Number(url.port) < 1024 || url.username || url.password
      || url.hash || (!callback && url.search) || !url.pathname || url.pathname === '/') {
    throw invalid('MCP OAuth redirect must use an explicit loopback port and a callback path without user information, query, or fragment.');
  }
  return url;
}

export function validateMcpOAuthClientId(clientId) {
  if (typeof clientId !== 'string' || !clientId || clientId.length > 512 || /[\0-\x20\x7f]/u.test(clientId)) {
    throw invalid('MCP OAuth client ID is empty, oversized, or contains whitespace/control characters.');
  }
  return clientId;
}

export function validateMcpOAuthScopes(scopes = []) {
  if (scopes === undefined) return [];
  if (!Array.isArray(scopes) || scopes.length > 32) throw invalid('MCP OAuth scope count exceeds 32 entries.');
  const result = [];
  for (const scope of scopes) {
    if (typeof scope !== 'string' || !scope || scope.length > 128 || !/^[A-Za-z0-9:._/-]+$/u.test(scope)) {
      throw invalid('MCP OAuth scope is malformed.');
    }
    if (!result.includes(scope)) result.push(scope);
  }
  return result;
}

export function createMcpOAuthAuthorizationRequest({ authorizationEndpoint, clientId, redirectUri, resourceUri, scopes = [],
  randomBytes, hashBase64Url } = {}) {
  const authorization = absoluteHttpUrl(authorizationEndpoint, 'OAuth authorization endpoint');
  validateMcpOAuthClientId(clientId);
  const redirect = validateLoopbackRedirect(redirectUri);
  const resourceServer = validateMcpServer({ id: 'oauth-resource', name: 'OAuth resource', enabled: true,
    transport: 'streamable-http', endpoint: resourceUri });
  const normalizedScopes = validateMcpOAuthScopes(scopes);
  if (typeof randomBytes !== 'function') throw new TypeError('MCP OAuth request requires an injected random byte provider.');
  if (typeof hashBase64Url !== 'function') throw new TypeError('MCP OAuth request requires a hashBase64Url port.');
  const reserved = new Set(['response_type', 'client_id', 'redirect_uri', 'state', 'code_challenge', 'code_challenge_method', 'resource', 'scope']);
  for (const name of authorization.searchParams.keys()) if (reserved.has(name)) throw invalid(`OAuth authorization endpoint query already contains '${name}'.`);

  const stateBytes = randomBytes(32);
  let verifierBytes;
  let state;
  let codeVerifier;
  let codeChallenge;
  try {
    verifierBytes = randomBytes(32);
    if (!(stateBytes instanceof Uint8Array) || stateBytes.length !== 32
        || !(verifierBytes instanceof Uint8Array) || verifierBytes.length !== 32) {
      throw invalid('MCP OAuth random byte provider must return exactly 32 bytes per request.');
    }
    state = base64UrlEncode(stateBytes);
    codeVerifier = base64UrlEncode(verifierBytes);
    codeChallenge = hashBase64Url(codeVerifier);
    if (typeof codeChallenge !== 'string' || !/^[A-Za-z0-9_-]{43}$/u.test(codeChallenge)) {
      throw invalid('MCP OAuth hashBase64Url port must return a SHA-256 base64url digest.');
    }
  } finally {
    if (stateBytes instanceof Uint8Array) stateBytes.fill(0);
    if (verifierBytes instanceof Uint8Array) verifierBytes.fill(0);
  }

  const parameters = {
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirect.href,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    resource: resourceServer.endpoint,
  };
  for (const [name, value] of Object.entries(parameters)) authorization.searchParams.append(name, value);
  if (normalizedScopes.length) authorization.searchParams.append('scope', normalizedScopes.join(' '));
  return {
    authorizationUrl: authorization.href,
    state,
    codeVerifier,
    codeChallenge,
    redirectUri: redirect.href,
    resourceUri: resourceServer.endpoint,
    scopes: Object.freeze(normalizedScopes),
  };
}

function decodeQueryComponent(value) {
  try { return decodeURIComponent(value.replace(/\+/gu, ' ')); }
  catch { throw invalid('MCP OAuth callback contains malformed URL encoding.'); }
}

function stateMatches(expected, actual, secureEqual) {
  if (typeof secureEqual !== 'function') throw new TypeError('MCP OAuth callback requires a secureEqual port.');
  return secureEqual(new TextEncoder().encode(expected), new TextEncoder().encode(actual)) === true;
}

export function parseMcpOAuthCallback({ callbackUrl, redirectUri, expectedState, expectedIssuer = '', issuerRequired = false,
  secureEqual } = {}) {
  const callback = validateLoopbackRedirect(callbackUrl, { callback: true });
  const redirect = validateLoopbackRedirect(redirectUri);
  if (callback.protocol !== redirect.protocol || callback.hostname.toLowerCase() !== redirect.hostname.toLowerCase()
      || callback.port !== redirect.port || callback.pathname !== redirect.pathname) {
    throw invalid('MCP OAuth response does not match the registered loopback callback URI.');
  }
  if (callback.search.length > 8192) throw invalid('MCP OAuth callback query exceeds 8192 characters.');
  if (typeof expectedState !== 'string' || expectedState.length < 32 || expectedState.length > 128
      || !/^[A-Za-z0-9_-]+$/u.test(expectedState)) throw invalid('Expected MCP OAuth state is invalid.');
  if (issuerRequired && (typeof expectedIssuer !== 'string' || !expectedIssuer)) {
    throw invalid('MCP OAuth issuer is required but was not recorded from validated metadata.');
  }
  const segments = callback.search.slice(1).split('&');
  if (segments.length > 32) throw invalid('MCP OAuth callback contains too many parameters.');
  const parameters = new Map();
  for (const segment of segments) {
    if (!segment) continue;
    const separator = segment.indexOf('=');
    const name = decodeQueryComponent(separator < 0 ? segment : segment.slice(0, separator));
    const value = decodeQueryComponent(separator < 0 ? '' : segment.slice(separator + 1));
    if (!/^[A-Za-z0-9_.-]{1,128}$/u.test(name) || value.length > 4096 || /[\x00-\x1f\x7f]/u.test(value)) {
      throw invalid('MCP OAuth callback contains an invalid parameter.');
    }
    if (parameters.has(name)) throw invalid(`MCP OAuth callback repeats the '${name}' parameter.`);
    parameters.set(name, value);
  }
  const actualState = parameters.get('state');
  if (!actualState || !stateMatches(expectedState, actualState, secureEqual)) throw invalid('MCP OAuth callback state did not match the active authorization transaction.');
  const issuer = parameters.get('iss') ?? '';
  if (issuerRequired && !issuer) throw invalid('MCP OAuth callback omitted the required authorization server issuer.');
  if (issuer && issuer !== expectedIssuer) throw invalid('MCP OAuth callback authorization server issuer did not match validated metadata.');
  const error = parameters.get('error') ?? '';
  const code = parameters.get('code') ?? '';
  if (error) {
    if (!/^[A-Za-z0-9._-]{1,128}$/u.test(error) || code) throw invalid('MCP OAuth callback error result is malformed.');
    return { code: '', issuer, error };
  }
  if (!code || code.length > 4096) throw invalid('MCP OAuth callback did not contain one bounded authorization code or a valid error result.');
  return { code, issuer, error: '' };
}
