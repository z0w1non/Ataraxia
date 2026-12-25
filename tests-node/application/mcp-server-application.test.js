import test from 'node:test';
import assert from 'node:assert/strict';
import { createMcpServerApplication, validateMcpArguments } from '../../src/application/mcp-server-application.js';

test('MCP JSON schema equality ignores object key order for enum and uniqueItems', () => {
  assert.doesNotThrow(() => validateMcpArguments({ type: 'object', enum: [{ first: 1, second: { value: true } }] },
    { second: { value: true }, first: 1 }));
  assert.throws(() => validateMcpArguments({ type: 'array', uniqueItems: true }, [
    { first: 1, second: 2 }, { second: 2, first: 1 },
  ]), /unique items/u);
});

const server = { id: 'tools', name: 'Tools', endpoint: '', enabled: true, transport: 'stdio', command_id: 'mcp_tools',
  arguments: ['server.js'], environment_variable_names: [] };

function setup(configuration = { app_name: 'Ataraxia', integrations: { mcp_servers: [] } }, adapters = {}) {
  let saved;
  const state = { requests: [] };
  const application = createMcpServerApplication({
    getConfiguration: async () => structuredClone(configuration),
    saveConfiguration: async (candidate) => { saved = structuredClone(candidate); },
    createRequestId: () => 41,
    sendRequest: async (target, request, options) => {
      state.requests.push({ target, request: structuredClone(request), signal: options?.signal,
        transportContext: options?.transportContext });
      return { jsonrpc: '2.0', id: request.id, result: { tools: [{ name: 'echo', title: 'Echo', description: 'Return text',
        inputSchema: { type: 'object', properties: { value: { type: 'string' } }, required: ['value'] } }] } };
    },
    ...adapters,
  });
  return { application, state, getSaved: () => structuredClone(saved) };
}

test('lists and atomically updates validated MCP server settings while preserving unrelated configuration', async () => {
  const { application, getSaved } = setup();
  assert.deepEqual(await application.listServers(), []);
  const normalized = { ...server, oauth_client_id: '' };
  assert.deepEqual(await application.updateServers([server]), [normalized]);
  assert.deepEqual(getSaved(), { app_name: 'Ataraxia', integrations: { mcp_servers: [normalized] } });
});

test('rejects invalid MCP catalogs before calling the configuration save port', async () => {
  let saves = 0;
  const { application } = setup(undefined, { saveConfiguration: async () => { saves += 1; } });
  await assert.rejects(application.updateServers([server, { ...server, id: 'TOOLS' }]), /duplicate/i);
  await assert.rejects(application.updateServers([server, { ...server, endpoint: 'http://external.example/mcp' }]), /endpoint/i);
  assert.equal(saves, 0);
});

test('changes only the selected server state and serializes concurrent changes', async () => {
  let configuration = { app_name: 'Ataraxia', integrations: { mcp_servers: [server, { ...server, id: 'other' }] } };
  let saves = 0, requests = 0;
  const application = createMcpServerApplication({ getConfiguration: async () => structuredClone(configuration),
    saveConfiguration: async value => { saves++; configuration = structuredClone(value); },
    createRequestId: () => 1, sendRequest: async () => { requests++; } });
  await assert.rejects(application.setServerEnabled('missing', false), { code: 'MCP_SERVER_NOT_FOUND' });
  assert.equal(saves, 0);
  await Promise.all([application.setServerEnabled('tools', false), application.setServerEnabled('other', false)]);
  assert.equal(configuration.app_name, 'Ataraxia');
  assert.deepEqual(configuration.integrations.mcp_servers.map(item => [item.id, item.enabled]), [['tools', false], ['other', false]]);
  assert.equal(requests, 0);
});

test('discovers a bounded tool catalog only after an explicit call and validates the response envelope', async () => {
  const { application, state } = setup({ mcp_servers: [server] });
  const tools = await application.discoverTools('tools');
  assert.deepEqual(tools.map((tool) => tool.name), ['echo']);
  assert.equal(state.requests.length, 1);
  assert.deepEqual(state.requests[0].request, { jsonrpc: '2.0', id: 41, method: 'tools/list', params: {} });
  await assert.rejects(application.discoverTools('missing'), /not found/i);
});

test('does not contact a disabled server and rejects malformed or oversized remote tool catalogs', async () => {
  let calls = 0;
  const disabled = setup({ mcp_servers: [{ ...server, enabled: false }] }, { sendRequest: async () => { calls += 1; } });
  await assert.rejects(disabled.application.discoverTools('tools'), /disabled/i);
  const malformed = setup({ mcp_servers: [server] }, { sendRequest: async (_server, request) => ({
    jsonrpc: '2.0', id: request.id, result: { tools: [{ name: 'bad', inputSchema: { type: 'string' } }] },
  }) });
  await assert.rejects(malformed.application.discoverTools('tools'), /schema/i);
  const malformedProperties = setup({ mcp_servers: [server] }, { sendRequest: async (_server, request) => ({
    jsonrpc: '2.0', id: request.id, result: { tools: [{ name: 'bad', inputSchema: { type: 'object', properties: 'not-an-object' } }] },
  }) });
  await assert.rejects(malformedProperties.application.discoverTools('tools'), /schema|properties/i);
  const oversized = setup({ mcp_servers: [server] }, { sendRequest: async (_server, request) => ({
    jsonrpc: '2.0', id: request.id, result: { tools: Array(65).fill({ name: 'tool', inputSchema: { type: 'object' } }) },
  }) });
  await assert.rejects(oversized.application.discoverTools('tools'), /64/i);
  assert.equal(calls, 0);
});

test('executes only a freshly advertised tool and rejects arguments that violate its object schema before tools/call', async () => {
  const calls = [];
  const application = createMcpServerApplication({
    getConfiguration: async () => ({ mcp_servers: [server] }),
    saveConfiguration: async () => {},
    createRequestId: (() => { let next = 100; return () => ++next; })(),
    sendRequest: async (_server, request) => {
      calls.push(request);
      if (request.method === 'tools/list') return { jsonrpc: '2.0', id: request.id, result: { tools: [
        { name: 'echo', inputSchema: { type: 'object', properties: { text: { type: 'string', maxLength: 8 } }, required: ['text'], additionalProperties: false } },
      ] } };
      return { jsonrpc: '2.0', id: request.id, result: { content: [{ type: 'text', text: 'synthetic output' }] } };
    },
  });
  await assert.rejects(application.callTool('tools', 'echo', { text: 3 }), /schema|text/i);
  assert.equal(calls.filter((request) => request.method === 'tools/call').length, 0);
  assert.deepEqual(await application.callTool('tools', 'echo', { text: 'hello' }), { content: [{ type: 'text', text: 'synthetic output' }] });
  assert.deepEqual(calls.map((request) => request.method), ['tools/list', 'tools/list', 'tools/call']);
  assert.deepEqual(calls[2].params, { name: 'echo', arguments: { text: 'hello' } });
});

test('discovers HTTP tool catalogs through the same explicit application request port', async () => {
  const httpServer = { ...server, endpoint: 'https://mcp.example.test/api', transport: 'streamable-http', command_id: '', arguments: [] };
  const state = { requests: [] };
  const application = createMcpServerApplication({
    getConfiguration: async () => ({ mcp_servers: [httpServer] }), saveConfiguration: async () => {},
    createRequestId: () => 81,
    sendRequest: async (_server, request) => {
      state.requests.push(request);
      return { jsonrpc: '2.0', id: request.id, result: { tools: [{ name: 'http_echo', inputSchema: { type: 'object' } }] } };
    },
  });
  assert.deepEqual((await application.discoverTools('tools')).map((tool) => tool.name), ['http_echo']);
  assert.equal(state.requests[0].method, 'tools/list');
});

test('paginates tools/list with bounded unique cursors and rejects duplicate tools across pages', async () => {
  const ids = { value: 90 };
  const calls = [];
  const application = createMcpServerApplication({
    getConfiguration: async () => ({ mcp_servers: [server] }), saveConfiguration: async () => {},
    createRequestId: () => ++ids.value,
    sendRequest: async (_server, request) => {
      calls.push(request);
      const second = request.params.cursor === 'next';
      return { jsonrpc: '2.0', id: request.id, result: { tools: [
        { name: second ? 'two' : 'one', inputSchema: { type: 'object' } },
      ], ...(second ? {} : { nextCursor: 'next' }) } };
    },
  });
  assert.deepEqual((await application.discoverTools('tools')).map((tool) => tool.name), ['one', 'two']);
  assert.deepEqual(calls.map((request) => request.params.cursor ?? ''), ['', 'next']);
});

test('shares one transport context across paginated discovery and closes it after success or failure', async () => {
  const contexts = [];
  const closed = [];
  let id = 200;
  const application = createMcpServerApplication({
    getConfiguration: async () => ({ mcp_servers: [server] }), saveConfiguration: async () => {},
    createRequestId: () => ++id,
    sendRequest: async (_server, request, options) => {
      contexts.push(options.transportContext);
      return { jsonrpc: '2.0', id: request.id, result: { tools: [] } };
    },
    finishTransport: async (_server, context) => { closed.push(context); },
  });
  await application.discoverTools('tools');
  assert.ok(contexts.every((context) => context === contexts[0]));
  assert.equal(closed[0], contexts[0]);

  await assert.rejects(createMcpServerApplication({
    getConfiguration: async () => ({ mcp_servers: [server] }), saveConfiguration: async () => {}, createRequestId: () => ++id,
    sendRequest: async () => { throw new Error('transport failed'); },
    finishTransport: async (_server, context) => { closed.push(context); },
  }).discoverTools('tools'), /transport failed/);
  assert.equal(closed.length, 2);
});
