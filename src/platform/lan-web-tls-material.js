import { generateKeyPair, randomBytes, X509Certificate, createPrivateKey, sign } from 'node:crypto';
import { promisify } from 'node:util';
import { mkdir, open, unlink, rmdir } from 'node:fs/promises';
import path from 'node:path';
import { normalizeLanAddress } from './lan-web-access-policy.js';

const generatePair = promisify(generateKeyPair);
const length = size => {
  if (size < 128) return Buffer.from([size]);
  const bytes = [];
  for (let n = size; n; n >>>= 8) bytes.unshift(n & 255);
  return Buffer.from([0x80 | bytes.length, ...bytes]);
};
const der = (tag, ...parts) => {
  const body = Buffer.concat(parts);
  return Buffer.concat([Buffer.from([tag]), length(body.length), body]);
};
const sequence = (...parts) => der(0x30, ...parts);
const oid = hex => der(0x06, Buffer.from(hex, 'hex'));
const integer = bytes => {
  while (bytes.length > 1 && bytes[0] === 0 && !(bytes[1] & 0x80)) bytes = bytes.subarray(1);
  return der(0x02, bytes[0] & 0x80 ? Buffer.concat([Buffer.from([0]), bytes]) : bytes);
};
const bitString = (bytes, unused = 0) => der(0x03, Buffer.from([unused]), bytes);
const algorithm = () => sequence(oid('2a864886f70d01010b'), der(0x05));
const extension = (id, value, critical = false) => sequence(oid(id), ...(critical ? [der(0x01, Buffer.from([0xff]))] : []),
  der(0x04, value));

function addressBytes(address) {
  const normalized = normalizeLanAddress(address);
  if (!normalized) throw new TypeError('Invalid certificate address.');
  if (!normalized.includes(':')) return Buffer.from(normalized.split('.').map(Number));
  const [left, right] = normalized.split('::');
  const head = left ? left.split(':') : [], tail = right ? right.split(':') : [];
  const words = right === undefined ? head : [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail];
  const bytes = Buffer.alloc(16);
  words.forEach((word, index) => bytes.writeUInt16BE(parseInt(word, 16), index * 2));
  return bytes;
}

function time(date) {
  const year = date.getUTCFullYear();
  const iso = date.toISOString().replace(/[-:]/gu, '').replace('T', '').replace(/\.\d{3}Z$/u, 'Z');
  return der(year >= 1950 && year < 2050 ? 0x17 : 0x18, Buffer.from(year >= 1950 && year < 2050 ? iso.slice(2) : iso, 'ascii'));
}

// Windows の外部コマンドや証明書ストアを使わず、TLS サーバー用の自己署名証明書を作る。
export async function generateLanWebTlsMaterial(address, { now = Date.now } = {}) {
  const ip = addressBytes(address);
  const { publicKey, privateKey } = await generatePair('rsa', { modulusLength: 3072,
    publicKeyEncoding: { type: 'spki', format: 'der' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  const name = sequence(der(0x31, sequence(oid('550403'), der(0x0c, Buffer.from('Ataraxia LAN')))));
  const start = now() - 300_000, end = now() + 365 * 86400_000;
  const extensions = der(0xa3, sequence(
    extension('551d13', sequence(), true),
    extension('551d0f', bitString(Buffer.from([0xa0]), 5), true),
    extension('551d25', sequence(oid('2b06010505070301'))),
    extension('551d11', sequence(der(0x87, ip)))
  ));
  const tbs = sequence(der(0xa0, integer(Buffer.from([2]))), integer(randomBytes(16)), algorithm(), name,
    sequence(time(new Date(start)), time(new Date(end))), name, publicKey, extensions);
  const certificateDer = sequence(tbs, algorithm(), bitString(sign('sha256', tbs, privateKey)));
  const certificate = new X509Certificate(certificateDer);
  if (!certificate.verify(certificate.publicKey) || !certificate.checkPrivateKey(createPrivateKey(privateKey))
      || !certificate.checkIP(normalizeLanAddress(address))) throw new Error('Generated certificate validation failed.');
  return { certificate: certificate.toString(), privateKey, fingerprint: certificate.fingerprint256,
    expiresAt: Date.parse(certificate.validTo) };
}

// 新しい専用ディレクトリだけを使用し、既存の証明書と鍵は上書きしない。
export async function saveLanWebTlsMaterial(root, id, material) {
  if (!/^[a-f0-9-]{36}$/u.test(id)) throw new TypeError('Invalid TLS directory ID.');
  await mkdir(root, { recursive: true, mode: 0o700 });
  const directory = path.join(root, id), certificatePath = path.join(directory, 'certificate.pem');
  const keyPath = path.join(directory, 'private-key.pem');
  await mkdir(directory, { mode: 0o700 });
  const owned = [];
  const cleanup = async () => {
    for (const file of owned) await unlink(file);
    await rmdir(directory);
  };
  try {
    for (const [file, value] of [[certificatePath, material.certificate], [keyPath, material.privateKey]]) {
      const handle = await open(file, 'wx', 0o600); owned.push(file);
      try { await handle.writeFile(value); } finally { await handle.close(); }
    }
    return { certificatePath, keyPath, fingerprint: material.fingerprint, expiresAt: material.expiresAt, cleanup };
  } catch (error) { await cleanup().catch(() => {}); throw error; }
}
