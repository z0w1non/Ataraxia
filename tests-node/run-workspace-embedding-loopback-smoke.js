import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createWorkspaceEmbeddingPort } from '../src/platform/workspace-embedding-port.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');
const id = randomUUID();
const calls = [];
const server = createServer(async (request, response) => {
  try {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    calls.push({ method: request.method, url: request.url, model: payload.model, input: payload.input });
    const data = payload.input.map((_, index) => ({ index: payload.input.length - index - 1,
      embedding: [payload.input.length - index, 2] }));
    const body = JSON.stringify({ data });
    response.writeHead(200, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) });
    response.end(body);
  } catch {
    response.writeHead(400);
    response.end();
  }
});
let result;
let failure;
try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const embed = createWorkspaceEmbeddingPort();
  const texts = Array.from({ length: 33 }, (_, index) => `synthetic workspace chunk ${index}`);
  const vectors = await embed({ host: '127.0.0.1', port: address.port,
    embedding_model_id: 'synthetic/workspace-embedding', embedding_path: '/v1/embeddings' }, texts);
  assert.equal(calls.length, 2);
  assert.ok(calls.every((call) => call.method === 'POST' && call.url === '/v1/embeddings'
    && call.model === 'synthetic/workspace-embedding'));
  assert.deepEqual(calls.map((call) => call.input.length), [32, 1]);
  assert.deepEqual(vectors[0], [1, 2]);
  assert.deepEqual(vectors[31], [32, 2]);
  assert.deepEqual(vectors[32], [1, 2]);
  result = { id, passed: true, host: '127.0.0.1', request_count: calls.length,
    batch_sizes: calls.map((call) => call.input.length), ordered_vectors: true, listener_closed: false };
} catch (error) {
  failure = error;
  result = { id, passed: false, host: '127.0.0.1', request_count: calls.length,
    batch_sizes: calls.map((call) => call.input?.length ?? 0), ordered_vectors: false, failure: error.message,
    listener_closed: false };
} finally {
  if (server.listening) await new Promise((resolve) => server.close(resolve));
  if (result) result.listener_closed = !server.listening;
  await mkdir(evidenceDirectory, { recursive: true });
  await writeFile(path.join(evidenceDirectory, `workspace-embedding-loopback-${new Date().toISOString().replaceAll(':', '-')}-${id}.json`),
    `${JSON.stringify(result, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
}
assert.equal(server.listening, false, 'Loopback listener must close at the end of the integration run.');
if (failure) throw failure;
console.log(JSON.stringify(result));
