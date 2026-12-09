import test from 'node:test';
import assert from 'node:assert/strict';
import { createOpenApiHttpPort } from '../../src/platform/openapi-http-port.js';

function response(status, body, contentType = 'application/json') {
  const bytes = new TextEncoder().encode(body);
  return { status, headers: new Headers({ 'content-type': contentType }), body: new ReadableStream({
    start(controller) { controller.enqueue(bytes); controller.close(); },
  }) };
}

test('fetches only the registered specification URL with bounded response and no redirect following', async () => {
  const calls = [];
  const port = createOpenApiHttpPort({ fetchImpl: async (...args) => { calls.push(args); return response(200, '{}'); } });
  const result = await port.getSpecification({ spec_url: 'https://api.example.test/openapi.json' }, { timeoutMs: 2345, maxResponseBytes: 128 });
  assert.deepEqual(result, { status: 200, contentType: 'application/json', body: '{}' });
  assert.equal(calls[0][0], 'https://api.example.test/openapi.json');
  assert.equal(calls[0][1].redirect, 'manual');
  assert.equal(calls[0][1].credentials, 'omit');
});

test('sends reviewed OpenAPI requests without redirects and refuses oversized bodies before returning', async () => {
  let call;
  const port = createOpenApiHttpPort({ fetchImpl: async (...args) => { call = args; return response(200, 'ok', 'text/plain'); } });
  const result = await port.sendRequest({ method: 'POST', uri: 'https://api.example.test/v1/items', headers: { Accept: 'application/json' }, body: '{}' },
    { timeoutMs: 1000, maxResponseBytes: 16 });
  assert.equal(result.body, 'ok');
  assert.equal(call[1].method, 'POST');
  assert.equal(call[1].redirect, 'manual');
  assert.equal(call[1].body, '{}');
  const limited = createOpenApiHttpPort({ fetchImpl: async () => response(200, 'x'.repeat(17)) });
  await assert.rejects(limited.sendRequest({ method: 'GET', uri: 'https://api.example.test/', headers: {}, body: '' },
    { timeoutMs: 1000, maxResponseBytes: 16 }));
});

test('rejects malformed requests and request bounds before calling fetch', async () => {
  let calls = 0;
  const port = createOpenApiHttpPort({ fetchImpl: async () => { calls += 1; return response(200, ''); } });
  await assert.rejects(port.getSpecification({ spec_url: 'http://remote.example.test/openapi.json' }));
  await assert.rejects(port.sendRequest({ method: 'TRACE', uri: 'https://api.example.test/', headers: {}, body: '' }));
  await assert.rejects(port.sendRequest({ method: 'GET', uri: 'https://api.example.test/', headers: {}, body: '' }, { timeoutMs: 0 }));
  assert.equal(calls, 0);
});
