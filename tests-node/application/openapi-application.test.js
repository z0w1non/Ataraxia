import test from 'node:test';
import assert from 'node:assert/strict';
import { createOpenApiApplication } from '../../src/application/openapi-application.js';

const server = { id: 'catalog', name: 'Catalog', spec_url: 'https://api.example.test/openapi.json', enabled: true };
const spec = JSON.stringify({ openapi: '3.0.3', paths: { '/records/{id}': { get: { operationId: 'read_record', parameters: [
  { name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: {} } } } });

test('discovers operations through the injected specification port and rejects disabled servers before I/O', async () => {
  let requests = 0;
  const app = createOpenApiApplication({ getServers: async () => [server, { ...server, id: 'disabled', enabled: false }],
    getSpecification: async () => { requests += 1; return { status: 200, contentType: 'application/json', body: spec }; },
    confirmRequest: async () => false, sendRequest: async () => { throw new Error('must not send'); } });
  assert.equal((await app.discover('catalog')).operations[0].operationId, 'read_record');
  await assert.rejects(app.discover('disabled'));
  assert.equal(requests, 1);
});

test('sends only a freshly derived request after explicit confirmation and returns bounded untrusted response data', async () => {
  let confirmed;
  let sent;
  const app = createOpenApiApplication({ getServers: async () => [server],
    getSpecification: async () => ({ status: 200, contentType: 'application/json; charset=utf-8', body: spec }),
    readCredential: async () => null,
    confirmRequest: async (request) => { confirmed = request; return true; },
    sendRequest: async (request, options) => { sent = { request, options }; return { status: 200, contentType: 'application/json', body: '{"id":"a"}' }; } });
  const result = await app.run('catalog', 'read_record', { id: 'a/b' });
  assert.equal(confirmed.request.uri, 'https://api.example.test/records/a%2Fb');
  assert.equal(sent.options.timeoutMs, 20_000);
  assert.equal(sent.options.maxResponseBytes, 1_048_576);
  assert.equal(result.body, '{"id":"a"}');
  assert.equal(result.isError, false);
});

test('confirmation cancellation performs no HTTP request and invalid response envelopes are rejected', async () => {
  let sends = 0;
  const dependencies = { getServers: async () => [server], getSpecification: async () => ({ status: 200, contentType: 'application/json', body: spec }),
    confirmRequest: async () => false, sendRequest: async () => { sends += 1; return {}; } };
  assert.deepEqual(await createOpenApiApplication(dependencies).run('catalog', 'read_record', { id: 'x' }), { status: 'cancelled' });
  assert.equal(sends, 0);
  const app = createOpenApiApplication({ ...dependencies, confirmRequest: async () => true, sendRequest: async () => ({ status: 200, contentType: 'text/plain', body: '\u0000' }) });
  await assert.rejects(app.run('catalog', 'read_record', { id: 'x' }));
});

test('masks credential values from the review contract while sending the real value only through the transport port', async () => {
  let review;
  let transmitted;
  const securedSpec = JSON.stringify({ openapi: '3.0.3', components: { securitySchemes: {
    bearer: { type: 'http', scheme: 'bearer' },
  } }, security: [{ bearer: [] }], paths: { '/secret': { get: { operationId: 'secret_read' } } } });
  const app = createOpenApiApplication({ getServers: async () => [server],
    getSpecification: async () => ({ status: 200, contentType: 'application/json', body: securedSpec }),
    readCredential: async () => 'hidden-token', confirmRequest: async (value) => { review = value; return true; },
    sendRequest: async (request) => { transmitted = request; return { status: 204, contentType: 'application/json', body: '' }; } });
  await app.run('catalog', 'secret_read', {});
  assert.equal(review.request.headers.Authorization, '[保存済み資格情報]');
  assert.equal(JSON.stringify(review).includes('hidden-token'), false);
  assert.equal(transmitted.headers.Authorization, 'Bearer hidden-token');
});

test('validates the complete replacement catalog before persisting settings', async () => {
  let persisted;
  const app = createOpenApiApplication({ getServers: async () => [], saveServers: async (servers) => { persisted = servers; },
    getSpecification: async () => ({}), confirmRequest: async () => false, sendRequest: async () => ({}) });
  const catalog = await app.updateServers([{ id: 'api', name: 'API', spec_url: 'https://api.example.test/openapi.json', enabled: true }]);
  assert.deepEqual(persisted, catalog);
  await assert.rejects(app.updateServers([{ id: 'dup', name: 'A', spec_url: 'https://a.example.test/spec', enabled: true },
    { id: 'dup', name: 'B', spec_url: 'https://b.example.test/spec', enabled: true }]));
  assert.equal(persisted.length, 1);
});
