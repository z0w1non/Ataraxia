import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createAgentPermissionApplication } from '../../src/application/agent-permission-application.js';
import { createAgentExternalOperationApplication } from '../../src/application/agent-external-operation-application.js';
import { createAgentMcpOperationApplication } from '../../src/application/agent-mcp-operation-application.js';
import { createMcpServerApplication } from '../../src/application/mcp-server-application.js';

const hashText = value => createHash('sha256').update(value).digest('hex');
const context = { project: 'p', session: 's', requestId: 'r' };
const endpoint = 'https://example.test/api';
function fixture(decisions = {}) {
  const calls = [];
  const permissions = createAgentPermissionApplication({
    loadPolicies: async () => [{ rules: Object.entries(decisions).map(([operation, decision]) => ({ operation, decision })) }],
    now: Date.now, createId: () => 'id', hashText, audit: async () => {},
  });
  const gateway = createAgentExternalOperationApplication({ permissions, hashText,
    resolve: async ({ server }) => ({ transport: server === 'local' ? 'stdio' : 'http',
      ...(server !== 'local' ? { endpoint } : {}), dataType: 'document' }),
    dispatch: async request => { calls.push(request); return 'ok'; },
  });
  return { gateway, calls };
}

test('external calls require both the operation and the related network permission', async () => {
  const { gateway, calls } = fixture({ 'api.call': 'allow', 'network.send': 'deny' });
  await assert.rejects(gateway.execute(context, { kind: 'api', server: 'srv', tool: 'tool', payload: { text: 'hello' } }),
    { code: 'AGENT_PERMISSION_DENIED' });
  assert.equal(calls.length, 0);
});

test('MCP HTTP binds the payload and destination to both permission checks', async () => {
  const { gateway, calls } = fixture({ 'mcp.invoke': 'allow', 'network.send': 'allow' });
  assert.equal(await gateway.execute(context, { kind: 'mcp', server: 'srv', tool: 'tool', payload: { text: 'hello' } }), 'ok');
  assert.equal(calls[0].endpoint, endpoint);
  assert.deepEqual(calls[0].payload, { text: 'hello' });
  assert.ok(calls[0].signal instanceof AbortSignal);
});

test('local MCP and fetch have distinct permissions; unknown routes fail closed', async () => {
  const { gateway, calls } = fixture({ 'mcp.invoke': 'allow', 'network.fetch': 'allow', 'process.start': 'allow', 'process.stop': 'allow' });
  await gateway.execute(context, { kind: 'mcp', server: 'local', tool: 'tool', payload: {} });
  await gateway.execute(context, { kind: 'fetch', server: 'srv' });
  await assert.rejects(gateway.execute(context, { kind: 'unknown', server: 'srv' }));
  assert.equal(calls.length, 2);
});

test('aborted requests cannot dispatch', async () => {
  const { gateway, calls } = fixture({ 'network.fetch': 'allow' });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(gateway.execute(context, { kind: 'fetch', server: 'srv' }, { signal: controller.signal }));
  assert.equal(calls.length, 0);
});

test('a confirmation is required for the exact payload before any dispatch', async () => {
  const { gateway, calls } = fixture({ 'mcp.invoke': 'confirm', 'network.send': 'allow' });
  await assert.rejects(gateway.execute(context, { kind: 'mcp', server: 'srv', tool: 'tool', payload: { text: 'one' } }),
    { code: 'AGENT_PERMISSION_CONFIRM' });
  assert.equal(calls.length, 0);
});

test('a missing transport declaration cannot silently become a local MCP call', async () => {
  let dispatched = false;
  const permissions = createAgentPermissionApplication({ loadPolicies: async () => [{ rules: [
    { operation: 'mcp.invoke', decision: 'allow' },
  ] }], now: Date.now, createId: () => 'id', hashText, audit: async () => {} });
  const gateway = createAgentExternalOperationApplication({ permissions, hashText, resolve: async () => ({}),
    dispatch: async () => { dispatched = true; } });
  await assert.rejects(gateway.execute(context, { kind: 'mcp', server: 'srv', tool: 'tool', payload: {} }));
  assert.equal(dispatched, false);
});

test('MCP configuration changes between approval and transport are rejected', async () => {
  const server = { id: 'srv', name: 'Server', endpoint, enabled: true, transport: 'streamable-http' };
  let dispatched = false;
  const mcp = createMcpServerApplication({ getConfiguration: async () => ({ mcp_servers: [{ ...server, endpoint: 'https://other.test/api' }] }),
    saveConfiguration: async () => {}, sendRequest: async () => { dispatched = true; }, createRequestId: () => 1 });
  await assert.rejects(mcp.callTool('srv', 'tool', {}, { expectedServer: server }));
  assert.equal(dispatched, false);
});

test('MCP adapter passes the resolved server snapshot to the existing tool service', async () => {
  const server = { id: 'srv', name: 'Server', endpoint, enabled: true, transport: 'streamable-http' };
  let invocation;
  const permissions = createAgentPermissionApplication({ loadPolicies: async () => [{ rules: [
    { operation: 'mcp.invoke', decision: 'allow' }, { operation: 'network.send', decision: 'allow' },
  ] }], now: Date.now, createId: () => 'id', hashText, audit: async () => {} });
  const adapter = createAgentMcpOperationApplication({ permissions, hashText, mcp: {
    listServers: async () => [server], callTool: async (...args) => { invocation = args; return 'ok'; },
  } });
  assert.equal(await adapter.execute(context, { server: 'srv', tool: 'tool', payload: {} }), 'ok');
  assert.deepEqual(invocation[3].expectedServer, server);
});

test('agent MCP calls cannot launch an unconfined stdio server', async () => {
  const permissions = createAgentPermissionApplication({ loadPolicies: async () => [{ rules: [
    ...['mcp.invoke', 'process.start', 'process.stop'].map(operation => ({ operation, decision: 'allow' })),
  ] }], now: Date.now, createId: () => 'id', hashText, audit: async () => {} });
  let called = false;
  const adapter = createAgentMcpOperationApplication({ permissions, hashText, mcp: {
    listServers: async () => [{ id: 'local', enabled: true, transport: 'stdio' }],
    callTool: async () => { called = true; },
  } });
  await assert.rejects(adapter.execute(context, { server: 'local', tool: 'tool', payload: {} }));
  assert.equal(called, false);
});
