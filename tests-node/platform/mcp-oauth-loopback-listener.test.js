import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createMcpOAuthLoopbackListener } from '../../src/platform/mcp-oauth-loopback-listener.js';

function fakeHttpServerFactory() {
  let requestHandler;
  const server = new EventEmitter();
  server.listening = false;
  server.listen = (port, host) => {
    assert.equal(port, 0);
    assert.equal(host, '127.0.0.1');
    server.listening = true;
    queueMicrotask(() => server.emit('listening'));
  };
  server.address = () => ({ address: '127.0.0.1', family: 'IPv4', port: 43210 });
  server.close = (callback) => { server.listening = false; queueMicrotask(callback); };
  const factory = (_options, handler) => { requestHandler = handler; return server; };
  factory.send = (url, method = 'GET') => {
    const response = { headers: {}, status: 0, body: '', setHeader(name, value) { this.headers[name] = value; },
      writeHead(status, headers = {}) { this.status = status; Object.assign(this.headers, headers); }, end(body) { this.body = body ?? ''; } };
    requestHandler({ method, url }, response);
    return response;
  };
  return { factory, server };
}

test('binds an explicit IPv4 loopback route, delivers one callback and rejects replays', async () => {
  const { factory, server } = fakeHttpServerFactory();
  const listener = createMcpOAuthLoopbackListener({ createHttpServer: factory, createListenerId: () => 'listener-test' });
  const binding = await listener.start({ serverId: 'oauth', host: '127.0.0.1', path: '/oauth/callback', lifetimeMs: 30_000 });
  assert.equal(binding.redirectUri, 'http://127.0.0.1:43210/oauth/callback');
  const pending = listener.wait(binding.handle, { timeoutMs: 1000 });
  const response = factory.send('/oauth/callback?code=synthetic&state=synthetic-state');
  assert.equal(response.status, 200);
  assert.equal(response.headers['Cache-Control'], 'no-store');
  assert.equal(await pending, `${binding.redirectUri}?code=synthetic&state=synthetic-state`);
  assert.equal(factory.send('/oauth/callback?code=replay').status, 410);
  assert.equal(factory.send('/other?code=x').status, 404);
  await listener.stop(binding.handle);
  assert.equal(server.listening, false);
  assert.equal(listener.getActiveCount(), 0);
});

test('rejects unsupported bind addresses and aborts a pending wait when stopped', async () => {
  const { factory } = fakeHttpServerFactory();
  const listener = createMcpOAuthLoopbackListener({ createHttpServer: factory, createListenerId: () => 'listener-test' });
  await assert.rejects(listener.start({ serverId: 'oauth', host: '0.0.0.0', path: '/oauth/callback', lifetimeMs: 30_000 }));
  const binding = await listener.start({ serverId: 'oauth', host: '127.0.0.1', path: '/oauth/callback', lifetimeMs: 30_000 });
  const waiting = listener.wait(binding.handle, { timeoutMs: 1000 });
  await listener.stop(binding.handle);
  await assert.rejects(waiting, { name: 'AbortError' });
});
