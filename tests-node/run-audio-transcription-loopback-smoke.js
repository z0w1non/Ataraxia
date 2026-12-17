import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAudioTranscriptionHttpPort } from '../src/platform/audio-transcription-http-port.js';
import { runWhisperLocalEvaluation } from './support/whisper-local-evaluation.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = createServer();
let redirectMode = false;
let whisperEvaluation;
let requests = [];
server.on('request', (request, response) => {
  const chunks = [];
  request.on('data', (chunk) => chunks.push(chunk));
  request.on('end', () => {
    requests.push({ method: request.method, url: request.url, host: request.headers.host,
      contentType: request.headers['content-type'] ?? '', authorization: request.headers.authorization ?? null,
      cookie: request.headers.cookie ?? null, body: Buffer.concat(chunks).toString('latin1') });
    if (redirectMode) {
      response.writeHead(302, { location: 'https://external.invalid/should-not-follow' });
      response.end();
      return;
    }
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(requests.length >= 3 ? '{"text":"Turn left at the next street."}' : '{"text":"loopback words"}');
  });
});

let result = 'fail';
let serverAddress;
let failure;
try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  serverAddress = server.address();
  assert.equal(serverAddress.address, '127.0.0.1');
  const port = createAudioTranscriptionHttpPort();
  const mediaBytes = Buffer.from('RIFF0000WAVEfmt ', 'ascii');
  const media = { path: 'audio/smoke.wav', mime_type: 'audio/wav', data_base64: mediaBytes.toString('base64'), byte_length: mediaBytes.length };
  const config = { api_server: `http://127.0.0.1:${serverAddress.port}`, generate_path: '/ignored/by/fixed-route' };
  assert.deepEqual(await port(config, media, { language: 'ja' }), { text: 'loopback words' });
  const request = requests[0];
  assert.equal(request.method, 'POST');
  assert.equal(request.url, '/v1/audio/transcriptions');
  assert.match(request.contentType, /^multipart\/form-data; boundary=/u);
  assert.match(request.body, /name="language"\r\n\r\nja/u);
  assert.match(request.body, /name="suppress_non_speech"\r\n\r\ntrue/u);
  assert.match(request.body, /filename="smoke\.wav"/u);
  assert.ok(request.body.includes(mediaBytes.toString('latin1')));
  assert.equal(request.authorization, null);
  assert.equal(request.cookie, null);

  redirectMode = true;
  await assert.rejects(port(config, media), /fetch failed|redirect/u);
  assert.equal(requests.length, 2, 'redirect was not followed');
  redirectMode = false;
  const wav = Buffer.alloc(44);
  wav.write('RIFF', 0, 'ascii');
  wav.write('WAVEfmt ', 8, 'ascii');
  whisperEvaluation = await runWhisperLocalEvaluation({ apiServer: config.api_server, synthesize: async () => wav, transcribe: port });
  assert.equal(whisperEvaluation.passed, true);
  assert.equal(whisperEvaluation.transcript_content_recorded, false);
  assert.equal(requests.length, 3);
  result = 'pass';
} catch (error) {
  failure = error;
} finally {
  if (server.listening) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

const evidence = {
  result,
  smoke_id: randomUUID(),
  endpoint_host: serverAddress?.address ?? 'unbound',
  endpoint_port: serverAddress?.port ?? null,
  requests_received: requests.length,
  route: requests[0]?.url ?? null,
  multipart_verified: Boolean(requests[0]?.contentType.startsWith('multipart/form-data; boundary=')),
  transcript_verified: result === 'pass',
  redirect_not_followed: requests.length === 3,
  whisper_evaluation_passed: whisperEvaluation?.passed === true,
  transcript_content_recorded: false,
  credentials_absent: requests.every((entry) => entry.authorization === null && entry.cookie === null),
  listener_closed: !server.listening,
  failure: failure ? String(failure) : null,
};
const evidencePath = path.join(repositoryRoot, 'tests-node', 'evidence', `audio-transcription-loopback-${evidence.smoke_id}.json`);
await writeFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
console.log(JSON.stringify(evidence));
if (result !== 'pass') process.exitCode = 1;
