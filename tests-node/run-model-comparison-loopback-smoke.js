import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createModelComparisonApplication } from '../src/application/model-comparison-application.js';
import { hashUtf8Sha256 } from '../src/platform/node-sha256.js';
import { createCompletionHttpAdapter } from '../src/platform/completion-http-adapter.js';
import { createModelCompletionConfig } from '../src/platform/model-completion-config.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');
const requests = [];
const operationId = randomUUID();
const server = createServer();
let port;
let failure;
let releaseRequests;
const requestBarrier = new Promise((resolve) => { releaseRequests = resolve; });

const profiles = [
  { id: 'local-a', name: 'Synthetic A', host: '127.0.0.1', port: 1,
    protocol: 'openai-chat-completions', model_id: 'model-a', generate_path: '/profile-a' },
  { id: 'local-b', name: 'Synthetic B', host: '127.0.0.1', port: 1,
    protocol: 'openai-chat-completions', model_id: 'model-b', generate_path: '/profile-b' },
  { id: 'local-fail', name: 'Synthetic failure', host: '127.0.0.1', port: 1,
    protocol: 'openai-chat-completions', model_id: 'model-fail', generate_path: '/profile-fail' },
  { id: 'unselected', name: 'Unselected profile', host: '127.0.0.1', port: 1,
    protocol: 'openai-chat-completions', model_id: 'model-unselected', generate_path: '/unselected' },
];
const settings = { connection_profiles: profiles, active_connection_profile_id: 'local-a',
  request_parameters: { max_tokens: 384, temperature: 0.2 }, thinking_enabled: false };
const conversation = { schema_version: 1, artifact_type: 'conversation', entries: [{
  kind: 'user_query', entry_id: 'request-a', body: 'Synthetic user request', turn_status: 'completed',
  active_candidate_id: 'candidate-source', response_candidates: [{ id: 'candidate-source', response_text: 'Verified result' }],
}] };

server.on('request', async (request, response) => {
  try {
    if (request.method !== 'POST' || !['/profile-a', '/profile-b', '/profile-fail'].includes(request.url)) {
      response.writeHead(404).end();
      return;
    }
    const chunks = [];
    let byteLength = 0;
    for await (const chunk of request) {
      byteLength += chunk.length;
      if (byteLength > 1_048_576) throw new RangeError('Synthetic model comparison request exceeded its byte limit.');
      chunks.push(chunk);
    }
    const bodyText = Buffer.concat(chunks).toString('utf8');
    const body = JSON.parse(bodyText);
    const record = { path: request.url, peer_address: request.socket.remoteAddress ?? '',
      content_type: request.headers['content-type'] ?? '', authorization_header_present: Object.hasOwn(request.headers, 'authorization'),
      model: body.model ?? '', stream: body.stream, request_bytes: Buffer.byteLength(bodyText, 'utf8'),
      user_message: body.messages?.find((message) => message.role === 'user')?.content ?? '' };
    requests.push(record);
    if (!(record.peer_address === '127.0.0.1' || record.peer_address === '::ffff:127.0.0.1')) {
      throw Object.assign(new Error('Model comparison request escaped IPv4 loopback.'), { code: 'LOOPBACK_PEER_INVALID' });
    }
    if (!record.user_message.includes('Synthetic user request') || !record.user_message.includes('Verified result')) {
      throw Object.assign(new Error('Model comparison did not pass its source context.'), { code: 'SOURCE_CONTEXT_MISSING' });
    }
    if (requests.length === 3) releaseRequests();
    await requestBarrier;
    if (request.url === '/profile-fail') {
      response.writeHead(503, { 'content-type': 'application/json; charset=utf-8' });
      response.end('{"error":"synthetic private endpoint detail"}');
      return;
    }
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: `Alternative from ${record.model}` } }] }));
  } catch {
    if (!response.headersSent) response.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
    response.end('{"error":"synthetic request rejected"}');
  }
});

try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  assert.equal(address.address, '127.0.0.1');
  port = address.port;
  for (const profile of profiles) profile.port = port;

  const sendCompletion = createCompletionHttpAdapter({ timeoutMs: 3_000, maxResponseBytes: 65_536 });
  const app = createModelComparisonApplication({ now: () => performance.now(), getConversation: async () => structuredClone(conversation),
    hashText: hashUtf8Sha256,
    getSettings: async () => structuredClone(settings), now: (() => { let value = 0; return () => value += 11; })(),
    runProfile: async (profile, request, { signal }) => {
      const config = createModelCompletionConfig({}, { ...settings, active_connection_profile_id: profile.id });
      return sendCompletion(config, request, { signal });
    },
  });
  const input = { projectName: 'Synthetic', sessionId: 'session-a', entryIndex: 0, requestId: 'request-a',
    requestText: 'Synthetic user request', sourceCandidateId: 'candidate-source',
    selectedProfileIds: ['local-a', 'local-b', 'local-fail'] };
  const result = await app.compare(input);
  assert.deepEqual(result.candidates.map((candidate) => candidate.profile_id), ['local-a', 'local-b']);
  assert.deepEqual(result.candidates.map((candidate) => candidate.response_text), [
    'Alternative from model-a', 'Alternative from model-b',
  ]);
  assert.equal(result.failures.length, 1);
  assert.equal(result.failures[0].profile_id, 'local-fail');
  assert.doesNotMatch(result.failures[0].error, /private endpoint detail/u);
  assert.equal(requests.length, 3);
  assert.equal(requests.every((item) => item.content_type === 'application/json; charset=utf-8'
    && item.stream === false && !item.authorization_header_present), true);
  assert.equal(requests.some((item) => item.path === '/unselected'), false);
  const beforeRejectedSelection = requests.length;
  const unsafeApp = createModelComparisonApplication({ now: () => performance.now(), getConversation: async () => structuredClone(conversation),
    hashText: hashUtf8Sha256,
    getSettings: async () => ({ ...structuredClone(settings), connection_profiles: profiles.map((profile) => profile.id === 'unselected'
      ? { ...profile, host: 'example.com' } : profile) }), runProfile: async () => {
      throw new Error('Unsafe model comparison profile must be rejected before transport.');
    } });
  await assert.rejects(unsafeApp.compare({ ...input, selectedProfileIds: ['local-a', 'unselected'] }), /loopback/u);
  assert.equal(requests.length, beforeRejectedSelection);
  assert.equal(result.prompt_sha256.length, 64);
} catch (error) {
  failure = error;
} finally {
  if (server.listening) {
    const closed = new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    server.closeAllConnections?.();
    await closed;
  }
}

const evidence = { result: failure ? 'fail' : 'pass', generated_at: new Date().toISOString(), operation_id: operationId,
  platform: process.platform, node: process.versions.node, bind_address: '127.0.0.1', ephemeral_port: port ?? null,
  selected_profile_requests: requests.map(({ path: requestPath, model, peer_address, authorization_header_present }) => ({
    path: requestPath, model, peer_address, authorization_header_present,
  })), parallel_profiles_reached_listener: requests.length === 3, partial_failures: requests.length === 3
    && failure === undefined, successful_candidate_count: failure ? 0 : 2, failure_count: failure ? null : 1,
  unselected_profile_not_contacted: !requests.some((item) => item.path === '/unselected'),
  listener_closed: !server.listening, failure: failure ? { name: failure.name ?? 'Error',
    code: typeof failure.code === 'string' ? failure.code : null } : null };
await writeFile(path.join(evidenceDirectory, `model-comparison-loopback-smoke-${operationId}.json`),
  `${JSON.stringify(evidence, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
process.stdout.write(`${JSON.stringify(evidence)}\n`);
if (failure) process.exitCode = 1;
