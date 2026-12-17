import { randomBytes } from 'node:crypto';
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMcpStdioTransport } from '../src/application/mcp-stdio-transport.js';
import { createMcpServerApplication } from '../src/application/mcp-server-application.js';
import { createMcpStdioProcessPort } from '../src/platform/mcp-stdio-process-port.js';
import { createNodeCommandRegexMatcher } from '../src/platform/node-command-regex-matcher.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixtureDirectory = path.join(root, 'tests-node', 'fixtures');
const fixtureName = 'mcp-stdio-fixture.js';
const commandSettings = { allowed_commands: [{ id: 'synthetic_mcp', executable: process.execPath,
  arguments_regex: `^${fixtureName.replaceAll('.', '\\.')}\$`, timeout_seconds: 20 }] };
const observedSessions = [];
let stoppedSessions = 0;
const cancellation = new AbortController();
let cancellationRequestedDuringCall = false;
const nativePort = createMcpStdioProcessPort();
const processPort = {
  start: async (...args) => { const session = await nativePort.start(...args); observedSessions.push(session); return session; },
  writeLine: async (...args) => {
    await nativePort.writeLine(...args);
    const request = JSON.parse(args[1]);
    if (request.method === 'tools/call' && request.params?.arguments?.value === 'wait-for-cancel') {
      cancellationRequestedDuringCall = true;
      setImmediate(() => cancellation.abort());
    }
  },
  readLine: (...args) => nativePort.readLine(...args),
  stop: async (session) => { await nativePort.stop(session); stoppedSessions += 1; },
};
let nextRequestId = 900_000_000;
const transport = createMcpStdioTransport({ commandSettings, processPort, workingDirectory: fixtureDirectory,
  pathApi: path, testCommandRegex: createNodeCommandRegexMatcher(),
  readEnvironment: (name) => process.env[name], createRequestId: () => ++nextRequestId });
const syntheticServer = { id: 'synthetic-mcp', name: '合成MCP', endpoint: '', enabled: true,
  transport: 'stdio', command_id: 'synthetic_mcp', arguments: [fixtureName], environment_variable_names: [] };
const application = createMcpServerApplication({
  getConfiguration: async () => ({ mcp_servers: [syntheticServer] }),
  saveConfiguration: async () => {},
  sendRequest: (server, request, { signal } = {}) => transport({ server, request, signal }),
  createRequestId: () => ++nextRequestId,
});

let passed = false;
let response;
let cancelled = false;
try {
  const tools = await application.discoverTools('synthetic-mcp');
  const call = await application.callTool('synthetic-mcp', 'echo', { value: 'synthetic MCP response' });
  response = { listed: tools.map((tool) => tool.name), called: call.content?.[0]?.text };
  passed = response.listed?.[0] === 'echo' && response.called === 'synthetic MCP response';
  if (!passed) throw new Error('Synthetic MCP responses did not match the expected tool catalog and result.');
  try {
    await transport({ server: syntheticServer, signal: cancellation.signal, request: {
      jsonrpc: '2.0', id: ++nextRequestId, method: 'tools/call',
      params: { name: 'echo', arguments: { value: 'wait-for-cancel' } },
    } });
  } catch (error) {
    if (error.name !== 'AbortError') throw error;
    cancelled = cancellationRequestedDuringCall && cancellation.signal.aborted;
  }
  if (!cancelled) throw new Error('In-flight MCP cancellation did not reject with AbortError.');
} finally {
  for (const session of observedSessions) {
    if (session.child.exitCode === null && session.child.signalCode === null) await nativePort.stop(session);
  }
}

const evidence = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  passed: passed && cancelled && observedSessions.length === 4 && stoppedSessions === observedSessions.length
    && observedSessions.every((session) => session.child.exitCode !== null || session.child.signalCode !== null),
  runtime: { platform: process.platform, node: process.versions.node },
  transport: 'stdio JSON-RPC 2.0; no external network',
  observed: { toolsListed: response.listed, toolCallResult: response.called,
    applicationCalledTool: passed, inFlightCallCancelled: cancelled, childProcessCount: observedSessions.length,
    stoppedProcessCount: stoppedSessions,
    childProcessesExited: observedSessions.every((session) => session.child.exitCode !== null || session.child.signalCode !== null) },
};
const evidenceDirectory = path.join(root, 'tests-node', 'evidence');
await mkdir(evidenceDirectory, { recursive: true });
const evidencePath = path.join(evidenceDirectory, `mcp-stdio-smoke-${new Date().toISOString().replaceAll(':', '-')}-${randomBytes(8).toString('hex')}.json`);
await appendFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
if (!evidence.passed) throw new Error(`MCP stdio application smoke did not complete and stop every synthetic child process. Evidence: ${evidencePath}`);
process.stdout.write(`PASS: MCP stdio application allowlist, tools/list, schema validation, tools/call, and process cleanup.\nEvidence: ${evidencePath}\n`);
