import { getIpAddressFamily } from './ip-address.js';
import { assertJsonSchema } from './json-schema-validation.js';

const METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'options']);
const SAFE_HEADER = /^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,128}$/u;
const RESTRICTED_HEADERS = /^(host|content-length|cookie|set-cookie|connection|transfer-encoding|proxy-authorization)$/iu;
const encoder = new TextEncoder();

function record(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function byteLength(value) { return encoder.encode(value).byteLength; }

export function validateOpenApiHttpUrl(value, label = 'OpenAPI URL', { allowQuery = false } = {}) {
  if (typeof value !== 'string' || !value.trim() || value.length > 2048) throw new TypeError(`${label} is empty or oversized`);
  let url;
  try { url = new URL(value.trim()); } catch { throw new TypeError(`${label} must be an absolute HTTP(S) URL`); }
  const authority = value.trim().match(/^[A-Za-z][A-Za-z0-9+.-]*:\/\/([^/?#]*)/u)?.[1] ?? '';
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password
      || authority.includes('@') || (!allowQuery && value.includes('?')) || value.includes('#')) throw new TypeError(`${label} must be an HTTP(S) URL without credentials, query, or fragment`);
  if (url.protocol === 'http:') {
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/gu, '');
    const ipVersion = getIpAddressFamily(host);
    const loopback = host === 'localhost' || host.endsWith('.localhost') || (ipVersion === 4 && host.startsWith('127.'))
      || (ipVersion === 6 && (host === '::1' || host.startsWith('::ffff:127.')));
    if (!loopback) throw new TypeError(`${label} must use HTTPS unless it targets loopback`);
  }
  return url;
}

export function validateOpenApiServer(server) {
  if (!record(server) || typeof server.id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/u.test(server.id)
      || typeof server.name !== 'string' || !server.name.trim() || server.name.length > 120
      || typeof server.spec_url !== 'string' || typeof server.enabled !== 'boolean') throw new TypeError('OpenAPI server configuration has invalid fields');
  for (const key of Object.keys(server)) if (!['id', 'name', 'spec_url', 'enabled'].includes(key)) throw new TypeError(`Unknown OpenAPI server field: ${key}`);
  const spec = validateOpenApiHttpUrl(server.spec_url, 'OpenAPI specification URL');
  return { id: server.id, name: server.name.trim(), spec_url: spec.href, enabled: server.enabled };
}

export function validateOpenApiServerCatalog(servers) {
  if (!Array.isArray(servers) || servers.length > 32) throw new TypeError('OpenAPI server catalog must contain at most 32 entries');
  const seen = new Set();
  return servers.map((entry) => {
    const server = validateOpenApiServer(entry);
    if (seen.has(server.id)) throw new TypeError('OpenAPI server identifiers must be unique');
    seen.add(server.id);
    return server;
  });
}

function sameOrigin(left, right) { return left.protocol === right.protocol && left.hostname.toLowerCase() === right.hostname.toLowerCase() && left.port === right.port; }

function resolveServerUrl(value, specUrl, label) {
  const resolved = new URL(value, new URL('/', specUrl));
  validateOpenApiHttpUrl(resolved.href, label);
  if (!sameOrigin(resolved, specUrl)) throw new TypeError(`${label} must stay on the registered OpenAPI server origin`);
  return resolved;
}

function expandSchema(schema, components, refs = new Set(), depth = 0) {
  if (!record(schema) || depth > 12) throw new TypeError('OpenAPI schema is invalid or too deeply nested');
  if (Object.hasOwn(schema, '$ref')) {
    const reference = schema.$ref;
    if (typeof reference !== 'string' || !/^#\/components\/schemas\/[A-Za-z0-9_.~/-]{1,256}$/u.test(reference) || refs.has(reference)) {
      throw new TypeError('OpenAPI schema reference is unsupported or recursive');
    }
    const pointer = reference.slice('#/components/schemas/'.length).replace(/~1/gu, '/').replace(/~0/gu, '~');
    const target = components?.schemas?.[pointer];
    if (!record(target)) throw new TypeError('OpenAPI schema reference does not resolve inside components.schemas');
    const next = new Set(refs); next.add(reference);
    return expandSchema(target, components, next, depth + 1);
  }
  const copy = {};
  for (const [key, value] of Object.entries(schema)) {
    if (['allOf', 'oneOf', 'anyOf'].includes(key)) {
      if (!Array.isArray(value) || value.length === 0 || value.length > 16) throw new TypeError(`OpenAPI schema ${key} must contain between 1 and 16 entries`);
      copy[key] = value.map((child) => expandSchema(child, components, refs, depth + 1));
    } else if (key === 'not') {
      copy.not = expandSchema(value, components, refs, depth + 1);
    } else if (key === 'properties') {
      if (!record(value)) throw new TypeError('OpenAPI schema properties must be an object');
      copy.properties = Object.fromEntries(Object.entries(value).map(([name, child]) => [name, expandSchema(child, components, refs, depth + 1)]));
    } else if ((key === 'items' || key === 'additionalProperties') && record(value)) copy[key] = expandSchema(value, components, refs, depth + 1);
    else copy[key] = value;
  }
  if (copy.type !== undefined && typeof copy.type !== 'string') throw new TypeError('OpenAPI input schema type must be a string');
  return copy;
}

function normalizeSecurity(requirements, components) {
  if (requirements === undefined) return [];
  if (!Array.isArray(requirements) || requirements.length > 8) throw new TypeError('OpenAPI security requirements exceed eight alternatives');
  return requirements.map((alternative) => {
    if (!record(alternative)) throw new TypeError('OpenAPI security requirement must be an object');
    const entries = Object.entries(alternative);
    if (!entries.length) return { anonymous: true };
    if (entries.length !== 1) throw new TypeError('Each OpenAPI security alternative must name exactly one scheme');
    const [schemeName, scopes] = entries[0];
    if (!/^[A-Za-z0-9_.-]{1,128}$/u.test(schemeName) || !Array.isArray(scopes) || scopes.length) throw new TypeError('OpenAPI OAuth scopes and malformed security requirements are unsupported');
    const definition = components?.securitySchemes?.[schemeName];
    if (!record(definition)) throw new TypeError(`OpenAPI security scheme ${schemeName} is not defined`);
    if (definition.type === 'http' && String(definition.scheme).toLowerCase() === 'bearer') {
      return { scheme_name: schemeName, type: 'http', scheme: 'bearer', name: 'Authorization', in: 'header' };
    }
    if (definition.type === 'apiKey') {
      const name = definition.name;
      if (definition.in !== 'header' || typeof name !== 'string' || !SAFE_HEADER.test(name) || RESTRICTED_HEADERS.test(name)) {
        throw new TypeError(`OpenAPI API key scheme ${schemeName} must use a safe HTTP header`);
      }
      return { scheme_name: schemeName, type: 'apiKey', scheme: '', name, in: 'header' };
    }
    throw new TypeError(`OpenAPI security scheme type ${String(definition.type)} is not supported`);
  });
}

function schemaJsonByteLength(schema) { return byteLength(JSON.stringify(schema)); }

export function parseOpenApiSpecification(serverInput, json, maximumOperations = 64) {
  const server = validateOpenApiServer(serverInput);
  if (!server.enabled) throw new TypeError('OpenAPI server is disabled');
  if (!Number.isInteger(maximumOperations) || maximumOperations < 1 || maximumOperations > 128) throw new TypeError('OpenAPI operation limit is invalid');
  if (typeof json !== 'string' || !json.trim() || byteLength(json) > 1_048_576) throw new TypeError('OpenAPI JSON is empty or exceeds the 1 MiB limit');
  let spec;
  try { spec = JSON.parse(json); } catch { throw new TypeError('OpenAPI specification is not valid JSON'); }
  if (!record(spec) || !/^3\.[01](\.\d+)?$/u.test(String(spec.openapi)) || !record(spec.paths)) throw new TypeError('Only OpenAPI 3.0 and 3.1 JSON specifications with paths are supported');
  const components = record(spec.components) ? spec.components : {};
  const rootSecurity = normalizeSecurity(spec.security, components);
  const specUrl = validateOpenApiHttpUrl(server.spec_url, 'OpenAPI specification URL');
  const rootServer = Array.isArray(spec.servers) && spec.servers.length ? resolveServerUrl(spec.servers[0]?.url, specUrl, 'OpenAPI server URL') : new URL('/', specUrl);
  const operations = [];
  const ids = new Set();
  for (const [path, pathItem] of Object.entries(spec.paths)) {
    if (!record(pathItem) || path.length > 1024 || !path.startsWith('/') || /[?#]/u.test(path)) throw new TypeError('OpenAPI path is invalid or oversized');
    const allParameters = [...(Array.isArray(pathItem.parameters) ? pathItem.parameters : [])];
    for (const [methodName, operation] of Object.entries(pathItem)) {
      const method = methodName.toLowerCase();
      if (!METHODS.has(method)) continue;
      if (!record(operation)) throw new TypeError('OpenAPI operation must be an object');
      const operationId = operation.operationId;
      if (typeof operationId !== 'string' || !/^[A-Za-z0-9_.-]{1,128}$/u.test(operationId) || ids.has(operationId)) throw new TypeError('Every OpenAPI operation requires a unique safe operationId');
      ids.add(operationId);
      const security = Object.hasOwn(operation, 'security') ? normalizeSecurity(operation.security, components) : rootSecurity;
      const parameters = new Map();
      for (const parameter of [...allParameters, ...(Array.isArray(operation.parameters) ? operation.parameters : [])]) {
        if (!record(parameter) || typeof parameter.name !== 'string' || !/^[A-Za-z0-9_.-]{1,128}$/u.test(parameter.name)
            || !['path', 'query', 'header'].includes(parameter.in) || !record(parameter.schema)) throw new TypeError('OpenAPI parameter is incomplete or unsupported');
        parameters.set(`${parameter.in}\n${parameter.name}`, parameter);
      }
      const properties = {};
      const required = [];
      const normalizedParameters = [];
      for (const parameter of parameters.values()) {
        const schema = expandSchema(parameter.schema, components);
        if (!['string', 'number', 'integer', 'boolean', 'array'].includes(schema.type)) throw new TypeError('OpenAPI parameters support scalar values or arrays only');
        const style = parameter.style ?? (parameter.in === 'query' ? 'form' : 'simple');
        const explode = parameter.explode ?? (style === 'form');
        if (typeof explode !== 'boolean' || (parameter.in === 'query' && style !== 'form') || (parameter.in !== 'query' && style !== 'simple')
            || (parameter.in !== 'query' && schema.type === 'array') || parameter.allowReserved === true) throw new TypeError('OpenAPI parameter serialization style is unsupported');
        properties[parameter.name] = schema;
        if (parameter.required === true) required.push(parameter.name);
        if (parameter.in === 'path' && parameter.required !== true) throw new TypeError('OpenAPI path parameters must be required');
        normalizedParameters.push({ name: parameter.name, in: parameter.in, style, explode });
      }
      for (const [, placeholder] of path.matchAll(/\{([^{}]+)\}/gu)) {
        if (!normalizedParameters.some((parameter) => parameter.in === 'path' && parameter.name === placeholder)) throw new TypeError('Every OpenAPI path placeholder must declare a matching path parameter');
      }
      let bodySchema = null;
      let bodyRequired = false;
      if (operation.requestBody !== undefined) {
        if (['get', 'head', 'delete', 'options'].includes(method) || !record(operation.requestBody.content?.['application/json']?.schema)) throw new TypeError('OpenAPI request bodies must use application/json on a supported method');
        bodySchema = expandSchema(operation.requestBody.content['application/json'].schema, components);
        properties.body = bodySchema;
        bodyRequired = operation.requestBody.required === true;
        if (bodyRequired) required.push('body');
      }
      let operationServer = rootServer;
      if (Array.isArray(pathItem.servers) && pathItem.servers.length) operationServer = resolveServerUrl(pathItem.servers[0]?.url, specUrl, 'OpenAPI path server URL');
      if (Array.isArray(operation.servers) && operation.servers.length) operationServer = resolveServerUrl(operation.servers[0]?.url, specUrl, 'OpenAPI operation server URL');
      const title = typeof operation.summary === 'string' && operation.summary.trim() ? operation.summary : operationId;
      const description = typeof operation.description === 'string' ? operation.description : '';
      if (title.length > 120 || description.length > 4000) throw new TypeError('OpenAPI operation display metadata exceeds its limit');
      const inputSchema = { type: 'object', properties, required, additionalProperties: false };
      if (schemaJsonByteLength(inputSchema) > 65_536) throw new TypeError('OpenAPI operation input schema exceeds 64 KiB');
      operations.push({ name: operationId, operationId, method: method.toUpperCase(), path, title, description,
        parameters: normalizedParameters, server_uri: operationServer.href, inputSchema, has_body: bodySchema !== null, security });
      if (operations.length > maximumOperations) throw new TypeError(`OpenAPI specification exceeds ${maximumOperations} operations`);
    }
  }
  return operations;
}

function scalar(value, label) {
  if (value === null || typeof value === 'object') throw new TypeError(`${label} must be a scalar`);
  return String(value);
}

export function buildOpenApiRequest(serverInput, operation, args, credentialLookup = null) {
  const server = validateOpenApiServer(serverInput);
  if (!server.enabled || !record(operation) || !operation.inputSchema || !operation.server_uri) throw new TypeError('OpenAPI operation descriptor is incomplete or disabled');
  if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].includes(operation.method)) throw new TypeError('OpenAPI request method is unsupported');
  assertJsonSchema(args, operation.inputSchema);
  const specUrl = validateOpenApiHttpUrl(server.spec_url, 'OpenAPI specification URL');
  const base = validateOpenApiHttpUrl(operation.server_uri, 'OpenAPI operation server URL');
  if (!sameOrigin(base, specUrl)) throw new TypeError('OpenAPI operation server escaped the registered server origin');
  let path = operation.path;
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || /[?#]/u.test(path) || path.length > 1024) throw new TypeError('OpenAPI operation path is invalid');
  const parameters = operation.parameters;
  if (!Array.isArray(parameters)) throw new TypeError('OpenAPI operation parameters are invalid');
  for (const parameter of parameters.filter((item) => item.in === 'path')) {
    const encoded = encodeURIComponent(scalar(args[parameter.name], 'Path parameter'));
    path = path.replaceAll(`{${parameter.name}}`, encoded);
  }
  if (/[{}]/u.test(path)) throw new TypeError('OpenAPI path parameters did not resolve all placeholders');
  const basePath = base.pathname.replace(/\/$/u, '');
  const normalizedPath = `${basePath}/${path.replace(/^\//u, '')}`.replace(/\/+/gu, '/');
  const target = new URL(base.href);
  target.pathname = normalizedPath;
  const headers = { Accept: 'application/json, text/plain' };
  const queryPairs = [];
  for (const parameter of parameters) {
    if (!Object.hasOwn(args, parameter.name)) continue;
    const value = args[parameter.name];
    if (parameter.in === 'query') {
      if (Array.isArray(value)) {
        if (parameter.explode) for (const item of value) queryPairs.push(`${encodeURIComponent(parameter.name)}=${encodeURIComponent(scalar(item, 'Query parameter'))}`);
        else queryPairs.push(`${encodeURIComponent(parameter.name)}=${value.map((item) => encodeURIComponent(scalar(item, 'Query parameter'))).join(',')}`);
      } else queryPairs.push(`${encodeURIComponent(parameter.name)}=${encodeURIComponent(scalar(value, 'Query parameter'))}`);
    } else if (parameter.in === 'header') {
      const text = scalar(value, 'Header parameter');
      if (Array.isArray(value) || RESTRICTED_HEADERS.test(parameter.name) || !SAFE_HEADER.test(parameter.name) || /[\r\n\x00]/u.test(text)) throw new TypeError('OpenAPI operation requested a restricted or malformed header parameter');
      headers[parameter.name] = text;
    }
  }
  target.search = queryPairs.length ? `?${queryPairs.join('&')}` : '';
  let authScheme = null;
  let authSecret = null;
  let anonymousAllowed = false;
  const security = operation.security ?? [];
  for (const candidate of security) {
    if (candidate?.anonymous === true) { anonymousAllowed = true; break; }
    if (typeof credentialLookup !== 'function') continue;
    if (typeof candidate?.scheme_name !== 'string') throw new TypeError('OpenAPI operation security descriptor is incomplete');
    const secret = credentialLookup(server, candidate.scheme_name);
    if (typeof secret === 'string' && secret) { authScheme = candidate; authSecret = secret; break; }
  }
  if (security.length && !authScheme && !anonymousAllowed) throw new TypeError('OpenAPI operation requires a stored credential');
  if (authScheme) {
    if (authScheme.type === 'http') {
      if (!/^[A-Za-z0-9._~+/-]+=*$/u.test(authSecret)) throw new TypeError('Stored OpenAPI bearer credential contains invalid characters');
      headers.Authorization = `Bearer ${authSecret}`;
    } else headers[authScheme.name] = authSecret;
  }
  const body = operation.has_body ? JSON.stringify(args.body) : '';
  if (byteLength(body) > 524_288) throw new TypeError('OpenAPI JSON request body exceeds 512 KiB');
  if (operation.has_body) headers['Content-Type'] = 'application/json; charset=utf-8';
  validateOpenApiHttpUrl(target.href, 'OpenAPI operation URL', { allowQuery: true });
  return { method: operation.method, uri: target.href, headers, body, authenticated: Boolean(authScheme),
    credential_headers: authScheme ? [authScheme.name] : [] };
}
