import { getIpAddressFamily } from './ip-address.js';
import { utf8ByteLength } from './utf8-byte-length.js';

const serverFields = new Set(['id', 'name', 'endpoint', 'enabled', 'oauth_client_id', 'transport',
  'command_id', 'arguments', 'environment_variable_names']);
const safeIdentifier = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u;
const environmentIdentifier = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/u;
const reservedEnvironmentNames = new Set(['PATH', 'PATHEXT', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'USERPROFILE',
  'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA']);

function invalid(message) { return Object.assign(new TypeError(message), { code: 'MCP_SERVER_INVALID' }); }

function loopbackHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/gu, '');
  if (host === 'localhost') return true;
  const family = getIpAddressFamily(host);
  if (family === 4) return Number(host.split('.')[0]) === 127;
  if (family === 6) return host === '::1';
  return false;
}

function validateEndpoint(endpoint) {
  if (typeof endpoint !== 'string' || !endpoint.trim() || endpoint.length > 512) throw invalid('MCP endpoint is required and must not exceed 512 characters.');
  let url;
  try { url = new URL(endpoint.trim()); } catch { throw invalid('MCP endpoint must be an absolute HTTP(S) URL.'); }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password
      || url.search || url.hash || url.href.includes('?') || url.href.includes('#')) {
    throw invalid('MCP endpoint contains an unsupported scheme or URL component.');
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/gu, '');
  if (url.protocol === 'http:' && (!loopbackHost(host) || (getIpAddressFamily(host) === 6 && host.startsWith('::ffff:')))) {
    throw invalid('Non-loopback MCP endpoints must use HTTPS.');
  }
  return endpoint.trim();
}

function arrayValue(value, label) {
  if (!Array.isArray(value)) throw invalid(`${label} must be an array.`);
  return value;
}

export function validateMcpServer(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid('MCP server configuration is required.');
  for (const key of Object.keys(value)) if (!serverFields.has(key)) throw invalid(`MCP server configuration contains unsupported field '${key}'.`);
  for (const key of ['id', 'name', 'enabled']) if (!Object.hasOwn(value, key)) throw invalid(`MCP server configuration is missing '${key}'.`);
  if (typeof value.id !== 'string' || !safeIdentifier.test(value.id)) throw invalid('MCP server id must be a short stable ASCII identifier.');
  if (typeof value.name !== 'string' || !value.name.trim() || value.name.trim().length > 80) throw invalid('MCP server name must contain 1 to 80 characters.');
  if (typeof value.enabled !== 'boolean') throw invalid('MCP server enabled must be a boolean.');
  const transport = value.transport === undefined ? 'streamable-http' : value.transport;
  if (!['streamable-http', 'stdio'].includes(transport)) throw invalid('MCP transport must be streamable-http or stdio.');
  if (value.endpoint !== undefined && typeof value.endpoint !== 'string') throw invalid('MCP endpoint must be text.');
  let endpoint = typeof value.endpoint === 'string' ? value.endpoint.trim() : '';
  let commandId = '';
  let args = [];
  let environmentNames;
  if (transport === 'stdio') {
    if (endpoint) throw invalid('stdio MCP servers cannot contain an HTTP endpoint.');
    if (typeof value.command_id !== 'string' || !safeIdentifier.test(value.command_id)) throw invalid('stdio MCP server requires a valid Harness command_id.');
    commandId = value.command_id;
    args = arrayValue(value.arguments, 'stdio MCP arguments').slice();
    if (args.length > 64 || args.some((argument) => typeof argument !== 'string' || argument.length > 4096 || /[\0\r\n]/u.test(argument))) {
      throw invalid('stdio MCP arguments exceed their count or content limits.');
    }
    if (value.oauth_client_id !== undefined && value.oauth_client_id !== '') throw invalid('stdio MCP servers cannot configure OAuth client identity.');
    if (value.environment_variable_names !== undefined) {
      const names = arrayValue(value.environment_variable_names, 'MCP stdio environment_variable_names');
      if (names.length > 16) throw invalid('MCP stdio environment_variable_names must contain at most 16 names.');
      const seen = new Set();
      environmentNames = names.map((name) => {
        if (typeof name !== 'string' || !environmentIdentifier.test(name)
            || reservedEnvironmentNames.has(name.toUpperCase()) || seen.has(name.toUpperCase())) {
          throw invalid('MCP stdio environment variable names must be unique safe identifiers outside the process-start allowlist.');
        }
        seen.add(name.toUpperCase());
        return name;
      });
    } else environmentNames = [];
  } else {
    if (value.environment_variable_names !== undefined && arrayValue(value.environment_variable_names, 'MCP environment fields').length > 0) {
      throw invalid('Streamable HTTP MCP server cannot contain process environment fields.');
    }
    if (!Object.hasOwn(value, 'endpoint')) throw invalid('Streamable HTTP MCP server requires an endpoint.');
    if ((value.command_id !== undefined && value.command_id !== '')
        || (value.arguments !== undefined && arrayValue(value.arguments, 'MCP process launch fields').length > 0)) {
      throw invalid('Streamable HTTP MCP server cannot contain process launch fields.');
    }
    if (value.enabled || endpoint) endpoint = validateEndpoint(endpoint);
  }
  let oauthClientId = '';
  if (value.oauth_client_id !== undefined) {
    if (typeof value.oauth_client_id !== 'string') throw invalid('MCP OAuth client ID must be text.');
    oauthClientId = value.oauth_client_id;
    if (oauthClientId.length > 512 || /[\0-\x20\x7f]/u.test(oauthClientId)) throw invalid('MCP OAuth client ID is invalid.');
  }
  return {
    id: value.id,
    name: value.name.trim(),
    endpoint,
    enabled: value.enabled,
    transport,
    command_id: commandId,
    arguments: args,
    oauth_client_id: oauthClientId,
    ...(transport === 'stdio' ? { environment_variable_names: environmentNames } : {}),
  };
}

export function validateMcpServerCatalog(value) {
  const servers = arrayValue(value, 'MCP servers');
  if (servers.length > 32) throw invalid('MCP server count exceeds 32 entries.');
  const ids = new Set();
  return servers.map((entry) => {
    const server = validateMcpServer(entry);
    const folded = server.id.toLowerCase();
    if (ids.has(folded)) throw invalid(`Duplicate MCP server id: ${server.id}`);
    ids.add(folded);
    return server;
  });
}

export function resolveMcpStdioEnvironment(serverValue, readEnvironment) {
  const server = validateMcpServer(serverValue);
  if (server.transport !== 'stdio') throw invalid('MCP stdio environment can only be resolved for a stdio server.');
  if (typeof readEnvironment !== 'function') throw invalid('MCP stdio environment reader is required.');
  const result = Object.create(null);
  let totalBytes = 0;
  for (const name of server.environment_variable_names) {
    const value = readEnvironment(name);
    if (typeof value !== 'string' || !value || value.includes('\0')) throw invalid(`Configured MCP stdio environment variable '${name}' is missing or invalid.`);
    const bytes = utf8ByteLength(value);
    if (bytes > 4096) throw invalid(`Configured MCP stdio environment variable '${name}' exceeds 4 KiB.`);
    totalBytes += bytes;
    if (totalBytes > 16_384) throw invalid('Configured MCP stdio environment exceeds 16 KiB.');
    result[name] = value;
  }
  return result;
}
