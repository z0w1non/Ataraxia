import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { createMcpStdioTransport } from '../../src/application/mcp-stdio-transport.js';

const commandSettings = { allowed_commands: [{ id: 'mcp_worker', executable: 'node', arguments_regex: '^server\\.js$', timeout_seconds: 20 }] };
const testCommandRegex = (pattern, input) => new RegExp(pattern).test(input);
const server = { id: 'stdio-tools', name: 'Tools', endpoint: '', enabled: true, transport: 'stdio', command_id: 'mcp_worker',
  arguments: ['server.js'], environment_variable_names: ['MCP_TOKEN'] };

function setup(reads, updates = {}) {
  const state = { starts: 0, stops: 0, lines: [], startInput: null };
  const processPort = {
    async start(command, workingDirectory, environment) { state.starts += 1; state.startInput = { command, workingDirectory, environment }; return { id: 'child' }; },
    async writeLine(session, line) { assert.equal(session.id, 'child'); state.lines.push(line); },
    async readLine(session, maxBytes, timeoutSeconds, signal) {
      assert.equal(session.id, 'child'); assert.equal(maxBytes, 1_048_576); assert.equal(timeoutSeconds, 20);
      if (signal?.aborted) throw Object.assign(new Error('cancelled'), { name: 'AbortError' });
      return reads.shift() ?? null;
    },
    async stop(session) { assert.equal(session.id, 'child'); state.stops += 1; },
  };
  const transport = createMcpStdioTransport({ commandSettings, processPort, workingDirectory: path.resolve(os.tmpdir(), 'mcp-project'),
    pathApi: path, testCommandRegex,
    readEnvironment: (name) => name === 'MCP_TOKEN' ? 'secret-from-parent' : undefined,
    createRequestId: (() => { let id = 900_000_000; return () => ++id; })(), ...updates });
  return { transport, state };
}

test('validates an absolute stdio working directory using the injected platform grammar', () => {
  const processPort = { start() {}, writeLine() {}, readLine() {}, stop() {} };
  assert.throws(() => createMcpStdioTransport({ commandSettings, processPort, workingDirectory: 'C:\\mcp\\project',
    pathApi: { isAbsolute: (value) => value.startsWith('/') }, testCommandRegex, readEnvironment() {}, createRequestId() { return 1; } }),
  /absolute working directory/u);
  assert.doesNotThrow(() => createMcpStdioTransport({ commandSettings, processPort, workingDirectory: 'C:\\mcp\\project',
    pathApi: { isAbsolute: (value) => value.startsWith('C:\\') }, testCommandRegex, readEnvironment() {}, createRequestId() { return 1; } }));
});

test('starts only an allowlisted command, initializes MCP, sends one request, and stops the process', async () => {
  const { transport, state } = setup([
    JSON.stringify({ jsonrpc: '2.0', id: 900_000_001, result: { protocolVersion: '2026-07-28', capabilities: {}, serverInfo: { name: 'Fixture', version: '1' } } }),
    JSON.stringify({ jsonrpc: '2.0', method: 'notifications/progress', params: {} }),
    JSON.stringify({ jsonrpc: '2.0', id: 7, result: { tools: [] } }),
  ]);
  const result = await transport({ server, request: { jsonrpc: '2.0', id: 7, method: 'tools/list', params: {} } });
  assert.deepEqual(result, { jsonrpc: '2.0', id: 7, result: { tools: [] } });
  assert.equal(state.starts, 1);
  assert.equal(state.stops, 1);
  assert.deepEqual(state.startInput.command, { id: 'mcp_worker', executable: 'node', arguments: ['server.js'], timeout_seconds: 20 });
  assert.equal(state.startInput.environment.MCP_TOKEN, 'secret-from-parent');
  assert.equal(Object.keys(state.startInput.environment).length, 1);
  const initialize = JSON.parse(state.lines[0]);
  assert.equal(initialize.method, 'initialize');
  assert.equal(initialize.params._meta['io.modelcontextprotocol/protocolVersion'], '2026-07-28');
  assert.equal(JSON.parse(state.lines[1]).method, 'notifications/initialized');
  assert.equal(JSON.parse(state.lines[2]).method, 'tools/list');
});

test('rejects disabled, unallowlisted, policy-mismatched, or unconfigured secret servers before process startup', async () => {
  for (const [serverValue, environmentValue] of [
    [{ ...server, enabled: false }, 'secret-from-parent'],
    [{ ...server, command_id: 'missing' }, 'secret-from-parent'],
    [{ ...server, arguments: ['other.js'] }, 'secret-from-parent'],
    [server, undefined],
  ]) {
    const { transport, state } = setup([], { readEnvironment: () => environmentValue });
    await assert.rejects(transport({ server: serverValue, request: { jsonrpc: '2.0', id: 7, method: 'tools/list', params: {} } }));
    assert.equal(state.starts, 0);
    assert.equal(state.stops, 0);
    assert.deepEqual(state.lines, []);
  }
});

test('stops after a mismatched response, unsupported negotiation, oversized request, or cancellation', async () => {
  const mismatched = setup([JSON.stringify({ jsonrpc: '2.0', id: 44, result: {} })]);
  await assert.rejects(mismatched.transport({ server, request: { jsonrpc: '2.0', id: 7, method: 'tools/list', params: {} } }), /mismatched/i);
  assert.equal(mismatched.state.stops, 1);

  const unsupported = setup([JSON.stringify({ jsonrpc: '2.0', id: 900_000_001, result: { protocolVersion: 'unsupported' } })]);
  await assert.rejects(unsupported.transport({ server, request: { jsonrpc: '2.0', id: 7, method: 'tools/list', params: {} } }), /protocol version/i);
  assert.equal(unsupported.state.stops, 1);

  const oversized = setup([]);
  await assert.rejects(oversized.transport({ server, request: { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { payload: 'x'.repeat(1_048_600) } } }), /1 MiB/i);
  assert.equal(oversized.state.starts, 0);

  const cancelled = setup([]);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(cancelled.transport({ server, signal: controller.signal,
    request: { jsonrpc: '2.0', id: 7, method: 'tools/list', params: {} } }), /cancel/i);
  assert.equal(cancelled.state.starts, 0);
});

test('MCP起動中に取消された場合は起動済みプロセスを停止し要求を送信しない', async () => {
  const controller = new AbortController();
  let writes = 0;
  let stops = 0;
  const processPort = {
    async start() { controller.abort(); return {}; },
    async writeLine() { writes++; },
    async readLine() { throw new Error('unexpected read'); },
    async stop() { stops++; },
  };
  const { transport } = setup([], { processPort });
  await assert.rejects(transport({ server, signal: controller.signal,
    request: { jsonrpc: '2.0', id: 7, method: 'tools/list', params: {} } }), { name: 'AbortError' });
  assert.equal(writes, 0);
  assert.equal(stops, 1);
});

test('MCP初期化応答と同時に取消された場合は後続通知と要求を送信しない', async () => {
  const controller = new AbortController();
  const writes = [];
  let stops = 0;
  const processPort = {
    async start() { return {}; },
    async writeLine(_session, line) { writes.push(JSON.parse(line).method); },
    async readLine() {
      controller.abort();
      return JSON.stringify({ jsonrpc: '2.0', id: 900_000_001, result: { protocolVersion: '2026-07-28' } });
    },
    async stop() { stops++; },
  };
  const { transport } = setup([], { processPort });
  await assert.rejects(transport({ server, signal: controller.signal,
    request: { jsonrpc: '2.0', id: 7, method: 'tools/list', params: {} } }), { name: 'AbortError' });
  assert.deepEqual(writes, ['initialize']);
  assert.equal(stops, 1);
});

test('MCP全体の期限は通知で延長せず、取消を伝播してプロセスを停止する', async () => {
  let expire;
  let cancelledTimer = 0;
  let stopped = 0;
  let reads = 0;
  const processPort = {
    async start() { return {}; },
    async writeLine() {},
    async readLine(_session, _maximum, _seconds, signal) {
      reads++;
      if (reads === 1) return JSON.stringify({ jsonrpc: '2.0', method: 'notifications/progress' });
      expire();
      assert.equal(signal.aborted, true);
      throw Object.assign(new Error('cancelled'), { name: 'AbortError' });
    },
    async stop() { stopped++; },
  };
  const { transport } = setup([], { processPort, scheduleDeadline(callback, milliseconds) {
    assert.equal(milliseconds, 20_000);
    expire = callback;
    return () => { cancelledTimer++; };
  } });
  await assert.rejects(transport({ server, request: { jsonrpc: '2.0', id: 7, method: 'tools/list', params: {} } }),
    { code: 'MCP_STDIO_TIMEOUT' });
  assert.equal(reads, 2);
  assert.equal(stopped, 1);
  assert.equal(cancelledTimer, 1);
});
