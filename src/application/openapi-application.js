import { buildOpenApiRequest, parseOpenApiSpecification, validateOpenApiServerCatalog } from '../domain/openapi.js';
import { utf8ByteLength } from '../domain/utf8-byte-length.js';

const maxSpecificationBytes = 1_048_576;
const maxResponseBytes = 1_048_576;
const maxRequestBodyBytes = 524_288;

function fail(message, code = 'OPENAPI_OPERATION_INVALID') {
  throw Object.assign(new TypeError(message), { code });
}

export function createOpenApiApplication({ getServers, saveServers, getSpecification, sendRequest, confirmRequest, readCredential } = {}) {
  if (typeof getServers !== 'function' || typeof getSpecification !== 'function'
      || typeof sendRequest !== 'function' || typeof confirmRequest !== 'function'
      || (readCredential !== undefined && typeof readCredential !== 'function')) {
    throw new TypeError('OpenAPI application requires configuration, specification, confirmation, and request ports');
  }

  async function loadServer(serverId) {
    if (typeof serverId !== 'string' || !serverId) fail('OpenAPI server ID is required');
    const servers = validateOpenApiServerCatalog(await getServers());
    const server = servers.find((entry) => entry.id === serverId);
    if (!server || !server.enabled) fail('OpenAPI server is missing or disabled', 'OPENAPI_SERVER_UNAVAILABLE');
    return server;
  }

  async function discoverFor(server) {
    const response = await getSpecification(server, { timeoutMs: 20_000, maxResponseBytes: maxSpecificationBytes });
    if (!response || response.status !== 200 || typeof response.contentType !== 'string'
        || response.contentType.split(';', 1)[0].trim().toLowerCase() !== 'application/json'
        || typeof response.body !== 'string' || utf8ByteLength(response.body) > maxSpecificationBytes) {
      fail('OpenAPI specification retrieval failed or returned an invalid response', 'OPENAPI_SPECIFICATION_FAILED');
    }
    return parseOpenApiSpecification(server, response.body);
  }

  async function discover(serverId) {
    const server = await loadServer(serverId);
    const operations = await discoverFor(server);
    return { server: { id: server.id, name: server.name }, operations };
  }

  async function updateServers(candidate) {
    if (typeof saveServers !== 'function') fail('OpenAPI server settings are read-only', 'OPENAPI_SETTINGS_READ_ONLY');
    const validated = validateOpenApiServerCatalog(candidate);
    await saveServers(structuredClone(validated));
    return structuredClone(validated);
  }

  async function listServers() { return validateOpenApiServerCatalog(await getServers()); }

  async function run(serverId, operationId, argumentsValue) {
    const server = await loadServer(serverId);
    if (typeof operationId !== 'string' || !operationId) fail('OpenAPI operation ID is required');
    const operations = await discoverFor(server);
    const operation = operations.find((entry) => entry.operationId === operationId);
    if (!operation) fail('OpenAPI operation is no longer available', 'OPENAPI_OPERATION_STALE');
    const credentials = new Map();
    if (typeof readCredential === 'function') {
      for (const candidate of operation.security ?? []) {
        if (typeof candidate.scheme_name !== 'string') continue;
        const secret = await readCredential(server, candidate.scheme_name);
        if (typeof secret === 'string' && secret) credentials.set(candidate.scheme_name, secret);
      }
    }
    const request = buildOpenApiRequest(server, operation, argumentsValue,
      typeof readCredential === 'function' ? (_candidate, scheme) => credentials.get(scheme) : undefined);
    if (utf8ByteLength(request.body) > maxRequestBodyBytes) fail('OpenAPI request body exceeds the 512 KiB limit');
    const safeHeaders = { ...request.headers };
    for (const name of request.credential_headers) safeHeaders[name] = '[保存済み資格情報]';
    const approved = await confirmRequest({ server: { id: server.id, name: server.name }, operation: {
      operationId: operation.operationId, title: operation.title, method: operation.method,
    }, request: { method: request.method, uri: request.uri, headers: safeHeaders, body: request.body } });
    if (approved !== true) return { status: 'cancelled' };
    const response = await sendRequest(request, { timeoutMs: 20_000, maxResponseBytes });
    if (!response || !Number.isInteger(response.status) || response.status < 100 || response.status > 599
        || typeof response.contentType !== 'string' || response.contentType.length > 256
        || typeof response.body !== 'string' || utf8ByteLength(response.body) > maxResponseBytes
        || /[\x00-\x08\x0B\x0C\x0E-\x1F]/u.test(response.body)) {
      fail('OpenAPI HTTP adapter returned an invalid or oversized response');
    }
    return { status: 'completed', statusCode: response.status,
      contentType: response.contentType.split(';', 1)[0].trim().toLowerCase(), body: response.body,
      isError: response.status < 200 || response.status >= 300 };
  }

  return Object.freeze({ listServers, discover, run, updateServers });
}
