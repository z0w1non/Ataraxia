import test from 'node:test';
import assert from 'node:assert/strict';
import { createMcpHttpFetchPort } from '../../src/platform/mcp-http-fetch-port.js';

const server = { id: 'remote', name: 'Remote', endpoint: 'https://mcp.example.test/mcp', enabled: true,
  transport: 'streamable-http', command_id: '', arguments: [], oauth_client_id: '' };
const request = { jsonrpc: '2.0', id: 5, method: 'tools/list', params: {} };

test('sends bounded JSON-RPC POST with session/protocol headers and accepts JSON responses', async () => {
  let observed;
  const port = createMcpHttpFetchPort({ fetchImpl: async (url, options) => {
    observed = { url, options };
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: 5, result: { tools: [] } }), {
      status: 200, headers: { 'content-type': 'application/json', 'mcp-session-id': 'session-1' },
    });
  } });
  const response = await port(server, request, { sessionId: 'session-1', protocolVersion: '2026-07-28' });
  assert.equal(observed.url, server.endpoint);
  assert.equal(observed.options.method, 'POST');
  assert.equal(observed.options.redirect, 'manual');
  assert.equal(observed.options.headers['Mcp-Session-Id'], 'session-1');
  assert.equal(observed.options.headers['MCP-Protocol-Version'], '2026-07-28');
  assert.deepEqual(JSON.parse(observed.options.body), request);
  assert.deepEqual(response.messages[0], { jsonrpc: '2.0', id: 5, result: { tools: [] } });
});

test('sends an optional bearer token only in the Authorization header', async () => {
  let observed;
  const token = 'SYNTHETIC-SECRET-TOKEN';
  const port = createMcpHttpFetchPort({ fetchImpl: async (_url, options) => {
    observed = options;
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: 5, result: {} }), {
      status: 200, headers: { 'content-type': 'application/json' },
    });
  } });
  await port(server, request, { bearerToken: token });
  assert.equal(observed.headers.Authorization, `Bearer ${token}`);
  assert.equal(observed.body.includes(token), false);
  assert.equal(JSON.stringify({ ...observed, headers: {} }).includes(token), false);
  await port(server, request);
  assert.equal(Object.hasOwn(observed.headers, 'Authorization'), false);
});

test('parses bounded SSE JSON-RPC messages and accepts a notification with HTTP 202', async () => {
  const port = createMcpHttpFetchPort({ fetchImpl: async (_url, options) => {
    if (JSON.parse(options.body).method === 'notifications/initialized') return new Response(null, { status: 202 });
    return new Response(': keepalive\n\nevent: message\ndata: {"jsonrpc":"2.0","method":"notifications/progress"}\n\nevent: message\ndata: {"jsonrpc":"2.0","id":5,"result":{"tools":[]}}\n\n', {
      status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8' },
    });
  } });
  const response = await port(server, request);
  assert.equal(response.messages.length, 2);
  assert.equal(response.messages[1].id, 5);
  const notification = await port(server, { jsonrpc: '2.0', method: 'notifications/initialized' }, { notification: true });
  assert.deepEqual(notification.messages, []);
  assert.equal(notification.status, 202);
});

test('rejects redirects, unexpected content types, oversized bodies, and non-loopback HTTP before accepting data', async () => {
  let fetches = 0;
  const redirect = createMcpHttpFetchPort({ fetchImpl: async () => { fetches += 1; return new Response('', { status: 302, headers: { location: 'https://elsewhere.test/' } }); } });
  await assert.rejects(redirect(server, request), /redirect/i);
  const mime = createMcpHttpFetchPort({ fetchImpl: async () => { fetches += 1; return new Response('<html/>', { status: 200, headers: { 'content-type': 'text/html' } }); } });
  await assert.rejects(mime(server, request), /content type/i);
  const large = createMcpHttpFetchPort({ maxResponseBytes: 32, fetchImpl: async () => {
    fetches += 1; return new Response('x'.repeat(128), { status: 200, headers: { 'content-type': 'application/json' } });
  } });
  await assert.rejects(large(server, request), /size limit/i);
  const external = createMcpHttpFetchPort({ fetchImpl: async () => { fetches += 1; return new Response('{}'); } });
  await assert.rejects(external({ ...server, endpoint: 'http://external.example.test/mcp' }, request));
  assert.equal(fetches, 3);
});

test('rejects invalid sessions, notification IDs, request size, and a pre-aborted operation before fetch', async () => {
  let fetches = 0;
  const port = createMcpHttpFetchPort({ maxRequestBytes: 32, fetchImpl: async () => { fetches += 1; return new Response('{}'); } });
  await assert.rejects(port(server, request, { sessionId: 'bad\r\nsession' }));
  await assert.rejects(port(server, request, { notification: true }));
  await assert.rejects(port(server, { ...request, params: { text: 'x'.repeat(100) } }));
  const controller = new AbortController(); controller.abort();
  await assert.rejects(port(server, request, { signal: controller.signal }));
  assert.equal(fetches, 0);
});

test('terminates a session with the negotiated headers and rejects redirects', async () => {
  let observed;
  const port = createMcpHttpFetchPort({ fetchImpl: async (_url, options) => {
    observed = options;
    return new Response(null, { status: 405 });
  } });
  const result = await port(server, undefined, { sessionId: 'session-1', protocolVersion: '2026-07-28', terminateSession: true });
  assert.equal(observed.method, 'DELETE');
  assert.equal(observed.redirect, 'manual');
  assert.equal(observed.headers['Mcp-Session-Id'], 'session-1');
  assert.equal(observed.headers['MCP-Protocol-Version'], '2026-07-28');
  assert.equal(result.status, 405);

  const redirect = createMcpHttpFetchPort({ fetchImpl: async () => new Response(null, { status: 302 }) });
  await assert.rejects(redirect(server, undefined, { sessionId: 'session-1', protocolVersion: '2026-07-28', terminateSession: true }), /status 302/i);
});
