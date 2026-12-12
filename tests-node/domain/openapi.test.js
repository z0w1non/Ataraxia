import test from 'node:test';
import assert from 'node:assert/strict';
import { validateOpenApiServerCatalog, parseOpenApiSpecification, buildOpenApiRequest } from '../../src/domain/openapi.js';

const server = (overrides = {}) => ({ id: 'catalog', name: 'Catalog', spec_url: 'https://api.example.test/openapi.json', enabled: true, ...overrides });

test('validates OpenAPI server catalogs with unique IDs and safe HTTP boundaries', () => {
  assert.deepEqual(validateOpenApiServerCatalog([server(), server({ id: 'local', spec_url: 'http://127.0.0.1/spec.json' })]).length, 2);
  for (const value of [server({ id: 'bad id' }), server({ spec_url: 'http://api.example.test/spec.json' }),
    server({ spec_url: 'https://user:secret@api.example.test/spec.json' }), server({ spec_url: 'https://api.example.test/spec.json?key=x' }),
    server({ spec_url: 'https://api.example.test/spec.json?' }), server({ spec_url: 'https://@api.example.test/spec.json' }),
    server({ extra: true }), server({ enabled: 1 }), [server(), server()]]) {
    assert.throws(() => validateOpenApiServerCatalog(Array.isArray(value) ? value : [value]));
  }
});

test('extracts bounded OpenAPI 3 operations, local schemas, parameters, and JSON request bodies', () => {
  const document = {
    openapi: '3.1.0', servers: [{ url: 'https://api.example.test/v1' }],
    components: { schemas: { Payload: { type: 'object', properties: { value: { type: 'string', maxLength: 20 } }, required: ['value'], additionalProperties: false } } },
    paths: { '/items/{itemId}': { parameters: [{ name: 'itemId', in: 'path', required: true, schema: { type: 'string' } }],
      post: { operationId: 'create_item', summary: 'Create item', parameters: [{ name: 'tag', in: 'query', schema: { type: 'array', items: { type: 'string' } } }],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/Payload' } } } }, responses: {} } } },
  };
  const [operation] = parseOpenApiSpecification(server(), JSON.stringify(document));
  assert.equal(operation.operationId, 'create_item');
  assert.equal(operation.method, 'POST');
  assert.equal(operation.server_uri, 'https://api.example.test/v1');
  assert.deepEqual(operation.inputSchema.required, ['itemId', 'body']);
  assert.equal(operation.inputSchema.properties.body.properties.value.maxLength, 20);
});

test('expands bounded JSON Schema compositions and enforces them for OpenAPI request bodies', () => {
  const document = {
    openapi: '3.1.0',
    components: { schemas: {
      Identity: { type: 'object', required: ['id'], properties: { id: { type: 'string', minLength: 1 } } },
      Payload: { allOf: [
        { $ref: '#/components/schemas/Identity' },
        { type: 'object', required: ['kind'], properties: {
          id: { type: 'string', minLength: 1 }, kind: { enum: ['note', 'task'] },
          note: { type: 'string' }, task: { type: 'boolean' }, blocked: { type: 'boolean' },
        }, additionalProperties: false },
      ] },
    } },
    paths: {
      '/items': {
        post: {
          operationId: 'create_item',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { allOf: [
                  { $ref: '#/components/schemas/Payload' },
                  { oneOf: [
                    { type: 'object', properties: { note: { type: 'string' } }, required: ['note'] },
                    { type: 'object', properties: { task: { type: 'boolean' } }, required: ['task'] },
                  ] },
                  { anyOf: [
                    { properties: { kind: { enum: ['note'] } } },
                    { properties: { kind: { enum: ['task'] } } },
                  ] },
                  { not: { properties: { blocked: { enum: [true] } }, required: ['blocked'] } },
                ] },
              },
            },
          },
          responses: {},
        },
      },
    },
  };
  const [operation] = parseOpenApiSpecification(server(), JSON.stringify(document));
  assert.doesNotThrow(() => buildOpenApiRequest(server(), operation, { body: { id: '1', kind: 'note', note: 'hello' } }));
  assert.doesNotThrow(() => buildOpenApiRequest(server(), operation, { body: { id: '1', kind: 'task', task: true } }));
  for (const body of [
    { id: '', kind: 'note', note: 'hello' },
    { id: '1', kind: 'other', note: 'hello' },
    { id: '1', kind: 'note', note: 'hello', task: true },
    { id: '1', kind: 'note', note: 'hello', blocked: true },
  ]) assert.throws(() => buildOpenApiRequest(server(), operation, { body }));
});

test('rejects external and cyclic schema references, cross-origin servers, duplicate operations, and oversized specs', () => {
  const base = (schema) => ({ openapi: '3.0.3', paths: { '/x': { post: { operationId: 'x', requestBody: { content: { 'application/json': { schema } } } } } } });
  for (const document of [base({ $ref: 'https://evil.test/schema.json' }),
    { ...base({ $ref: '#/components/schemas/Loop' }), components: { schemas: { Loop: { $ref: '#/components/schemas/Loop' } } } },
    { openapi: '3.0.3', servers: [{ url: 'https://evil.test/' }], paths: {} },
    { openapi: '3.0.3', paths: { '/a': { get: { operationId: 'same' } }, '/b': { get: { operationId: 'same' } } } }]) {
    assert.throws(() => parseOpenApiSpecification(server(), JSON.stringify(document)));
  }
  assert.throws(() => parseOpenApiSpecification(server(), ' '.repeat(1_048_577)));
});

test('bounds and validates composition schema structure during OpenAPI import', () => {
  const withSchema = (schema) => ({ openapi: '3.1.0', paths: {
    '/x': { post: { operationId: 'x', requestBody: { content: { 'application/json': { schema } } } } },
  } });
  for (const schema of [
    { allOf: [] },
    { anyOf: Array.from({ length: 17 }, () => ({ type: 'string' })) },
    { oneOf: {} },
    { not: [] },
  ]) assert.throws(() => parseOpenApiSpecification(server(), JSON.stringify(withSchema(schema))));
});

test('supports anonymous security alternatives and rejects combined schemes and unsupported credentials', () => {
  const spec = (security) => JSON.stringify({ openapi: '3.0.3', components: { securitySchemes: {
    bearer: { type: 'http', scheme: 'bearer' }, key: { type: 'apiKey', in: 'header', name: 'X-Api-Key' },
  } }, security, paths: { '/x': { get: { operationId: 'read' } } } });
  assert.deepEqual(parseOpenApiSpecification(server(), spec([{}, { bearer: [] }]))[0].security, [{ anonymous: true }, { scheme_name: 'bearer', type: 'http', scheme: 'bearer', name: 'Authorization', in: 'header' }]);
  for (const requirements of [[{ bearer: [], key: [] }], [{ bearer: ['scope'] }], [{ missing: [] }]]) {
    assert.throws(() => parseOpenApiSpecification(server(), spec(requirements)));
  }
  assert.throws(() => parseOpenApiSpecification(server(), JSON.stringify({ openapi: '3.0.3', components: { securitySchemes: {
    queryKey: { type: 'apiKey', in: 'query', name: 'key' },
  } }, security: [{ queryKey: [] }], paths: { '/x': { get: { operationId: 'read' } } } })));
});

test('builds a same-origin OpenAPI request and hides credential values from confirmation metadata', () => {
  const operation = { method: 'GET', path: '/items/{id}', server_uri: 'https://api.example.test/v1', has_body: false,
    parameters: [{ name: 'id', in: 'path', style: 'simple', explode: false }, { name: 'tag', in: 'query', style: 'form', explode: true }],
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, tag: { type: 'array', items: { type: 'string' } } }, required: ['id'], additionalProperties: false },
    security: [{ scheme_name: 'bearerAuth', type: 'http', scheme: 'bearer', name: 'Authorization', in: 'header' }] };
  const request = buildOpenApiRequest(server(), operation, { id: 'a/b', tag: ['one two', 'x'] }, () => 'secret-token');
  assert.equal(request.uri, 'https://api.example.test/v1/items/a%2Fb?tag=one%20two&tag=x');
  assert.equal(request.headers.Authorization, 'Bearer secret-token');
  assert.deepEqual(request.credential_headers, ['Authorization']);
  assert.throws(() => buildOpenApiRequest(server(), { ...operation, server_uri: 'https://evil.test/v1' }, { id: 'x', tag: [] }, () => 'secret'));
});
