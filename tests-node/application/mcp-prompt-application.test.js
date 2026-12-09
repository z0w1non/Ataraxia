import test from 'node:test';
import assert from 'node:assert/strict';
import { createMcpPromptApplication } from '../../src/application/mcp-prompt-application.js';
import { validateMcpArguments } from '../../src/application/mcp-server-application.js';

const server = { id: 'remote', name: 'Remote', endpoint: 'https://mcp.example.test/mcp', enabled: true,
  transport: 'streamable-http', command_id: '', arguments: [], oauth_client_id: '' };
const prompt = { name: 'draft', title: 'Draft', description: 'Create draft', arguments: [{ name: 'topic', required: true, title: 'Topic', description: '' }] };
function setup(handler) {
  let id = 0; const calls = []; const finished = [];
  return { calls, finished, app: createMcpPromptApplication({ getServers: async () => [server], createRequestId: () => ++id,
    validateArguments: validateMcpArguments, finishTransport: async (_server, context) => finished.push(context),
    sendRequest: async (_server, request, options) => { calls.push({ request, options }); return handler(request); } }) };
}

test('lists bounded prompts and validates required string arguments before get', async () => {
  const { app, calls, finished } = setup((request) => ({ jsonrpc: '2.0', id: request.id, result: request.method === 'prompts/list'
    ? { prompts: [prompt] } : { messages: [{ role: 'user', content: { type: 'text', text: 'Write about topic' } }] } }));
  const catalog = await app.discoverPrompts('remote');
  assert.equal(catalog[0].inputSchema.required[0], 'topic');
  await assert.rejects(app.getPrompt('remote', 'draft', {}), /required/i);
  assert.equal(calls.filter(({ request }) => request.method === 'prompts/get').length, 0);
  const result = await app.getPrompt('remote', 'draft', { topic: 'tea' });
  assert.equal(result.text, 'user: Write about topic');
  assert.equal(calls.at(-1).request.method, 'prompts/get');
  assert.equal(finished.length, 3);
});

test('rejects unadvertised prompts, undeclared arguments, system roles, and non-text content', async () => {
  let result = { messages: [{ role: 'assistant', content: { type: 'text', text: 'ok' } }] };
  const { app, calls } = setup((request) => ({ jsonrpc: '2.0', id: request.id, result: request.method === 'prompts/list' ? { prompts: [prompt] } : result }));
  await assert.rejects(app.getPrompt('remote', 'missing', {}), /no longer advertised/i);
  await assert.rejects(app.getPrompt('remote', 'draft', { topic: 'x', other: 'y' }), /unadvertised/i);
  result = { messages: [{ role: 'system', content: { type: 'text', text: 'no' } }] };
  await assert.rejects(app.getPrompt('remote', 'draft', { topic: 'x' }), /user\/assistant text only/i);
  result = { messages: [{ role: 'user', content: { type: 'image', data: 'x' } }] };
  await assert.rejects(app.getPrompt('remote', 'draft', { topic: 'x' }), /user\/assistant text only/i);
  assert.equal(calls.filter(({ request }) => request.method === 'prompts/get').length, 2);
});

test('follows bounded prompt pagination and rejects repeated cursors or duplicate names', async () => {
  const paged = setup((request) => ({ jsonrpc: '2.0', id: request.id, result: request.params.cursor
    ? { prompts: [{ name: 'second', arguments: [] }] }
    : { prompts: [{ name: 'first', arguments: [] }], nextCursor: 'next' } }));
  assert.deepEqual((await paged.app.discoverPrompts('remote')).map(({ name }) => name), ['first', 'second']);
  assert.deepEqual(paged.calls.map(({ request }) => request.params.cursor ?? null), [null, 'next']);
  const repeated = setup((request) => ({ jsonrpc: '2.0', id: request.id, result: { prompts: [], nextCursor: 'same' } }));
  await assert.rejects(repeated.app.discoverPrompts('remote'), /repeated/i);
  const duplicate = setup((request) => ({ jsonrpc: '2.0', id: request.id, result: request.params.cursor
    ? { prompts: [{ name: 'same', arguments: [] }] }
    : { prompts: [{ name: 'same', arguments: [] }], nextCursor: 'next' } }));
  await assert.rejects(duplicate.app.discoverPrompts('remote'), /duplicate/i);
});
