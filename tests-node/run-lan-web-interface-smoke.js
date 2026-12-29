import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createPrivateKey, X509Certificate } from 'node:crypto';
import https from 'node:https';
import net from 'node:net';
import { createLanAccessPolicy } from '../src/platform/lan-web-access-policy.js';
import { listLanInterfaces, startLanWebServer } from '../src/platform/lan-web-server.js';

// 実アダプターへの一時待受は個別承認後だけ実行する。
if (process.env.ATARAXIA_LAN_SMOKE_APPROVED !== '1') {
  throw new Error('LAN interface smoke requires explicit approval.');
}
const address = listLanInterfaces().map(item => item.address).find(item =>
  /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/u.test(item));
if (!address) throw new Error('Private IPv4 LAN interface unavailable.');

// 証明書と鍵はメモリ内だけに保持し、証明書ストアを変更しない。
const script = `
$ErrorActionPreference = 'Stop'
$rsa = [System.Security.Cryptography.RSACng]::new(2048)
try {
  $request = [System.Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=localhost', $rsa,
    [System.Security.Cryptography.HashAlgorithmName]::SHA256, [System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
  $cert = $request.CreateSelfSigned([DateTimeOffset]::UtcNow.AddMinutes(-5), [DateTimeOffset]::UtcNow.AddHours(1))
  try {
    $p = $rsa.ExportParameters($true)
    $key = @{}
    foreach ($name in @('Modulus','Exponent','D','P','Q','DP','DQ','InverseQ')) {
      $key[$name] = [Convert]::ToBase64String($p.$name)
    }
    @{ key = $key; cert = [Convert]::ToBase64String($cert.RawData) } | ConvertTo-Json -Compress
  } finally { $cert.Dispose() }
} finally { $rsa.Dispose() }
`;
const material = JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script],
  { encoding: 'utf8', timeout: 15000, windowsHide: true }));
const base64url = value => Buffer.from(value, 'base64').toString('base64url');
const fields = { n: 'Modulus', e: 'Exponent', d: 'D', p: 'P', q: 'Q', dp: 'DP', dq: 'DQ', qi: 'InverseQ' };
const jwk = { kty: 'RSA', ...Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, base64url(material.key[v])])) };
const key = createPrivateKey({ key: jwk, format: 'jwk' }).export({ type: 'pkcs8', format: 'pem' });
const cert = new X509Certificate(Buffer.from(material.cert, 'base64')).toString();
const port = await new Promise((resolve, reject) => {
  const reservation = net.createServer();
  reservation.once('error', reject);
  reservation.listen(0, '127.0.0.1', () => {
    const value = reservation.address().port;
    reservation.close(error => error ? reject(error) : resolve(value));
  });
});
const policy = createLanAccessPolicy({ initial: { addresses: [{ address, enabled: true }] } });
const token = policy.issue({ id: 'smoke', name: 'Synthetic viewer', address, expiresAt: Date.now() + 60000 });
let server;
const deadline = setTimeout(() => {
  process.stderr.write('LAN smoke exceeded its time limit.\n');
  process.exit(1);
}, 120000);
deadline.unref();
try {
  server = await startLanWebServer({ address, port, key, cert, policy,
    assets: new Map([['/', { type: 'text/plain', body: Buffer.from('synthetic') }]]),
    ports: { listProjects: async () => ['synthetic'], listSessions: async () => [],
      getConversation: async () => null, getLocale: async () => 'ja' } });
  const send = (path, authorization, origin = server.origin) => new Promise((resolve, reject) => {
    const request = https.request({ hostname: address, localAddress: address, servername: 'localhost', port, path,
      ca: cert, agent: false, headers: { host: new URL(server.origin).host, ...(authorization ? { authorization } : {}), origin } }, response => {
      response.resume(); response.once('end', () => resolve(response.statusCode));
    });
    request.setTimeout(5000, () => request.destroy(new Error('LAN smoke request timed out.')));
    request.once('error', reject); request.end();
  });
  assert.equal(await send('/'), 200);
  assert.equal(await send('/api/projects', 'Bearer ' + token), 200);
  assert.equal(await send('/api/projects', 'Bearer invalid'), 401);
  assert.equal(await send('/api/projects', 'Bearer ' + token, 'https://attacker.example'), 403);
  policy.revoke('smoke');
  assert.equal(await send('/api/projects', 'Bearer ' + token), 401);
  process.stdout.write(JSON.stringify({ result: 'pass', transport: 'TLS', interface: 'private IPv4' }) + '\n');
} finally {
  try { await server?.close(); } finally { clearTimeout(deadline); }
}
