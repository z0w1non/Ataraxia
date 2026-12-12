import { validateMcpServerCatalog } from '../domain/mcp-server.js';
import { utf8ByteLength } from '../domain/utf8-byte-length.js';

const uriPattern = /^[A-Za-z][A-Za-z0-9+.-]{0,63}:.{1,2048}$/u;
function invalid(message) { return Object.assign(new TypeError(message), { code: 'MCP_RESOURCE_INVALID' }); }
function textField(value, maximum, label, fallback = '') {
  const result = value === undefined ? fallback : value;
  if (typeof result !== 'string' || result.length > maximum) throw invalid(`MCP ${label} metadata is invalid or oversized.`);
  return result;
}
function parseResourcePage(response) {
  const items = response?.result?.resources;
  if (!Array.isArray(items) || items.length > 64) throw invalid('MCP resource list must contain at most 64 resources per page.');
  const seen = new Set();
  return items.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item) || typeof item.name !== 'string'
        || !item.name.trim() || item.name.length > 256 || typeof item.uri !== 'string'
        || !uriPattern.test(item.uri) || seen.has(item.uri)) throw invalid('MCP resource entry has an invalid or duplicate name/URI.');
    seen.add(item.uri);
    return { name: item.name, title: textField(item.title, 120, 'resource title', item.name), uri: item.uri,
      description: textField(item.description, 4000, 'resource description'),
      mimeType: textField(item.mimeType, 128, 'resource MIME type') };
  });
}
function parseTemplatePage(response) {
  const items = response?.result?.resourceTemplates;
  if (!Array.isArray(items) || items.length > 64) throw invalid('MCP resource-template list must contain at most 64 entries per page.');
  const seen = new Set();
  return items.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item) || typeof item.name !== 'string'
        || !item.name.trim() || item.name.length > 256 || typeof item.uriTemplate !== 'string'
        || item.uriTemplate.length > 2048 || !/^[A-Za-z][A-Za-z0-9+.-]{0,63}:/u.test(item.uriTemplate)
        || /\{[^}]*[+?#/,:*][^}]*\}/u.test(item.uriTemplate)) throw invalid('MCP resource template is malformed or uses unsupported URI operators.');
    const matches = [...item.uriTemplate.matchAll(/\{([A-Za-z][A-Za-z0-9_]{0,63})\}/gu)];
    const variables = matches.map((match) => match[1]);
    const stripped = item.uriTemplate.replace(/\{[A-Za-z][A-Za-z0-9_]{0,63}\}/gu, 'x');
    if (/[{}]/u.test(stripped) || new Set(variables).size !== variables.length || variables.length > 8 || seen.has(item.uriTemplate)) {
      throw invalid('MCP resource template contains malformed or repeated variables.');
    }
    seen.add(item.uriTemplate);
    return { name: item.name, title: textField(item.title, 120, 'resource-template title', item.name),
      uriTemplate: item.uriTemplate, variables,
      description: textField(item.description, 4000, 'resource-template description'),
      mimeType: textField(item.mimeType, 128, 'resource-template MIME type') };
  });
}
async function listPages(server, method, field, parsePage, { sendRequest, createRequestId, signal, context }) {
  const values = [];
  const seenValues = new Set();
  const cursors = new Set();
  let cursor;
  for (let page = 0; page < 8; page += 1) {
    const id = createRequestId();
    if (!Number.isSafeInteger(id) || id < 1) throw invalid('MCP resource request ID is invalid.');
    const response = await sendRequest(server, { jsonrpc: '2.0', id, method,
      params: cursor === undefined ? {} : { cursor } }, { signal, transportContext: context });
    const parsed = parsePage(response, id);
    for (const item of parsed) {
      const key = item.uri ?? item.uriTemplate;
      if (seenValues.has(key)) throw invalid(`MCP ${field} contains a duplicate identity across pages.`);
      seenValues.add(key); values.push(item);
      if (values.length > 64) throw invalid(`MCP ${field} exceeds 64 entries.`);
    }
    const next = response.result.nextCursor;
    if (next === undefined || next === null || next === '') return values;
    if (typeof next !== 'string' || next.length > 1024 || /[\0\r\n]/u.test(next) || cursors.has(next)) {
      throw invalid(`MCP ${field} cursor is invalid or repeated.`);
    }
    cursors.add(next); cursor = next;
  }
  throw invalid(`MCP ${field} exceeded 8 pages.`);
}
function parsePage(response, id, field, parse) {
  if (!response || response.jsonrpc !== '2.0' || response.id !== id || response.error
      || !response.result || typeof response.result !== 'object' || Array.isArray(response.result)) throw invalid(`MCP ${field} response envelope is invalid.`);
  return parse(response);
}

export function expandMcpResourceTemplate(template, values) {
  if (!template || typeof template.uriTemplate !== 'string' || !Array.isArray(template.variables)
      || !values || typeof values !== 'object' || Array.isArray(values)) throw invalid('MCP resource template or values are invalid.');
  const keys = Object.keys(values);
  if (keys.length !== template.variables.length || template.variables.some((name) => !Object.hasOwn(values, name))) {
    throw invalid('MCP resource-template values do not match its declared variables.');
  }
  let uri = template.uriTemplate;
  for (const name of template.variables) {
    const value = values[name];
    if (typeof value !== 'string' || !value.trim() || value.length > 512 || /[\/\\\x00-\x1f\x7f]/u.test(value)) {
      throw invalid(`MCP resource-template variable '${name}' is invalid.`);
    }
    uri = uri.replace(`{${name}}`, encodeURIComponent(value));
  }
  if (uri.length > 2048 || /[{}]/u.test(uri) || !uriPattern.test(uri)) throw invalid('Expanded MCP resource URI is invalid.');
  return { name: template.name, title: template.title, uri, description: template.description, mimeType: template.mimeType };
}

function parseResourceRead(response, id, uri) {
  if (!response || response.jsonrpc !== '2.0' || response.id !== id || response.error
      || !Array.isArray(response.result?.contents) || response.result.contents.length > 64) throw invalid('MCP resources/read response is invalid.');
  const texts = [];
  let bytes = 0;
  for (const entry of response.result.contents) {
    if (!entry || entry.uri !== uri || typeof entry.text !== 'string' || Object.hasOwn(entry, 'blob')) {
      throw invalid('MCP resource response must contain text attributed to the requested URI.');
    }
  const size = utf8ByteLength(entry.text);
    if (size > 262_144) throw invalid('MCP resource text exceeds 256 KiB.');
    bytes += size;
    if (bytes > 524_288) throw invalid('MCP resource text exceeds 512 KiB.');
    texts.push(entry.text);
  }
  return { uri, text: texts.join('\n') };
}
function matchesResourceTemplate(template, uri) {
  const parts = template.split(/(\{[A-Za-z][A-Za-z0-9_]{0,63}\})/gu);
  let pattern = '^';
  let variableCount = 0;
  for (const part of parts) {
    if (/^\{[A-Za-z][A-Za-z0-9_]{0,63}\}$/u.test(part)) {
      pattern += '([^/]+)'; variableCount += 1;
    } else pattern += part.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  }
  const match = new RegExp(`${pattern}$`, 'u').exec(uri);
  if (!match || match.length !== variableCount + 1) return false;
  for (const encoded of match.slice(1)) {
    let decoded;
    try { decoded = decodeURIComponent(encoded); } catch { return false; }
    if (!decoded || decoded.length > 512 || /[\/\\\x00-\x1f\x7f]/u.test(decoded)
        || encodeURIComponent(decoded) !== encoded) return false;
  }
  return true;
}

export function createMcpResourceApplication({ getServers, sendRequest, createRequestId, finishTransport = async () => {} } = {}) {
  if (typeof getServers !== 'function' || typeof sendRequest !== 'function' || typeof createRequestId !== 'function'
      || typeof finishTransport !== 'function') throw new TypeError('MCP resource application ports are incomplete.');
  async function resolveServer(serverId) {
    if (typeof serverId !== 'string' || !serverId.trim()) throw invalid('MCP server ID is required.');
    const servers = validateMcpServerCatalog(await getServers());
    const server = servers.find((item) => item.id === serverId);
    if (!server) throw Object.assign(invalid('MCP server was not found.'), { code: 'MCP_SERVER_NOT_FOUND' });
    if (!server.enabled) throw invalid('MCP server is disabled.');
    return server;
  }
  async function discoverResources(serverId, { signal } = {}) {
    const server = await resolveServer(serverId); const context = {};
    try {
      const resources = await listPages(server, 'resources/list', 'resources', (response, id) => parsePage(response, id, 'resources', parseResourcePage), { sendRequest, createRequestId, signal, context });
      let templates = [];
      try {
        templates = await listPages(server, 'resources/templates/list', 'resource templates', (response, id) => parsePage(response, id, 'resource templates', parseTemplatePage), { sendRequest, createRequestId, signal, context });
      } catch (error) {
        if (error?.rpcCode !== -32601) throw error;
      }
      return { resources, templates };
    } finally { await finishTransport(server, context); }
  }
  async function readResource(serverId, resource, { signal } = {}) {
    if (!resource || typeof resource.uri !== 'string' || !uriPattern.test(resource.uri)) throw invalid('MCP resource descriptor is invalid.');
    const server = await resolveServer(serverId); const context = {};
    try {
      const resources = await listPages(server, 'resources/list', 'resources', (response, id) => parsePage(response, id, 'resources', parseResourcePage), { sendRequest, createRequestId, signal, context });
      let templates = [];
      try { templates = await listPages(server, 'resources/templates/list', 'resource templates', (response, id) => parsePage(response, id, 'resource templates', parseTemplatePage), { sendRequest, createRequestId, signal, context }); }
      catch (error) { if (error?.rpcCode !== -32601) throw error; }
      if (!resources.some((item) => item.uri === resource.uri)
          && !templates.some((item) => matchesResourceTemplate(item.uriTemplate, resource.uri))) {
        throw invalid('MCP resource URI is no longer advertised by the server.');
      }
      const id = createRequestId();
      if (!Number.isSafeInteger(id) || id < 1) throw invalid('MCP resource request ID is invalid.');
      const response = await sendRequest(server, { jsonrpc: '2.0', id, method: 'resources/read', params: { uri: resource.uri } }, { signal, transportContext: context });
      return parseResourceRead(response, id, resource.uri);
    } finally { await finishTransport(server, context); }
  }
  return Object.freeze({ discoverResources, readResource });
}
