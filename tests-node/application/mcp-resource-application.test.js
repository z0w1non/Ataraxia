import test from 'node:test';
import assert from 'node:assert/strict';
import { createMcpResourceApplication, expandMcpResourceTemplate } from '../../src/application/mcp-resource-application.js';

const server = { id: 'remote', name: 'Remote', endpoint: 'https://mcp.example.test/mcp', enabled: true,
  transport: 'streamable-http', command_id: '', arguments: [], oauth_client_id: '' };

function setup(sendRequest, update = {}) {
  const calls = [];
  const state = { finishes: 0 };
  const application = createMcpResourceApplication({ getServers: async () => [server],
    sendRequest: async (...args) => { calls.push(args); return sendRequest(...args); },
    finishTransport: async () => { state.finishes += 1; },
    createRequestId: (() => { let id = 100; return () => ++id; })(), ...update });
  return { application, calls, state };
}

test('discovers bounded resources and optional templates with pagination in one transport operation', async () => {
  const { application, calls, state } = setup(async (_server, request) => {
    const result = request.method === 'resources/list'
      ? request.params.cursor ? { resources: [{ name: 'FAQ', uri: 'ataraxia://faq' }] }
        : { resources: [{ name: 'Guide', uri: 'ataraxia://guide' }], nextCursor: 'next' }
      : { resourceTemplates: [{ name: 'Project file', uriTemplate: 'ataraxia://project/{project}/file/{name}' }] };
    return { jsonrpc: '2.0', id: request.id, result };
  });
  const result = await application.discoverResources('remote');
  assert.deepEqual(result.resources.map(({ name }) => name), ['Guide', 'FAQ']);
  assert.deepEqual(result.templates[0].variables, ['project', 'name']);
  assert.deepEqual(calls.map(([, request]) => request.method), ['resources/list', 'resources/list', 'resources/templates/list']);
  assert.equal(state.finishes, 1);
});

test('uses only advertised resource URIs and validates bounded text content before returning it', async () => {
  const { application, calls } = setup(async (_server, request) => {
    const result = request.method === 'resources/list'
      ? { resources: [{ name: 'Guide', uri: 'ataraxia://guide' }] }
      : request.method === 'resources/templates/list' ? { resourceTemplates: [] }
        : { contents: [{ uri: 'ataraxia://guide', text: 'First' }, { uri: 'ataraxia://guide', text: 'Second' }] };
    return { jsonrpc: '2.0', id: request.id, result };
  });
  const value = await application.readResource('remote', { uri: 'ataraxia://guide' });
  assert.equal(value.text, 'First\nSecond');
  assert.equal(calls.at(-1)[1].params.uri, 'ataraxia://guide');
  await assert.rejects(application.readResource('remote', { uri: 'ataraxia://unadvertised' }), /advertised/i);
  assert.equal(calls.filter(([, request]) => request.method === 'resources/read').length, 1);
});

test('reads a concrete URI only when it matches an advertised simple template', async () => {
  const { application } = setup(async (_server, request) => {
    if (request.method === 'resources/list') return { jsonrpc: '2.0', id: request.id, result: { resources: [] } };
    if (request.method === 'resources/templates/list') return { jsonrpc: '2.0', id: request.id, result: {
      resourceTemplates: [{ name: 'File', uriTemplate: 'ataraxia://project/{project}/file/{name}' }],
    } };
    return { jsonrpc: '2.0', id: request.id, result: { contents: [{ uri: request.params.uri, text: 'file' }] } };
  });
  const descriptor = expandMcpResourceTemplate({ name: 'File', title: 'File', description: '', mimeType: '',
    uriTemplate: 'ataraxia://project/{project}/file/{name}', variables: ['project', 'name'] },
  { project: 'demo', name: 'a b.txt' });
  assert.equal((await application.readResource('remote', descriptor)).text, 'file');
  await assert.rejects(application.readResource('remote', { ...descriptor, uri: 'ataraxia://project/demo/other/a%2Fb' }), /advertised/i);
  await assert.rejects(application.readResource('remote', { ...descriptor, uri: 'ataraxia://project/demo/file/a%2Fb' }), /advertised/i);
  await assert.rejects(application.readResource('remote', { ...descriptor, uri: 'ataraxia://project/demo/file/a?admin=true' }), /advertised/i);
});

test('accepts method-not-found for templates but rejects malformed catalogs, duplicate URIs and mismatched reads', async () => {
  const { application: optionalTemplates } = setup(async (_server, request) => request.method === 'resources/templates/list'
    ? Promise.reject(Object.assign(new Error('Method not found'), { code: 'MCP_RPC_ERROR', rpcCode: -32601 }))
    : { jsonrpc: '2.0', id: request.id, result: { resources: [{ name: 'Guide', uri: 'ataraxia://guide' }] } });
  assert.deepEqual((await optionalTemplates.discoverResources('remote')).templates, []);

  const duplicate = setup(async (_server, request) => ({ jsonrpc: '2.0', id: request.id, result: {
    resources: [{ name: 'A', uri: 'ataraxia://same' }, { name: 'B', uri: 'ataraxia://same' }],
  } })).application;
  await assert.rejects(duplicate.discoverResources('remote'), /duplicate/i);

  const mismatch = setup(async (_server, request) => ({ jsonrpc: '2.0', id: request.id, result:
    request.method === 'resources/list' ? { resources: [{ name: 'Guide', uri: 'ataraxia://guide' }] }
      : request.method === 'resources/templates/list' ? { resourceTemplates: [] }
        : { contents: [{ uri: 'ataraxia://other', text: 'wrong' }] } })).application;
  await assert.rejects(mismatch.readResource('remote', { uri: 'ataraxia://guide' }), /requested URI/i);
});

test('expands only declared simple template variables as encoded path segments', () => {
  const template = { name: 'Project file', title: 'Project file', uriTemplate: 'ataraxia://project/{project}/file/{name}',
    variables: ['project', 'name'], description: '', mimeType: '' };
  assert.equal(expandMcpResourceTemplate(template, { project: '日本語', name: 'notes & plans.md' }).uri,
    'ataraxia://project/%E6%97%A5%E6%9C%AC%E8%AA%9E/file/notes%20%26%20plans.md');
  for (const value of [{ project: 'a/b', name: 'ok' }, { project: '', name: 'ok' }, { project: 'ok', name: 'x\ny' }, { project: 'ok', name: 'x', extra: 'bad' }]) {
    assert.throws(() => expandMcpResourceTemplate(template, value));
  }
});
