import { randomBytes } from 'node:crypto';
import { appendFile, mkdir } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMcpStreamableHttpTransport } from '../src/application/mcp-http-transport.js';
import { createMcpServerApplication } from '../src/application/mcp-server-application.js';
import { expandMcpResourceTemplate } from '../src/application/mcp-resource-application.js';
import { createMcpHttpFetchPort } from '../src/platform/mcp-http-fetch-port.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDirectory = path.join(root, 'tests-node', 'evidence');
const activeSessions = new Set();
const requests = [];
let server;
let serverClosed = false;
let response;
let failure;

try {
  server = http.createServer(async (request, res) => {
    let raw = '';
    for await (const chunk of request) raw += chunk;
    if (request.method === 'DELETE') {
      const sessionId = request.headers['mcp-session-id'];
      if (request.headers['mcp-protocol-version'] !== '2026-07-28' || !activeSessions.delete(sessionId)) {
        res.writeHead(404).end(); return;
      }
      requests.push({ method: 'DELETE', sessionId });
      res.writeHead(204).end(); return;
    }
    let message;
    try { message = JSON.parse(raw); } catch { res.writeHead(400).end(); return; }
    requests.push({ method: message.method, sessionId: request.headers['mcp-session-id'] ?? null,
      protocolVersion: request.headers['mcp-protocol-version'] ?? null });
    if (message.method === 'initialize') {
      const sessionId = `session-${randomBytes(8).toString('hex')}`;
      activeSessions.add(sessionId);
      res.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': sessionId });
      res.end(JSON.stringify({ jsonrpc: '2.0', id: message.id, result: {
        protocolVersion: '2026-07-28', capabilities: { tools: {} }, serverInfo: { name: 'Loopback Fixture', version: '1' },
      } }));
      return;
    }
    if (!request.headers['mcp-session-id'] || !activeSessions.has(request.headers['mcp-session-id'])
        || request.headers['mcp-protocol-version'] !== '2026-07-28') { res.writeHead(404).end(); return; }
    if (message.method === 'notifications/initialized') { res.writeHead(202).end(); return; }
    if (message.method === 'tools/list') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id: message.id, result: { tools: [
        { name: 'echo', inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } },
      ] } }));
      return;
    }
    if (message.method === 'prompts/list') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id: message.id, result: { prompts: [
        { name: 'greeting', title: 'Greeting', arguments: [{ name: 'topic', required: true }] },
      ] } }));
      return;
    }
    if (message.method === 'prompts/get') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id: message.id, result: { messages: [
        { role: 'assistant', content: { type: 'text', text: `Loopback prompt text: ${message.params.arguments.topic}` } },
      ] } }));
      return;
    }
    if (message.method === 'resources/list') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id: message.id, result: { resources: [
        { name: 'Guide', title: 'Loopback guide', uri: 'ataraxia://fixture/guide', mimeType: 'text/plain' },
      ] } }));
      return;
    }
    if (message.method === 'resources/templates/list') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id: message.id, result: { resourceTemplates: [
        { name: 'Project file', uriTemplate: 'ataraxia://fixture/project/{project}/file/{name}', mimeType: 'text/plain' },
      ] } }));
      return;
    }
    if (message.method === 'resources/read') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id: message.id, result: { contents: [
        { uri: message.params.uri, text: `Loopback resource text: ${message.params.uri}` },
      ] } }));
      return;
    }
    if (message.method === 'tools/call' && message.params.name === 'echo') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id: message.id, result: { content: [
        { type: 'text', text: message.params.arguments.text },
      ] } }));
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Loopback fixture did not bind a TCP port.');

  let nextId = 1_200_000_000;
  const target = { id: 'loopback_fixture', name: 'Loopback MCP', enabled: true, transport: 'streamable-http',
    endpoint: `http://127.0.0.1:${address.port}/mcp` };
  const transport = createMcpStreamableHttpTransport({ sendHttp: createMcpHttpFetchPort(),
    createRequestId: () => ++nextId });
  const application = createMcpServerApplication({ getConfiguration: async () => ({ mcp_servers: [target] }),
    saveConfiguration: async () => {}, createRequestId: () => ++nextId,
    sendRequest: (serverTarget, message, { signal, transportContext } = {}) => transport({
      server: serverTarget, request: message, signal, transportContext,
    }),
    finishTransport: (serverTarget, transportContext) => transport.closeSession({
      server: serverTarget, transportContext,
    }),
  });
  const tools = await application.discoverTools(target.id);
  const call = await application.callTool(target.id, 'echo', { text: 'loopback MCP response' });
  const resources = await application.discoverResources(target.id);
  const resource = await application.readResource(target.id, resources.resources[0]);
  const expanded = expandMcpResourceTemplate(resources.templates[0], { project: '日本語', name: 'notes & plans.md' });
  const templateResource = await application.readResource(target.id, expanded);
  const prompts = await application.discoverPrompts(target.id);
  const prompt = await application.getPrompt(target.id, 'greeting', { topic: 'cross-platform' });
  response = { listedTools: tools.map(({ name }) => name), toolCallText: call.content?.[0]?.text,
    listedResources: resources.resources.map(({ uri }) => uri), listedTemplates: resources.templates.map(({ uriTemplate }) => uriTemplate),
    resourceText: resource.text, expandedTemplateUri: expanded.uri, templateText: templateResource.text,
    listedPrompts: prompts.map(({ name }) => name), promptText: prompt.text };
  if (response.listedTools[0] !== 'echo' || response.toolCallText !== 'loopback MCP response'
      || response.listedResources[0] !== 'ataraxia://fixture/guide'
      || response.resourceText !== 'Loopback resource text: ataraxia://fixture/guide'
      || response.templateText !== `Loopback resource text: ${expanded.uri}`
      || response.listedPrompts[0] !== 'greeting' || response.promptText !== 'assistant: Loopback prompt text: cross-platform'
      || activeSessions.size !== 0 || requests.filter(({ method }) => method === 'DELETE').length !== 7) {
    throw new Error('Loopback MCP list/call/session cleanup did not match expected results.');
  }
} catch (error) {
  failure = error;
} finally {
  if (server?.listening) {
    await new Promise((resolve) => server.close(() => resolve()));
    serverClosed = true;
  }
  if (activeSessions.size) failure ??= new Error(`Loopback fixture retained ${activeSessions.size} MCP session(s).`);
}

await mkdir(evidenceDirectory, { recursive: true });
const evidencePath = path.join(evidenceDirectory,
  `mcp-http-loopback-smoke-${new Date().toISOString().replaceAll(':', '-')}-${randomBytes(6).toString('hex')}.json`);
const evidence = { schemaVersion: 1, generatedAt: new Date().toISOString(), passed: !failure && serverClosed,
  runtime: { platform: process.platform, node: process.versions.node },
  transport: 'MCP Streamable HTTP over IPv4 loopback; real Node HTTP server and fetch',
  observed: { ...response, methods: requests.map(({ method }) => method),
    sessionCount: new Set(requests.map(({ sessionId }) => sessionId).filter(Boolean)).size,
    sessionCleanupRequests: requests.filter(({ method }) => method === 'DELETE').length,
    remainingSessions: activeSessions.size, listenerClosed: serverClosed },
  failure: failure ? { name: failure.name, message: failure.message } : null };
await appendFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
if (failure || !evidence.passed) {
  console.error(failure ?? new Error('Loopback MCP smoke failed.'));
  process.exitCode = 1;
} else console.log(`PASS: ${JSON.stringify(evidence)}\nEvidence: ${evidencePath}`);
