import assert from 'node:assert/strict';
import { createServer, request as httpsRequest } from 'node:https';
import { once } from 'node:events';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, X509Certificate } from 'node:crypto';
import { Readable } from 'node:stream';
import { createRemoteMediaHttpPort } from '../src/platform/remote-media-http-port.js';
import { createRemoteMediaRuntime } from '../src/composition/remote-media-runtime.js';
import { createRemoteMediaArtifactStorage } from '../src/platform/remote-media-artifact-storage.js';
import { createTestUserDataEnvironment } from './test-infrastructure/test-user-data-environment.js';
import { syntheticFace } from '../scripts/synthetic-lip-sync-face.js';

if (process.argv[2] !== '--loopback-only') throw new Error('明示実行が必要です。');
const origin = 'https://media.example.test';
const id = '12345678-1234-4234-8234-123456789abc';
const calls = [];
let workflow = false, corruptArtifact = false, receipt;
const artifactBytes = syntheticFace(64);
const artifact = { kind: 'image', bytes: artifactBytes.length,
  sha256: createHash('sha256').update(artifactBytes).digest('hex') };
if (process.platform !== 'win32') throw new Error('Windows 検証が必要です。');
// 証明書はメモリ内だけで作成し、信頼ストアは変更しない。
const passphrase = randomBytes(32).toString('hex');
const certificateScript = `
$ErrorActionPreference = 'Stop'
$rsa = [System.Security.Cryptography.RSACng]::new(2048)
try {
  $request = [System.Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=localhost', $rsa,
    [System.Security.Cryptography.HashAlgorithmName]::SHA256, [System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
  $cert = $request.CreateSelfSigned([DateTimeOffset]::UtcNow.AddMinutes(-5), [DateTimeOffset]::UtcNow.AddHours(1))
  try {
    $pfx = $cert.Export([System.Security.Cryptography.X509Certificates.X509ContentType]::Pfx, $env:ATARAXIA_TEST_PFX_PASSWORD)
    @{ pfx = [Convert]::ToBase64String($pfx); cert = [Convert]::ToBase64String($cert.RawData) } | ConvertTo-Json -Compress
  } finally { $cert.Dispose() }
} finally { $rsa.Dispose() }
`;
const material = JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', certificateScript], {
  encoding: 'utf8', timeout: 15000, windowsHide: true, env: { ...process.env, ATARAXIA_TEST_PFX_PASSWORD: passphrase }
}));
const ca = new X509Certificate(Buffer.from(material.cert, 'base64')).toString();
const server = createServer({ pfx: Buffer.from(material.pfx, 'base64'), passphrase, minVersion: 'TLSv1.2' }, async (request, response) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  calls.push({ method: request.method, path: request.url, authorization: request.headers.authorization,
    idempotency: request.headers['idempotency-key'], body: Buffer.concat(chunks).toString() });
  if (workflow) {
    if (request.method === 'POST' && request.url === '/v1/media/jobs') {
      const body = JSON.parse(Buffer.concat(chunks).toString());
      receipt = { id: body.id, currency: body.currency, costMinor: 0, status: 'completed', artifact };
      // 受付後の応答喪失を再現し、再送せずに復旧できることを確認する。
      response.destroy(); return;
    }
    if (request.url.endsWith('/artifact')) {
      const bytes = Buffer.from(artifactBytes);
      if (corruptArtifact) bytes[bytes.length - 1] ^= 1;
      response.end(bytes); return;
    }
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify(request.url.endsWith('/cancel') ? { ...receipt, status: 'cancelled' } : receipt));
    return;
  }
  if (request.url.endsWith('/artifact')) { response.end(Buffer.from([1, 2, 3])); return; }
  response.setHeader('content-type', 'application/json');
  response.end(JSON.stringify({ id, status: request.url.endsWith('/cancel') ? 'cancelled' : 'completed' }));
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
  const address = server.address();
  assert.equal(address.address, '127.0.0.1');
  // 本番の許可先検査を通った要求だけを所有するループバック待受へ写す。
  const fetchImpl = (url, options) => {
      const parsed = new URL(url);
      assert.equal(parsed.origin, origin);
      assert.equal(options.redirect, 'error');
      return new Promise((resolve, reject) => {
        const request = httpsRequest({ hostname: '127.0.0.1', servername: 'localhost', port: address.port,
          path: parsed.pathname, method: options.method, headers: options.headers, ca, agent: false, signal: options.signal }, response => {
          resolve(new Response(Readable.toWeb(response), { status: response.statusCode, headers: response.headers }));
        });
        request.once('error', reject); request.end(options.body);
      });
    };
  const port = createRemoteMediaHttpPort({ allowedOrigins: [origin], getToken: async () => 'synthetic-token', fetchImpl });
  const request = { origin, id };
  assert.equal((await port.submit({ ...request, kind: 'image' })).status, 'completed');
  assert.equal((await port.lookup(request)).status, 'completed');
  assert.equal((await port.cancel(request)).status, 'cancelled');
  assert.deepEqual(await port.download(request), Buffer.from([1, 2, 3]));
  await assert.rejects(port.lookup({ ...request, origin: 'https://other.example.test' }));
  assert.equal(calls.length, 4);
  assert.deepEqual(calls.map(call => call.method), ['POST', 'GET', 'POST', 'GET']);
  assert.ok(calls.every(call => call.authorization === 'Bearer synthetic-token'));
  assert.equal(calls[0].idempotency, id);
  assert.deepEqual(JSON.parse(calls[0].body), { id, kind: 'image' });
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    workflow = true;
    let allowed = true;
    const operations = [];
    const options = { directory: isolated.root, fetchImpl,
      authorize: async detail => { operations.push(detail.operation ?? 'submit'); return allowed; },
      saveArtifact: createRemoteMediaArtifactStorage({ directory: isolated.root,
        getVideoTools: async () => { throw new Error('Unexpected video.'); } }) };
    const started = await createRemoteMediaRuntime(options).start({ origin, payload: { prompt: 'synthetic' },
      maxCostMinor: 0, currency: 'USD' });
    assert.equal(started.uncertain, true);
    const restarted = createRemoteMediaRuntime(options), ref = { id: started.id, origin };
    const before = calls.length;
    allowed = false;
    assert.equal((await restarted.list()).records[0].id, started.id);
    assert.equal(await restarted.inspect(ref), null);
    assert.equal(calls.length, before);
    allowed = true;
    assert.equal((await restarted.inspect(ref)).status, 'completed');
    corruptArtifact = true;
    await assert.rejects(restarted.receive(ref), /integrity failed/);
    corruptArtifact = false;
    const saved = await restarted.receive(ref);
    assert.equal(saved.kind, 'image'); assert.equal(saved.sha256, artifact.sha256);
    assert.deepEqual(operations, ['submit', 'lookup', 'lookup', 'lookup', 'download', 'lookup', 'download']);
    assert.equal(calls.filter(call => call.path === '/v1/media/jobs').length, 2);
  } finally { isolated.cleanup(); }
  console.log(JSON.stringify({ result: 'pass', transport: 'owned-loopback-https', requests: calls.length, restartRecovery: true,
    externalRequests: 0, tlsVerified: true, corruptedArtifactRejected: true, externalOriginVerified: false }));
} finally {
  server.closeAllConnections();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}
