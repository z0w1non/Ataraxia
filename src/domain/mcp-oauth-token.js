import { validateMcpServer } from './mcp-server.js';
import { utf8ByteLength } from './utf8-byte-length.js';

function invalid(message) { return Object.assign(new TypeError(message), { code: 'MCP_OAUTH_TOKEN_INVALID' }); }

function tokenEndpointUrl(value) {
  if (typeof value !== 'string' || !value || value.length > 1024) throw invalid('MCP OAuth token endpoint is invalid.');
  let url;
  try { url = new URL(value); } catch { throw invalid('MCP OAuth token endpoint must be absolute HTTP(S).'); }
  if (!['https:', 'http:'].includes(url.protocol) || !url.hostname || url.username || url.password || url.hash
      || (url.protocol === 'http:' && !(url.hostname === 'localhost' || url.hostname === '::1' || url.hostname === '[::1]'
        || /^127(?:\.\d{1,3}){3}$/u.test(url.hostname)))) throw invalid('MCP OAuth token endpoint must use HTTPS unless it targets loopback.');
  return url;
}

function validateClientId(value) {
  if (typeof value !== 'string' || !value || value.length > 512 || /[\0-\x20\x7f]/u.test(value)) {
    throw invalid('MCP OAuth client ID is empty, oversized, or contains whitespace/control characters.');
  }
}

function validateScopes(scopes) {
  if (!Array.isArray(scopes) || scopes.length > 32) throw invalid('MCP OAuth scope count exceeds 32 entries.');
  const result = [];
  for (const scope of scopes) {
    if (typeof scope !== 'string' || !scope || scope.length > 128 || !/^[A-Za-z0-9:._/-]+$/u.test(scope)) throw invalid('Requested MCP OAuth scope is malformed.');
    if (!result.includes(scope)) result.push(scope);
  }
  return result;
}

function validateGrantValues(grantType, values) {
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw invalid('MCP OAuth grant values must be an object.');
  const allowed = grantType === 'authorization_code' ? ['code', 'redirect_uri', 'code_verifier'] : ['refresh_token'];
  for (const key of Object.keys(values)) if (!allowed.includes(key)) throw invalid('MCP OAuth token grant contains an unsupported field.');
  for (const key of allowed) {
    const value = values[key];
    if (typeof value !== 'string' || !value || value.length > 4096 || /[\0-\x1f\x7f]/u.test(value)) throw invalid('MCP OAuth token grant contains an empty, oversized, or invalid value.');
  }
  if (grantType === 'authorization_code') {
    if (values.code_verifier.length < 43 || values.code_verifier.length > 128 || !/^[A-Za-z0-9._~-]+$/u.test(values.code_verifier)) {
      throw invalid('MCP OAuth PKCE verifier is malformed.');
    }
    let redirect;
    try { redirect = new URL(values.redirect_uri); } catch { throw invalid('MCP OAuth redirect URI is invalid.'); }
    const loopback = redirect.hostname === 'localhost' || redirect.hostname === '::1' || redirect.hostname === '[::1]'
      || /^127(?:\.\d{1,3}){3}$/u.test(redirect.hostname);
    if (!loopback || !['http:', 'https:'].includes(redirect.protocol) || !redirect.port || Number(redirect.port) < 1024
        || redirect.username || redirect.password || redirect.search || redirect.hash || redirect.pathname === '/') {
      throw invalid('MCP OAuth redirect URI must be the explicit registered loopback callback.');
    }
  } else if (!/^[A-Za-z0-9._~+/-]+=*$/u.test(values.refresh_token)) throw invalid('MCP OAuth refresh token is malformed.');
}

export function createMcpOAuthTokenRequest({ tokenEndpoint, clientId, grantType, grantValues, resourceUri, requestedScopes = [] } = {}) {
  const endpoint = tokenEndpointUrl(tokenEndpoint);
  validateClientId(clientId);
  if (!['authorization_code', 'refresh_token'].includes(grantType)) throw invalid('MCP OAuth grant type is unsupported.');
  validateGrantValues(grantType, grantValues);
  const resource = validateMcpServer({ id: 'oauth-resource', name: 'OAuth resource', enabled: true,
    transport: 'streamable-http', endpoint: resourceUri });
  const scopes = validateScopes(requestedScopes);
  const fields = new URLSearchParams();
  fields.set('grant_type', grantType);
  fields.set('client_id', clientId);
  fields.set('resource', resource.endpoint);
  for (const [key, value] of Object.entries(grantValues)) fields.set(key, value);
  if (scopes.length) fields.set('scope', scopes.join(' '));
  const body = fields.toString();
  if (!body || utf8ByteLength(body) > 65_536) throw invalid('MCP OAuth token request exceeds its 64 KiB limit.');
  return Object.freeze({ url: endpoint.href, headers: Object.freeze({
    'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json',
  }), body, requestedScopes: Object.freeze(scopes) });
}

export function createMcpOAuthRevocationRequest({ revocationEndpoint, clientId, token, tokenTypeHint } = {}) {
  const endpoint = tokenEndpointUrl(revocationEndpoint);
  validateClientId(clientId);
  if (typeof token !== 'string' || !token || token.length > 4096 || !/^[A-Za-z0-9._~+/-]+=*$/u.test(token)
      || !['access_token', 'refresh_token'].includes(tokenTypeHint)) {
    throw invalid('MCP OAuth revocation token or hint is invalid.');
  }
  const fields = new URLSearchParams();
  fields.set('client_id', clientId);
  fields.set('token', token);
  fields.set('token_type_hint', tokenTypeHint);
  const body = fields.toString();
  if (utf8ByteLength(body) > 65_536) throw invalid('MCP OAuth revocation request exceeds 64 KiB.');
  return Object.freeze({ url: endpoint.href, headers: Object.freeze({
    'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json',
  }), body });
}

export function parseMcpOAuthTokenResponse(body, requestedScopeValues = [], now = new Date()) {
  if (typeof body !== 'string' || !body.trim() || utf8ByteLength(body) > 65_536) throw invalid('MCP OAuth token response is empty or exceeds 64 KiB.');
  let response;
  try { response = JSON.parse(body); } catch { throw invalid('MCP OAuth token response is not valid JSON.'); }
  if (!response || typeof response !== 'object' || Array.isArray(response)) throw invalid('MCP OAuth token response must be a JSON object.');
  const accessToken = response.access_token;
  if (typeof accessToken !== 'string' || !accessToken || accessToken.length > 4096 || !/^[A-Za-z0-9._~+/-]+=*$/u.test(accessToken)) {
    throw invalid('MCP OAuth access token is not a bounded Bearer token.');
  }
  if (typeof response.token_type !== 'string' || !/^Bearer$/iu.test(response.token_type)) throw invalid('MCP OAuth token type must be Bearer.');
  if (!Number.isSafeInteger(response.expires_in) || response.expires_in < 1 || response.expires_in > 31_536_000) {
    throw invalid('MCP OAuth token expiry must be between one second and one year.');
  }
  const refreshToken = Object.hasOwn(response, 'refresh_token') ? response.refresh_token : '';
  if (typeof refreshToken !== 'string' || (refreshToken && (refreshToken.length > 4096 || !/^[A-Za-z0-9._~+/-]+=*$/u.test(refreshToken)))) {
    throw invalid('MCP OAuth refresh token is malformed or oversized.');
  }
  const requestedScopes = validateScopes(requestedScopeValues);
  const grantedScopes = [];
  if (response.scope === undefined) grantedScopes.push(...requestedScopes);
  else {
    if (typeof response.scope !== 'string' || response.scope.length > 4096) throw invalid('MCP OAuth granted scope must be bounded text.');
    for (const scope of response.scope.split(' ')) {
      if (!scope) continue;
      if (scope.length > 128 || !/^[A-Za-z0-9:._/-]+$/u.test(scope) || !requestedScopes.includes(scope)) {
        throw invalid('MCP OAuth server granted a malformed or unrequested scope.');
      }
      if (grantedScopes.includes(scope)) throw invalid('MCP OAuth server repeated a granted scope.');
      grantedScopes.push(scope);
    }
  }
  for (const scope of requestedScopes) if (!grantedScopes.includes(scope)) throw invalid('MCP OAuth server did not grant every requested scope.');
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw invalid('MCP OAuth token clock value is invalid.');
  return {
    accessToken,
    refreshToken,
    tokenType: 'Bearer',
    expiresAt: new Date(now.getTime() + response.expires_in * 1000).toISOString(),
    grantedScopes,
  };
}
