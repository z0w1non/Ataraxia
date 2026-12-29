import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes, X509Certificate } from 'node:crypto';
import https from 'node:https';
import { createLanAccessPolicy } from '../src/platform/lan-web-access-policy.js';
import { createLanWebRequestHandler } from '../src/platform/lan-web-server.js';
import { createLocalWebRequestApplication } from '../src/application/local-web-request-application.js';
import { generateLanWebTlsMaterial } from '../src/platform/lan-web-tls-material.js';

// 証明書はメモリ内だけで作成し、OSの証明書ストアには登録しない。
const passphrase = randomBytes(32).toString('hex');
const script = `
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
const material = JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
  encoding: 'utf8', timeout: 15000, windowsHide: true, env: { ...process.env, ATARAXIA_TEST_PFX_PASSWORD: passphrase },
}));
const ca = new X509Certificate(Buffer.from(material.cert, 'base64')).toString();
let time = Date.now(), waitForAuthorization = false, authorizationStarted, finishAuthorization;
const policy = createLanAccessPolicy({ now: () => time, initial: { addresses: [{ address: '127.0.0.1', enabled: true }] } });
const editor = policy.issue({ id: 'editor', name: 'Synthetic editor', address: '127.0.0.1', requests: true, expiresAt: time + 60000 });
const viewer = policy.issue({ id: 'viewer', name: 'Synthetic viewer', address: '127.0.0.1', expiresAt: time + 60000 });
let handler, submissions = 0, disposals = 0, runningSignal;
const server = https.createServer({ pfx: Buffer.from(material.pfx, 'base64'), passphrase, minVersion: 'TLSv1.2' },
  (req, res) => handler.handle(req, res));
try {
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const port = server.address().port, origin = 'https://localhost:' + port;
  handler = createLanWebRequestHandler({ origin, policy, assets: new Map([['/', { type: 'text/plain', body: Buffer.from('synthetic') }]]),
    ports: { listProjects: async () => ['synthetic'], listSessions: async () => [], getConversation: async () => null, getLocale: async () => 'ja' },
    createRequests: () => {
      const app = createLocalWebRequestApplication({ now: () => time,
        authorize: () => waitForAuthorization ? new Promise(resolve => {
          finishAuthorization = resolve; authorizationStarted();
        }) : true,
        run: ({ request, signal }) => {
          submissions++;
          if (request !== 'synthetic long request') return {};
          runningSignal = signal;
          return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
        } });
      return { ...app, dispose: async () => { disposals++; await app.dispose(); } };
    } });
  const send = (path, { token = editor, method = 'GET', headers = {}, body = '{}' } = {}) => new Promise((resolve, reject) => {
    const request = https.request({ hostname: '127.0.0.1', servername: 'localhost', port, path, method, ca, agent: false,
      headers: { host: 'localhost:' + port, authorization: 'Bearer ' + token, ...headers } }, response => {
      response.resume(); response.once('end', () => resolve(response.statusCode));
    });
    request.setTimeout(5000, () => request.destroy(new Error('Request timed out.')));
    request.once('error', reject); request.end(method === 'POST' ? body : undefined);
  });
  assert.equal(await send('/'), 200);
  assert.equal(await send('/api/projects'), 200);
  assert.equal(await send('/api/projects', { token: 'invalid' }), 401);
  assert.equal(await send('/api/projects', { headers: { origin: 'https://attacker.example' } }), 403);
  const update = { method: 'POST', headers: { origin, 'content-type': 'application/json' } };
  assert.equal(await send('/api/request/submit', { ...update, token: viewer }), 405);
  const input = { project: 'synthetic', session: 'synthetic', id: '123e4567-e89b-42d3-a456-426614174000',
    issuedAt: time, request: 'synthetic request' };
  assert.equal(await send('/api/request/submit', { ...update, body: JSON.stringify(input) }), 200);
  assert.equal(await send('/api/request/submit', { ...update, body: JSON.stringify({ ...input,
    id: '123e4567-e89b-42d3-a456-426614174002', request: 'synthetic long request' }) }), 200);
  let expiryTimeout;
  const stopped = Promise.race([new Promise(resolve => runningSignal.addEventListener('abort', resolve, { once: true })),
    new Promise((_, reject) => { expiryTimeout = setTimeout(() => reject(new Error('Running request did not stop.')), 3500); })]);
  waitForAuthorization = true;
  const started = new Promise(resolve => { authorizationStarted = resolve; });
  const pending = send('/api/request/submit', { ...update,
    body: JSON.stringify({ ...input, id: '123e4567-e89b-42d3-a456-426614174001' }) });
  await started;
  time += 60001;
  finishAuthorization(true);
  assert.equal(await pending, 401);
  try { await stopped; } finally { clearTimeout(expiryTimeout); }
  assert.equal(runningSignal.aborted, true);
  policy.revoke('editor'); await handler.dispose();
  assert.equal(await send('/api/request/submit', update), 401);
  assert.equal(submissions, 2); assert.equal(disposals, 1);
  process.stdout.write(JSON.stringify({ result: 'pass', transport: 'TLS', bind: '127.0.0.1', submissions, disposals }) + '\n');
} finally {
  await handler?.dispose();
  if (server.listening) await new Promise((resolve, reject) => { server.close(error => error ? reject(error) : resolve()); server.closeAllConnections(); });
}

// 生成した IP SAN と秘密鍵を実際の TLS 接続でも確認する。信頼はこの要求だけに限定する。
const generated = await generateLanWebTlsMaterial('127.0.0.1');
const generatedServer = https.createServer({ cert: generated.certificate, key: generated.privateKey }, (_req, res) => res.end('synthetic'));
try {
  await new Promise((resolve, reject) => {
    generatedServer.once('error', reject); generatedServer.listen(0, '127.0.0.1', resolve);
  });
  const status = await new Promise((resolve, reject) => {
    const request = https.get({ hostname: '127.0.0.1', port: generatedServer.address().port,
      ca: generated.certificate, agent: false }, response => {
      response.resume(); response.once('end', () => resolve(response.statusCode));
    });
    request.setTimeout(5000, () => request.destroy(new Error('Request timed out.')));
    request.once('error', reject);
  });
  assert.equal(status, 200);
} finally {
  if (generatedServer.listening) await new Promise(resolve => { generatedServer.close(resolve); generatedServer.closeAllConnections(); });
}
