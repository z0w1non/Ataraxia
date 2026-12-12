import { validateMcpServerCatalog } from '../domain/mcp-server.js';
import { utf8ByteLength } from '../domain/utf8-byte-length.js';

function invalid(message) { return Object.assign(new TypeError(message), { code: 'MCP_PROMPT_INVALID' }); }
const identifier = /^[A-Za-z0-9_.-]{1,128}$/u;

function parsePromptCatalog(response, id) {
  if (response?.jsonrpc !== '2.0' || response.id !== id || response.error || !Array.isArray(response.result?.prompts)
      || response.result.prompts.length > 64) throw invalid('MCP prompts/list response is invalid.');
  const names = new Set();
  return response.result.prompts.map((prompt) => {
    if (!prompt || typeof prompt !== 'object' || Array.isArray(prompt) || !identifier.test(prompt.name) || names.has(prompt.name)
        || !Array.isArray(prompt.arguments ?? []) || (prompt.arguments ?? []).length > 64) throw invalid('MCP prompt descriptor is invalid.');
    names.add(prompt.name);
    const args = (prompt.arguments ?? []).map((arg) => {
      if (!arg || typeof arg !== 'object' || Array.isArray(arg) || !identifier.test(arg.name)
          || typeof arg.required !== 'boolean') throw invalid('MCP prompt argument descriptor is invalid.');
      const title = arg.title ?? arg.name; const description = arg.description ?? '';
      if (typeof title !== 'string' || title.length > 120 || typeof description !== 'string' || description.length > 1000) throw invalid('MCP prompt argument metadata is oversized.');
      return { name: arg.name, title, description, required: arg.required };
    });
    if (new Set(args.map((arg) => arg.name)).size !== args.length) throw invalid('MCP prompt contains duplicate argument names.');
    const title = prompt.title ?? prompt.name; const description = prompt.description ?? '';
    if (typeof title !== 'string' || title.length > 120 || typeof description !== 'string' || description.length > 4000) throw invalid('MCP prompt metadata is oversized.');
    const properties = Object.fromEntries(args.map((arg) => [arg.name, { type: 'string', maxLength: 32_768, title: arg.title, description: arg.description }]));
    const inputSchema = { type: 'object', properties, required: args.filter((arg) => arg.required).map((arg) => arg.name), additionalProperties: false };
    if (utf8ByteLength(JSON.stringify(inputSchema)) > 65_536) throw invalid('MCP prompt schema exceeds 64 KiB.');
    return { name: prompt.name, title, description, arguments: args, inputSchema };
  });
}

function parsePromptResult(response, id) {
  if (response?.jsonrpc !== '2.0' || response.id !== id || response.error || !Array.isArray(response.result?.messages)
      || response.result.messages.length < 1 || response.result.messages.length > 64) throw invalid('MCP prompts/get response is invalid.');
  const messages = []; let bytes = 0;
  for (const message of response.result.messages) {
    if (!message || !['user', 'assistant'].includes(message.role) || !message.content || message.content.type !== 'text'
        || typeof message.content.text !== 'string') throw invalid('MCP prompt response must contain user/assistant text only.');
    const size = utf8ByteLength(message.content.text);
    if (size > 65_536 || (bytes += size) > 262_144) throw invalid('MCP prompt response exceeds its text limits.');
    messages.push({ role: message.role, text: message.content.text });
  }
  const description = response.result.description ?? '';
  if (typeof description !== 'string' || description.length > 4000) throw invalid('MCP prompt response description is invalid.');
  return { description, messages, text: messages.map(({ role, text }) => `${role}: ${text}`).join('\n\n') };
}

async function listPrompts(server, { sendRequest, createRequestId, signal, context }) {
  const all = []; const names = new Set(); const cursors = new Set(); let cursor;
  for (let page = 0; page < 8; page += 1) {
    const id = createRequestId();
    if (!Number.isSafeInteger(id) || id < 1) throw invalid('MCP prompt request ID is invalid.');
    const response = await sendRequest(server, { jsonrpc: '2.0', id, method: 'prompts/list', params: cursor === undefined ? {} : { cursor } }, { signal, transportContext: context });
    const entries = parsePromptCatalog(response, id);
    if (all.length + entries.length > 64) throw invalid('MCP prompt catalog exceeds 64 prompts across pages.');
    for (const entry of entries) {
      if (names.has(entry.name)) throw invalid('MCP prompt catalog contains a duplicate name across pages.');
      names.add(entry.name); all.push(entry);
    }
    const nextCursor = response.result.nextCursor;
    if (nextCursor === undefined || nextCursor === null || nextCursor === '') return all;
    if (typeof nextCursor !== 'string' || nextCursor.length > 1024 || /[\0\r\n]/u.test(nextCursor) || cursors.has(nextCursor)) throw invalid('MCP prompt pagination cursor is invalid or repeated.');
    cursors.add(nextCursor); cursor = nextCursor;
  }
  throw invalid('MCP prompt list exceeded 8 pages.');
}

export function createMcpPromptApplication({ getServers, sendRequest, createRequestId, finishTransport = async () => {}, validateArguments } = {}) {
  if (typeof getServers !== 'function' || typeof sendRequest !== 'function' || typeof createRequestId !== 'function'
      || typeof finishTransport !== 'function' || typeof validateArguments !== 'function') throw new TypeError('MCP prompt application ports are incomplete.');
  async function resolveServer(serverId) {
    const server = validateMcpServerCatalog(await getServers()).find((item) => item.id === serverId);
    if (!server) throw Object.assign(invalid('MCP server was not found.'), { code: 'MCP_SERVER_NOT_FOUND' });
    if (!server.enabled || !['stdio', 'streamable-http'].includes(server.transport)) throw invalid('MCP server is disabled or unsupported.');
    return server;
  }
  async function discoverPrompts(serverId, { signal } = {}) {
    const server = await resolveServer(serverId); const context = {};
    try {
      return await listPrompts(server, { sendRequest, createRequestId, signal, context });
    } finally { await finishTransport(server, context); }
  }
  async function getPrompt(serverId, promptName, args, { signal } = {}) {
    if (!args || typeof args !== 'object' || Array.isArray(args) || utf8ByteLength(JSON.stringify(args)) > 65_536) throw invalid('MCP prompt arguments must be a bounded JSON object.');
    const server = await resolveServer(serverId); const context = {};
    try {
      const catalog = await listPrompts(server, { sendRequest, createRequestId, signal, context });
      const prompt = catalog.find((item) => item.name === promptName);
      if (!prompt) throw invalid('MCP prompt is no longer advertised by the server.');
      validateArguments(prompt.inputSchema, args, 'prompt arguments');
      const id = createRequestId(); const response = await sendRequest(server, { jsonrpc: '2.0', id, method: 'prompts/get', params: { name: promptName, arguments: structuredClone(args) } }, { signal, transportContext: context });
      return parsePromptResult(response, id);
    } finally { await finishTransport(server, context); }
  }
  return Object.freeze({ discoverPrompts, getPrompt });
}
