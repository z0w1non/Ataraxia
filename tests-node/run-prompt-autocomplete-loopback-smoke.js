import { randomBytes } from 'node:crypto';
import { appendFile, mkdir } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPromptAutocompleteApplication } from '../src/application/prompt-autocomplete-application.js';
import { createCompletionHttpAdapter } from '../src/platform/completion-http-adapter.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');
const draft = 'Loopback-only synthetic draft';
const requests = [];
let server;
let listenerClosed = false;
let failure;
let result;

try {
  server = http.createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    let body;
    try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { response.writeHead(400).end(); return; }
    requests.push({ method: request.method, url: request.url, body,
      hasAuthorization: Boolean(request.headers.authorization), hasCookie: Boolean(request.headers.cookie),
      hasReferrer: Boolean(request.headers.referer) });
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: ' — loopback completion' } }] }));
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string' || address.address !== '127.0.0.1') {
    throw new Error('補完fixtureはIPv4 loopbackだけにbindする必要があります。');
  }

  const config = { protocol: 'koboldcpp', api_server: `http://127.0.0.1:${address.port}`,
    generate_path: '/api/v1/generate', model_id: '', thinking_enabled: false,
    request_parameters: { max_tokens: 128 } };
  const application = createPromptAutocompleteApplication({ getCompletionConfig: () => config,
    sendCompletion: createCompletionHttpAdapter({ timeoutMs: 2_000, maxResponseBytes: 65_536 }) });
  const suggestion = await application.suggest(draft);
  application.dispose();
  const captured = requests[0];
  result = { bindAddress: address.address, requestCount: requests.length, method: captured?.method,
    path: captured?.url, draftOnly: captured?.body?.messages?.length === 2
      && captured.body.messages[1].content.includes(draft)
      && !captured.body.messages.some((message) => message.content.includes('conversation history')),
    noAuthorization: captured?.hasAuthorization === false, noCookie: captured?.hasCookie === false,
    noReferrer: captured?.hasReferrer === false, streamDisabled: captured?.body?.stream === false,
    tokenLimit: captured?.body?.max_tokens === 128,
    validatedCandidateReturned: suggestion?.draft === draft && suggestion?.completion === ' — loopback completion' };
  if (result.bindAddress !== '127.0.0.1' || result.requestCount !== 1 || result.method !== 'POST'
      || result.path !== '/api/v1/generate' || !result.draftOnly || !result.noAuthorization || !result.noCookie
      || !result.noReferrer || !result.streamDisabled || !result.tokenLimit || !result.validatedCandidateReturned) {
    throw new Error('文章補完のloopback HTTP境界が期待した契約と一致しません。');
  }
} catch (error) {
  failure = error;
} finally {
  if (server?.listening) {
    await new Promise((resolve) => server.close(() => resolve()));
    listenerClosed = true;
  }
}

await mkdir(evidenceDirectory, { recursive: true });
const evidencePath = path.join(evidenceDirectory,
  `prompt-autocomplete-loopback-${new Date().toISOString().replaceAll(':', '-')}-${randomBytes(6).toString('hex')}.json`);
const evidence = { schemaVersion: 1, generatedAt: new Date().toISOString(), passed: !failure && listenerClosed,
  runtime: { platform: process.platform, node: process.versions.node },
  transport: 'IPv4 loopback限定の実Node HTTP listenerとcompletion Adapterを使用',
  observed: { ...result, listenerClosed }, failure: failure ? { name: failure.name, message: failure.message } : null };
await appendFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
if (failure || !evidence.passed) {
  console.error(failure ?? new Error('文章補完loopback smokeが完了しませんでした。'));
  process.exitCode = 1;
} else console.log(`PASS: ${JSON.stringify(evidence)}\nEvidence: ${evidencePath}`);
