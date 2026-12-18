import test from 'node:test';
import assert from 'node:assert/strict';
import { createMcpStreamableHttpTransport } from '../../src/application/mcp-http-transport.js';
import { createMcpServerApplication } from '../../src/application/mcp-server-application.js';
import { createMcpHttpFetchPort } from '../../src/platform/mcp-http-fetch-port.js';

const server = { id: 'remote', name: 'Remote', endpoint: 'https://mcp.example.test/mcp', enabled: true,
  transport: 'streamable-http', command_id: '', arguments: [], oauth_client_id: '' };

function setup(update = {}) {
  const calls = [];
  let nextId = 500;
  const sendHttp = async (target, request, options) => {
    calls.push({ target, request: structuredClone(request), options });
    if (options.terminateSession) return { status: 405, sessionId: options.sessionId, messages: [] };
    if (request.method === 'initialize') return { status: 200, sessionId: 'session-1', messages: [
      { jsonrpc: '2.0', id: request.id, result: { protocolVersion: '2026-07-28', capabilities: { tools: {} }, serverInfo: { name: 'Fixture', version: '1' } } },
    ] };
    if (request.method === 'notifications/initialized') return { status: 202, sessionId: 'session-1', messages: [] };
    return { status: 200, sessionId: 'session-1', messages: [
      { jsonrpc: '2.0', id: request.id, result: { tools: [] } },
    ] };
  };
  return { transport: createMcpStreamableHttpTransport({ sendHttp, createRequestId: () => ++nextId, ...update }), calls };
}

test('initializes an MCP HTTP session before explicit JSON-RPC operations and forwards session/version headers', async () => {
  const { transport, calls } = setup();
  const response = await transport({ server, request: { jsonrpc: '2.0', id: 42, method: 'tools/list', params: {} } });
  assert.deepEqual(response, { jsonrpc: '2.0', id: 42, result: { tools: [] } });
  assert.deepEqual(calls.map(({ request }) => request.method), ['initialize', 'notifications/initialized', 'tools/list']);
  assert.equal(calls[0].options.sessionId, undefined);
  assert.equal(calls[1].options.sessionId, 'session-1');
  assert.equal(calls[2].options.sessionId, 'session-1');
  assert.equal(calls[2].options.protocolVersion, '2026-07-28');
});

test('loads a server-bound bearer credential per operation without adding it to server or session state', async () => {
  const token = 'SYNTHETIC-HTTP-SECRET';
  const { transport, calls } = setup({ getBearerToken: async (target) => target.id === server.id ? token : null });
  const context = {};
  await transport({ server, transportContext: context, request: { jsonrpc: '2.0', id: 42, method: 'tools/list', params: {} } });
  assert.equal(calls.every(({ options }) => options.bearerToken === token), true);
  assert.equal(JSON.stringify(server).includes(token), false);
  assert.equal(JSON.stringify(context).includes(token), false);
});

test('reuses one session for an operation context and deletes it when the context closes', async () => {
  const { transport, calls } = setup();
  const context = {};
  const request = { jsonrpc: '2.0', id: 42, method: 'tools/list', params: {} };
  await transport({ server, request, transportContext: context });
  await transport({ server, request: { ...request, id: 43 }, transportContext: context });
  assert.equal(calls.filter(({ request: item }) => item.method === 'initialize').length, 1);
  assert.equal(calls.filter(({ request: item }) => item.method === 'tools/list').length, 2);
  await transport.closeSession({ server, transportContext: context });
  assert.equal(calls.at(-1).options.terminateSession, true);
  assert.equal(context.initialized, undefined);
  await transport({ server, request, transportContext: context });
  assert.equal(calls.filter(({ request: item }) => item?.method === 'initialize').length, 2);
});

test('失敗した初期化を再利用せず、割り当て済みセッションを終了できる', async () => {
  const methods = [];
  const { transport } = setup({ sendHttp: async (_server, request, options) => {
    methods.push(options.terminateSession ? 'terminate' : request.method);
    if (options.terminateSession) return { status: 200 };
    return { status: 200, sessionId: 'session-1', messages: [
      { jsonrpc: '2.0', id: request.id, result: { protocolVersion: 'unsupported' } },
    ] };
  } });
  const context = {};
  const input = { server, transportContext: context, request: { jsonrpc: '2.0', id: 42, method: 'tools/list', params: {} } };
  await assert.rejects(transport(input), /protocol version/i);
  assert.notEqual(context.initialized, true);
  await assert.rejects(transport(input));
  await transport.closeSession({ server, transportContext: context });
  assert.deepEqual(methods, ['initialize', 'terminate']);
  assert.deepEqual(context, {});
});

test('初期化通知が拒否されたセッションは再利用しない', async () => {
  const methods = [];
  const { transport } = setup({ sendHttp: async (_server, request, options) => {
    methods.push(options.terminateSession ? 'terminate' : request.method);
    if (options.terminateSession) return { status: 200 };
    if (request.method === 'initialize') return { status: 200, sessionId: 'session-1', messages: [
      { jsonrpc: '2.0', id: request.id, result: { protocolVersion: '2026-07-28' } },
    ] };
    return { status: 500 };
  } });
  const context = {};
  const input = { server, transportContext: context, request: { jsonrpc: '2.0', id: 42, method: 'tools/list', params: {} } };
  await assert.rejects(transport(input), /notification/i);
  await assert.rejects(transport(input), /close/i);
  await transport.closeSession({ server, transportContext: context });
  assert.deepEqual(methods, ['initialize', 'notifications/initialized', 'terminate']);
});

test('資格情報取得中に取消された場合はHTTPを開始しない', async () => {
  const controller = new AbortController();
  const { transport, calls } = setup({ getBearerToken: async () => { controller.abort(); return null; } });
  await assert.rejects(transport({ server, signal: controller.signal,
    request: { jsonrpc: '2.0', id: 42, method: 'tools/list', params: {} } }), /abort|cancel/i);
  assert.equal(calls.length, 0);
});

test('rejects unsupported negotiation and malformed HTTP response correlation before the operation', async () => {
  let unsupportedCalls = 0;
  const unsupported = setup({ sendHttp: async (_server, request) => { unsupportedCalls += 1; return ({ status: 200, messages: [
    { jsonrpc: '2.0', id: request.id, result: { protocolVersion: 'unsupported' } },
  ] }); } });
  await assert.rejects(unsupported.transport({ server, request: { jsonrpc: '2.0', id: 42, method: 'tools/list', params: {} } }), /protocol version/i);
  assert.equal(unsupportedCalls, 1);

  let mismatchedCalls = 0;
  const mismatched = setup({ sendHttp: async (_server, request) => {
    mismatchedCalls += 1;
    if (request.method === 'notifications/initialized') return { status: 202, messages: [], sessionId: 'session-1' };
    return { status: 200, messages: [{ jsonrpc: '2.0', id: request.method === 'initialize' ? request.id : 999,
      result: request.method === 'initialize' ? { protocolVersion: '2026-07-28' } : { tools: [] } }],
    ...(request.method === 'initialize' ? { sessionId: 'session-1' } : {}) };
  } });
  await assert.rejects(mismatched.transport({ server, request: { jsonrpc: '2.0', id: 42, method: 'tools/list', params: {} } }), /response|id/i);
  assert.equal(mismatchedCalls, 3);
});

test('does not start any HTTP request after cancellation and validates endpoint transport before I/O', async () => {
  const { transport, calls } = setup();
  const controller = new AbortController(); controller.abort();
  await assert.rejects(transport({ server, signal: controller.signal,
    request: { jsonrpc: '2.0', id: 42, method: 'tools/list', params: {} } }), /abort|cancel/i);
  await assert.rejects(transport({ server: { ...server, endpoint: 'http://external.example.test/mcp' },
    request: { jsonrpc: '2.0', id: 42, method: 'tools/list', params: {} } }));
  assert.equal(calls.length, 0);
});

test('connects tool discovery and approved calls through Application, MCP initialization, and the fetch port', async () => {
  const requests = [];
  let nextId = 700;
  const httpPort = createMcpHttpFetchPort({ fetchImpl: async (_url, options) => {
    if (options.method === 'DELETE') return new Response(null, { status: 405 });
    const request = JSON.parse(options.body);
    requests.push({ request, headers: options.headers });
    if (request.method === 'notifications/initialized') return new Response(null, { status: 202,
      headers: { 'mcp-session-id': 'session-1' } });
    const result = request.method === 'initialize'
      ? { protocolVersion: '2026-07-28', capabilities: { tools: {} }, serverInfo: { name: 'Fixture', version: '1' } }
      : request.method === 'tools/list'
        ? { tools: [{ name: 'echo', inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } }] }
        : { content: [{ type: 'text', text: request.params.arguments.text }] };
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: request.id, result }), { status: 200,
      headers: { 'content-type': 'application/json', 'mcp-session-id': 'session-1' } });
  } });
  const transport = createMcpStreamableHttpTransport({ sendHttp: httpPort, createRequestId: () => ++nextId });
  const application = createMcpServerApplication({
    getConfiguration: async () => ({ mcp_servers: [server] }), saveConfiguration: async () => {},
    createRequestId: () => ++nextId,
    sendRequest: (target, request, { signal, transportContext } = {}) => transport({ server: target, request, signal, transportContext }),
    finishTransport: (target, transportContext) => transport.closeSession({ server: target, transportContext }),
  });
  assert.deepEqual((await application.discoverTools('remote')).map((tool) => tool.name), ['echo']);
  assert.deepEqual(await application.callTool('remote', 'echo', { text: 'synthetic HTTP result' }),
    { content: [{ type: 'text', text: 'synthetic HTTP result' }] });
  assert.equal(requests.filter(({ request }) => request.method === 'tools/call').length, 1);
  assert.ok(requests.filter(({ request }) => request.method === 'tools/list').every(({ headers }) =>
    headers['Mcp-Session-Id'] === 'session-1' && headers['MCP-Protocol-Version'] === '2026-07-28'));
});
