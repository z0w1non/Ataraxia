import {
  getMcpAuthorizationServerIssuers,
  getMcpAuthorizationServerMetadataUrls,
  getMcpProtectedResourceMetadataUrls,
  validateMcpAuthorizationServerMetadata,
  validateMcpProtectedResourceMetadata,
} from '../domain/mcp-oauth-metadata.js';
import { utf8ByteLength } from '../domain/utf8-byte-length.js';

function invalid(message) { return Object.assign(new TypeError(message), { code: 'MCP_OAUTH_METADATA_APPLICATION_INVALID' }); }

function validateSignal(signal) {
  if (signal === undefined) return;
  if (!signal || typeof signal.aborted !== 'boolean' || typeof signal.addEventListener !== 'function') throw invalid('OAuth metadata cancellation signal is invalid.');
  signal.throwIfAborted?.();
}

function parseObject(body, label) {
  if (typeof body !== 'string' || utf8ByteLength(body) > 65_536) throw invalid(`${label} exceeded its 64 KiB limit.`);
  let value;
  try { value = JSON.parse(body); } catch { throw invalid(`${label} was not valid JSON.`); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid(`${label} must be a JSON object.`);
  return value;
}

export function createMcpOAuthMetadataApplication({ getMetadata } = {}) {
  if (typeof getMetadata !== 'function') throw new TypeError('MCP OAuth metadata application requires a metadata GET port.');

  async function firstMetadata(urls, { signal, label } = {}) {
    for (const url of urls) {
      validateSignal(signal);
      const response = await getMetadata(url, { signal });
      if (!response || !Number.isSafeInteger(response.status) || typeof response.contentType !== 'string'
          || typeof response.body !== 'string') throw invalid('MCP OAuth metadata GET port returned an invalid response envelope.');
      if (utf8ByteLength(response.body) > 65_536) throw invalid(`${label} exceeded its 64 KiB limit.`);
      if (response.status === 404) continue;
      if (response.status !== 200) throw invalid(`${label} endpoint returned HTTP ${response.status}.`);
      if (response.contentType.split(';', 1)[0].trim().toLowerCase() !== 'application/json') throw invalid(`${label} returned a non-JSON response.`);
      return parseObject(response.body, label);
    }
    throw invalid(`${label} was not found at any supported discovery URL.`);
  }

  async function discoverProtectedResource(server, { wwwAuthenticate = '', signal } = {}) {
    const urls = getMcpProtectedResourceMetadataUrls(server, wwwAuthenticate);
    const raw = await firstMetadata(urls, { signal, label: 'MCP protected-resource metadata' });
    return validateMcpProtectedResourceMetadata(raw);
  }

  async function discoverAuthorizationServer(issuer, { signal } = {}) {
    const urls = getMcpAuthorizationServerMetadataUrls(issuer);
    const raw = await firstMetadata(urls, { signal, label: 'MCP authorization-server metadata' });
    return validateMcpAuthorizationServerMetadata(raw, issuer);
  }

  return Object.freeze({
    discoverProtectedResource,
    discoverAuthorizationServer,
    async discover(server, options = {}) {
      const protectedResourceMetadata = await discoverProtectedResource(server, options);
      const authorizationServers = getMcpAuthorizationServerIssuers(protectedResourceMetadata);
      if (authorizationServers.length !== 1) throw invalid('MCP OAuth connection requires exactly one advertised authorization server.');
      const issuer = authorizationServers[0];
      const authorizationServerMetadata = await discoverAuthorizationServer(issuer, options);
      return { issuer, authorizationServers, protectedResourceMetadata, authorizationServerMetadata };
    },
  });
}
