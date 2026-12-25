import { validateMcpServerCatalog } from '../domain/mcp-server.js';
import { createMcpResourceApplication } from './mcp-resource-application.js';
import { createMcpPromptApplication } from './mcp-prompt-application.js';
import { utf8ByteLength } from '../domain/utf8-byte-length.js';

function deepEqualJson(left, right) {
  if (Object.is(left, right)) return true;
  if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') return false;
  const leftArray = Array.isArray(left);
  if (leftArray !== Array.isArray(right)) return false;
  if (leftArray) return left.length === right.length && left.every((value, index) => deepEqualJson(value, right[index]));
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  return leftKeys.length === rightKeys.length && leftKeys.every((key) => Object.hasOwn(right, key)
    && deepEqualJson(left[key], right[key]));
}

function invalid(message) { return Object.assign(new TypeError(message), { code: 'MCP_SERVER_APPLICATION_INVALID' }); }

const supportedSchemaKeys = new Set(['$schema', '$id', 'title', 'description', 'default', 'type', 'enum', 'properties',
  'required', 'additionalProperties', 'items', 'minLength', 'maxLength', 'minimum', 'maximum', 'minItems', 'maxItems',
  'minProperties', 'maxProperties', 'uniqueItems']);

function validateInputSchema(schema, depth = 0) {
  if (depth > 16 || !schema || typeof schema !== 'object' || Array.isArray(schema)) throw invalid('MCP tool input schema is invalid.');
  for (const key of Object.keys(schema)) if (!supportedSchemaKeys.has(key)) throw invalid(`MCP tool input schema keyword '${key}' is not supported.`);
  if (schema.type !== undefined && !['object', 'array', 'string', 'integer', 'number', 'boolean', 'null'].includes(schema.type)) {
    throw invalid('MCP tool input schema type is unsupported.');
  }
  if (schema.enum !== undefined && (!Array.isArray(schema.enum) || schema.enum.length > 128)) throw invalid('MCP tool input schema enum is invalid.');
  for (const key of ['minLength', 'maxLength', 'minItems', 'maxItems', 'minProperties', 'maxProperties']) {
    if (schema[key] !== undefined && (!Number.isSafeInteger(schema[key]) || schema[key] < 0 || schema[key] > 65_536)) {
      throw invalid(`MCP tool input schema '${key}' is invalid.`);
    }
  }
  for (const key of ['minimum', 'maximum']) if (schema[key] !== undefined && !Number.isFinite(schema[key])) {
    throw invalid(`MCP tool input schema '${key}' is invalid.`);
  }
  if (schema.required !== undefined && (!Array.isArray(schema.required) || schema.required.length > 128
      || schema.required.some((key) => typeof key !== 'string') || new Set(schema.required).size !== schema.required.length)) {
    throw invalid('MCP tool input schema required list is invalid.');
  }
  if (schema.properties !== undefined && (!schema.properties || typeof schema.properties !== 'object' || Array.isArray(schema.properties)
      || Object.keys(schema.properties).length > 128)) throw invalid('MCP tool input schema properties are invalid.');
  if (schema.additionalProperties !== undefined && typeof schema.additionalProperties !== 'boolean'
      && (!schema.additionalProperties || typeof schema.additionalProperties !== 'object' || Array.isArray(schema.additionalProperties))) {
    throw invalid('MCP tool input schema additionalProperties is invalid.');
  }
  if (schema.additionalProperties && typeof schema.additionalProperties === 'object') validateInputSchema(schema.additionalProperties, depth + 1);
  for (const child of Object.values(schema.properties ?? {})) validateInputSchema(child, depth + 1);
  if (schema.items !== undefined) validateInputSchema(schema.items, depth + 1);
}

function parseToolCatalog(response, expectedId) {
  if (!response || typeof response !== 'object' || Array.isArray(response)
      || response.jsonrpc !== '2.0' || response.id !== expectedId) {
    throw invalid('MCP tools/list response envelope is invalid.');
  }
  if (Object.hasOwn(response, 'error')) throw invalid('MCP server rejected the tools/list request.');
  const tools = response.result?.tools;
  if (!Array.isArray(tools) || tools.length > 64) throw invalid('MCP tool list must contain at most 64 tools.');
  const names = new Set();
  return tools.map((tool) => {
    if (!tool || typeof tool !== 'object' || Array.isArray(tool)
        || typeof tool.name !== 'string' || !/^[A-Za-z0-9_.-]{1,128}$/u.test(tool.name) || names.has(tool.name)
        || !tool.inputSchema || typeof tool.inputSchema !== 'object' || Array.isArray(tool.inputSchema)
        || tool.inputSchema.type !== 'object') {
      throw invalid('MCP tool name or input schema is invalid.');
    }
    validateInputSchema(tool.inputSchema);
    names.add(tool.name);
    const title = tool.title === undefined ? tool.name : tool.title;
    const description = tool.description === undefined ? '' : tool.description;
    if (typeof title !== 'string' || title.length > 120 || typeof description !== 'string' || description.length > 4000) {
      throw invalid('MCP tool display metadata exceeds its text limits.');
    }
    if (utf8ByteLength(JSON.stringify(tool.inputSchema)) > 65_536) throw invalid('MCP tool input schema exceeds 64 KiB.');
    return { name: tool.name, title, description, inputSchema: structuredClone(tool.inputSchema) };
  });
}

export function validateMcpArguments(schema, value, label = 'arguments', depth = 0) {
  if (depth > 16) throw invalid(`${label} schema nesting exceeds its limit.`);
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) throw invalid(`${label} schema is invalid.`);
  const type = schema.type;
  const matches = type === undefined ? true
    : type === 'object' ? value !== null && typeof value === 'object' && !Array.isArray(value)
    : type === 'array' ? Array.isArray(value)
      : type === 'string' ? typeof value === 'string'
        : type === 'integer' ? Number.isSafeInteger(value)
          : type === 'number' ? typeof value === 'number' && Number.isFinite(value)
            : type === 'boolean' ? typeof value === 'boolean'
              : type === 'null' ? value === null : false;
  if (!matches) throw invalid(`${label} does not match the advertised MCP input schema.`);
  if (Array.isArray(schema.enum) && !schema.enum.some((item) => deepEqualJson(item, value))) {
    throw invalid(`${label} is not an allowed enum value.`);
  }
  if (value !== null && typeof value === 'object' && !Array.isArray(value)
      && (type === 'object' || schema.properties || schema.required || schema.additionalProperties !== undefined
        || schema.minProperties !== undefined || schema.maxProperties !== undefined)) {
    const properties = schema.properties ?? {};
    const keys = Object.keys(value);
    if (keys.length > 128) throw invalid(`${label} contains too many fields.`);
    if (Array.isArray(schema.required) && schema.required.some((name) => !Object.hasOwn(value, name))) {
      throw invalid(`${label} is missing a required field.`);
    }
    if ((Number.isSafeInteger(schema.minProperties) && keys.length < schema.minProperties)
        || (Number.isSafeInteger(schema.maxProperties) && keys.length > schema.maxProperties)) throw invalid(`${label} property count violates its schema.`);
    for (const key of keys) {
      if (!Object.hasOwn(properties, key)) {
        if (schema.additionalProperties === false) throw invalid(`${label} contains an unadvertised field.`);
        if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
          validateMcpArguments(schema.additionalProperties, value[key], `${label}.${key}`, depth + 1);
        }
      } else validateMcpArguments(properties[key], value[key], `${label}.${key}`, depth + 1);
    }
  } else if (Array.isArray(value) && (type === 'array' || schema.items || schema.minItems !== undefined
      || schema.maxItems !== undefined || schema.uniqueItems !== undefined)) {
    if (value.length > 256 || (Number.isSafeInteger(schema.minItems) && value.length < schema.minItems)
        || (Number.isSafeInteger(schema.maxItems) && value.length > schema.maxItems)) throw invalid(`${label} array length violates its schema.`);
    if (schema.uniqueItems && value.some((item, index) => value.slice(0, index).some((previous) => deepEqualJson(item, previous)))) {
      throw invalid(`${label} array must contain unique items.`);
    }
    if (schema.items) value.forEach((item, index) => validateMcpArguments(schema.items, item, `${label}[${index}]`, depth + 1));
  } else if (typeof value === 'string') {
    const length = [...value].length;
    if (length > 65_536 || (Number.isSafeInteger(schema.minLength) && length < schema.minLength)
        || (Number.isSafeInteger(schema.maxLength) && length > schema.maxLength)) throw invalid(`${label} text length violates its schema.`);
  } else if (typeof value === 'number') {
    if ((Number.isFinite(schema.minimum) && value < schema.minimum) || (Number.isFinite(schema.maximum) && value > schema.maximum)) {
      throw invalid(`${label} number violates its schema.`);
    }
  }
}

function parseToolResult(response, expectedId) {
  if (!response || typeof response !== 'object' || Array.isArray(response)
      || response.jsonrpc !== '2.0' || response.id !== expectedId || Object.hasOwn(response, 'error')) {
    throw invalid('MCP tools/call response envelope is invalid.');
  }
  const result = response.result;
  if (!result || typeof result !== 'object' || Array.isArray(result) || !Array.isArray(result.content)
      || result.content.length > 128 || utf8ByteLength(JSON.stringify(result)) > 1_048_576) {
    throw invalid('MCP tools/call result exceeds its content limits.');
  }
  for (const item of result.content) {
    if (!item || typeof item !== 'object' || Array.isArray(item) || item.type !== 'text'
        || typeof item.text !== 'string' || utf8ByteLength(item.text) > 262_144) {
      throw invalid('MCP tools/call returned unsupported or oversized content.');
    }
  }
  return structuredClone({ content: result.content, ...(typeof result.isError === 'boolean' ? { isError: result.isError } : {}) });
}

async function listAdvertisedTools(server, { sendRequest, createRequestId, signal, transportContext }) {
  const tools = [];
  const names = new Set();
  const cursors = new Set();
  const requestIds = new Set();
  let cursor;
  for (let page = 0; page < 32; page += 1) {
    const id = createRequestId();
    if (!Number.isSafeInteger(id) || id < 1 || requestIds.has(id)) throw invalid('MCP request ID provider returned an invalid or reused ID.');
    requestIds.add(id);
    const response = await sendRequest(server, {
      jsonrpc: '2.0', id, method: 'tools/list', params: cursor === undefined ? {} : { cursor },
    }, { signal, transportContext });
    const pageTools = parseToolCatalog(response, id);
    if (tools.length + pageTools.length > 64) throw invalid('MCP tool catalog exceeds 64 tools across its pages.');
    for (const tool of pageTools) {
      if (names.has(tool.name)) throw invalid('MCP tool list contains a duplicate name across pages.');
      names.add(tool.name);
      tools.push(tool);
    }
    const nextCursor = response.result.nextCursor;
    if (nextCursor === undefined || nextCursor === null || nextCursor === '') return { tools, requestIds };
    if (typeof nextCursor !== 'string' || nextCursor.length > 1024 || /[\0\r\n]/u.test(nextCursor) || cursors.has(nextCursor)) {
      throw invalid('MCP tool list pagination cursor is invalid or repeated.');
    }
    cursors.add(nextCursor);
    cursor = nextCursor;
  }
  throw invalid('MCP tool list exceeded 32 pages.');
}

export function createMcpServerApplication({ getConfiguration, saveConfiguration, sendRequest, createRequestId,
  finishTransport = async () => {} } = {}) {
  if (typeof getConfiguration !== 'function' || typeof saveConfiguration !== 'function'
      || typeof sendRequest !== 'function' || typeof createRequestId !== 'function') {
    throw new TypeError('MCP server application requires configuration, request, and ID ports.');
  }
  if (typeof finishTransport !== 'function') throw new TypeError('MCP transport cleanup port must be a function.');
  let settingsQueue = Promise.resolve();
  function updateSettings(operation) {
    const next = settingsQueue.then(operation);
    settingsQueue = next.catch(() => {});
    return next;
  }

  async function readServers() {
    const configuration = await getConfiguration();
    if (!configuration || typeof configuration !== 'object' || Array.isArray(configuration)) {
      throw invalid('Ataraxia configuration must be an object.');
    }
    return validateMcpServerCatalog(configuration.integrations?.mcp_servers ?? configuration.mcp_servers ?? []);
  }

  async function listServers() { return readServers(); }

  async function saveServers(candidates) {
    const servers = validateMcpServerCatalog(candidates);
    const current = await getConfiguration();
    if (!current || typeof current !== 'object' || Array.isArray(current)) throw invalid('Ataraxia configuration must be an object.');
    const updated = { ...structuredClone(current), integrations: { ...(current.integrations ?? {}), mcp_servers: servers } };
    if (utf8ByteLength(JSON.stringify(updated)) > 4_194_304) throw invalid('Ataraxia configuration exceeds the MCP settings copy limit.');
    await saveConfiguration(updated);
    return structuredClone(servers);
  }

  function updateServers(candidates) {
    const snapshot = structuredClone(candidates);
    return updateSettings(() => saveServers(snapshot));
  }

  function setServerEnabled(serverId, enabled) {
    if (typeof serverId !== 'string' || !serverId || typeof enabled !== 'boolean') {
      throw invalid('MCP server ID and enabled state are required.');
    }
    return updateSettings(async () => {
      const servers = await readServers();
      if (!servers.some(server => server.id === serverId)) {
        throw Object.assign(invalid('MCP server was not found.'), { code: 'MCP_SERVER_NOT_FOUND' });
      }
      await saveServers(servers.map(server => server.id === serverId ? { ...server, enabled } : server));
      return { id: serverId, enabled };
    });
  }

  async function discoverTools(serverId, { signal } = {}) {
    if (typeof serverId !== 'string' || !serverId.trim()) throw invalid('MCP server ID is required.');
    const server = (await readServers()).find((candidate) => candidate.id === serverId);
    if (!server) throw Object.assign(invalid('MCP server was not found.'), { code: 'MCP_SERVER_NOT_FOUND' });
    if (!server.enabled) throw invalid('MCP server is disabled.');
    if (!['stdio', 'streamable-http'].includes(server.transport)) throw invalid('MCP transport is not supported.');
    const transportContext = {};
    try { return (await listAdvertisedTools(server, { sendRequest, createRequestId, signal, transportContext })).tools; }
    finally { await finishTransport(server, transportContext); }
  }

  async function callTool(serverId, toolName, args, { signal, expectedServer } = {}) {
    if (typeof serverId !== 'string' || !serverId.trim() || typeof toolName !== 'string' || !toolName.trim()) {
      throw invalid('MCP server ID and tool name are required.');
    }
    if (!args || typeof args !== 'object' || Array.isArray(args)
        || utf8ByteLength(JSON.stringify(args)) > 65_536) throw invalid('MCP tool arguments must be a bounded JSON object.');
    const server = (await readServers()).find((candidate) => candidate.id === serverId);
    if (!server) throw Object.assign(invalid('MCP server was not found.'), { code: 'MCP_SERVER_NOT_FOUND' });
    if (expectedServer !== undefined && !deepEqualJson(server, expectedServer)) {
      throw Object.assign(invalid('MCP server configuration changed before execution.'), { code: 'MCP_SERVER_CHANGED' });
    }
    if (!server.enabled) throw invalid('MCP server is disabled.');
    if (!['stdio', 'streamable-http'].includes(server.transport)) throw invalid('MCP transport is not supported.');
    const transportContext = {};
    try {
      const listedResult = await listAdvertisedTools(server, { sendRequest, createRequestId, signal, transportContext });
      const listed = listedResult.tools;
      const tool = listed.find((candidate) => candidate.name === toolName);
      if (!tool) throw invalid('MCP tool is no longer advertised by the server.');
      validateMcpArguments(tool.inputSchema, args);
      const callId = createRequestId();
      if (!Number.isSafeInteger(callId) || callId < 1 || listedResult.requestIds.has(callId)) throw invalid('MCP request ID provider returned an invalid or reused ID.');
      const response = await sendRequest(server, {
        jsonrpc: '2.0', id: callId, method: 'tools/call', params: { name: tool.name, arguments: structuredClone(args) },
      }, { signal, transportContext });
      return parseToolResult(response, callId);
    } finally { await finishTransport(server, transportContext); }
  }

  const resourceApplication = createMcpResourceApplication({
    getServers: readServers, sendRequest, createRequestId, finishTransport,
  });
  const promptApplication = createMcpPromptApplication({
    getServers: readServers, sendRequest, createRequestId, finishTransport, validateArguments: validateMcpArguments,
  });
  return Object.freeze({ listServers, updateServers, setServerEnabled, discoverTools, callTool,
    discoverResources: resourceApplication.discoverResources,
    readResource: resourceApplication.readResource,
    discoverPrompts: promptApplication.discoverPrompts,
    getPrompt: promptApplication.getPrompt });
}
