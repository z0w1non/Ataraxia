import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRoleExecutionApplication } from '../src/application/role-execution-application.js';
import { createCompletionHttpAdapter } from '../src/platform/completion-http-adapter.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');
const requests = [];
let listener;
let port;
let failure;
let roleResult;
let serviceFailureRejected = false;

function readRequestBody(request, maximumBytes = 1_048_576) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let bytes = 0;
    request.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > maximumBytes) {
        reject(new RangeError('Synthetic completion request exceeded its byte limit.'));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.once('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    request.once('error', reject);
  });
}

const server = createServer(async (request, response) => {
  try {
    if (request.method !== 'POST' || !['/v1/chat/completions', '/synthetic-failure'].includes(request.url)) {
      response.writeHead(404).end();
      return;
    }
    const bodyText = await readRequestBody(request);
    const body = JSON.parse(bodyText);
    requests.push({
      method: request.method,
      path: request.url,
      content_type: request.headers['content-type'] ?? '',
      peer_address: request.socket.remoteAddress ?? '',
      model: body.model ?? '',
      stream: body.stream,
      response_format_type: body.response_format?.type ?? '',
      schema_name: body.response_format?.json_schema?.name ?? '',
      authorization_header_present: Object.hasOwn(request.headers, 'authorization'),
      request_bytes: Buffer.byteLength(bodyText, 'utf8'),
    });
    if (request.url === '/synthetic-failure') {
      response.writeHead(503, { 'content-type': 'application/json; charset=utf-8' });
      response.end('{"error":"synthetic unavailable"}');
      return;
    }
    const userMessage = body.messages?.find((message) => message.role === 'user')?.content ?? '';
    const parsedInput = JSON.parse(userMessage);
    const completionText = JSON.stringify({ result: `received:${parsedInput.goal}`, role_text: '合成KoboldCpp API経由で実行しました。',
      findings: ['The local completion endpoint received the synthetic request.'] });
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ choices: [{ message: { content: completionText } }] }));
  } catch {
    if (!response.headersSent) response.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
    response.end('{"error":"invalid synthetic request"}');
  }
});

const role = {
  id: 'researcher',
  system_prompt: 'agent_researcher',
  purpose: 'Run one synthetic local model request',
  input_schema: { type: 'object', required: ['goal', 'user_output_language', 'internal_language'],
    properties: { goal: { type: 'string' }, user_output_language: { type: 'string' },
      internal_language: { type: 'string' } }, additionalProperties: false },
  output_schema: { type: 'object', required: ['result', 'role_text', 'findings'],
    properties: { result: { type: 'string' }, role_text: { type: 'string', minLength: 1 },
      findings: { type: 'array', minItems: 1, items: { type: 'string', minLength: 1 } } }, additionalProperties: false },
};

try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  assert.equal(address.address, '127.0.0.1');
  port = address.port;
  const execute = createRoleExecutionApplication({
    resolveSystemPrompt: async () => 'Synthetic local KoboldCpp smoke prompt.',
    sendCompletion: createCompletionHttpAdapter({ timeoutMs: 3000, maxResponseBytes: 65_536 }),
  });
  const config = {
    api_server: `http://127.0.0.1:${port}`,
    generate_path: '/v1/chat/completions',
    protocol: 'koboldcpp',
    model_id: 'synthetic-koboldcpp',
    override: { max_tokens: 96, temperature: 0.1 },
    json_retry_limit: 0,
    user_output_language: 'Japanese',
  };
  roleResult = await execute({ role, input: { goal: 'verify local completion boundary' }, config });
  assert.deepEqual(roleResult, {
    result: 'received:verify local completion boundary',
    role_text: '合成KoboldCpp API経由で実行しました。',
    findings: ['The local completion endpoint received the synthetic request.'],
  });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].method, 'POST');
  assert.equal(requests[0].content_type, 'application/json; charset=utf-8');
  assert.equal(requests[0].peer_address === '127.0.0.1' || requests[0].peer_address === '::ffff:127.0.0.1', true);
  assert.equal(requests[0].model, 'synthetic-koboldcpp');
  assert.equal(requests[0].stream, false);
  assert.equal(requests[0].response_format_type, 'json_schema');
  assert.equal(requests[0].authorization_header_present, false);
  await assert.rejects(() => execute({ role, input: { goal: 'verify unavailable handling' },
    config: { ...config, generate_path: '/synthetic-failure' } }), /HTTP 503/u);
  serviceFailureRejected = true;
  assert.equal(requests.length, 2);
  assert.equal(requests[1].path, '/synthetic-failure');
  assert.equal(requests.every((item) => item.peer_address === '127.0.0.1'
    || item.peer_address === '::ffff:127.0.0.1'), true);
} catch (error) {
  failure = error;
} finally {
  if (server.listening) {
    await new Promise((resolve) => server.close(() => resolve()));
  }
  server.closeAllConnections?.();
}

const evidence = {
  result: failure ? 'fail' : 'pass',
  smoke_id: randomUUID(),
  runtime: process.version,
  bind_address: '127.0.0.1',
  ephemeral_port: port ?? null,
  requests,
  role_result_validated: roleResult !== undefined && !failure,
  service_failure_rejected: serviceFailureRejected,
  listener_closed: !server.listening,
  failure: failure ? { name: failure.name ?? 'Error', code: typeof failure.code === 'string' ? failure.code : null } : null,
};
await writeFile(path.join(evidenceDirectory, `koboldcpp-completion-smoke-${evidence.smoke_id}.json`),
  `${JSON.stringify(evidence, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
process.stdout.write(`${JSON.stringify(evidence)}\n`);
if (failure) process.exitCode = 1;
