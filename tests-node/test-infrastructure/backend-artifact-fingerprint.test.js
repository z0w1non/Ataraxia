import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createTestUserDataEnvironment } from './test-user-data-environment.js';
import { fingerprintBackendArtifactStream, fingerprintBackendArtifactFile, compareBackendArtifactFingerprints,
  sameBackendArtifactFileIdentity } from '../../scripts/backend-artifact-fingerprint.js';

test('Windowsのパス属性で欠けるデバイス番号だけを許容し識別子と更新を照合する', () => {
  const file = { dev: 10n, ino: 9007199254740993n, size: 12n, mtimeNs: 123n,
    isFile: () => true, isSymbolicLink: () => false };
  const pathStat = { ...file, dev: 0n };
  assert.equal(sameBackendArtifactFileIdentity(pathStat, file, 'win32'), true);
  assert.equal(sameBackendArtifactFileIdentity(pathStat, file, 'linux'), false);
  for (const change of [{ dev: 11n }, { ino: 9007199254740992n }, { size: 13n }, { mtimeNs: 124n },
    { isSymbolicLink: () => true }, { isFile: () => false }]) {
    assert.equal(sameBackendArtifactFileIdentity(file, { ...file, ...change }, 'win32'), false);
  }
  assert.equal(sameBackendArtifactFileIdentity({ ...file, ino: 0n }, { ...file, ino: 0n }, 'win32'), false);
});

test('分割されたGGUFとPEを全バイトで指紋化し形式違いを拒否する', async () => {
  const gguf = Buffer.alloc(32); gguf.write('GGUF'); gguf.writeUInt32LE(3, 4); gguf[20] = 42;
  const pe = Buffer.alloc(160); pe.write('MZ'); pe.writeUInt32LE(80, 60); pe.write('PE\0\0', 80, 'binary');
  const chunks = async function* (bytes) { yield bytes.subarray(0, 3); yield bytes.subarray(3, 65); yield bytes.subarray(65); };
  for (const [bytes, format] of [[gguf, 'gguf'], [pe, 'pe']]) {
    const result = await fingerprintBackendArtifactStream(chunks(bytes), format);
    assert.deepEqual(result, { format, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
  }
  await assert.rejects(fingerprintBackendArtifactStream(chunks(gguf), 'pe'), /format/i);
  gguf.writeUInt32LE(1, 4);
  await assert.rejects(fingerprintBackendArtifactStream(chunks(gguf), 'gguf'), /format/i);
});

test('比較計画と全実行物の指紋が一致しない場合は確認済みにしない', () => {
  const hash = 'a'.repeat(64), other = 'b'.repeat(64);
  const plan = { model_sha256: hash, servers: { koboldcpp: { sha256: hash }, llama_cpp: { sha256: other } } };
  const evidence = { model: { format: 'gguf', bytes: 32, sha256: hash }, koboldcpp: { format: 'pe', bytes: 160, sha256: hash },
    llama_cpp: { format: 'pe', bytes: 160, sha256: other } };
  assert.equal(compareBackendArtifactFingerprints(plan, evidence).status, 'matched');
  assert.equal(compareBackendArtifactFingerprints(plan, { ...evidence, model: { ...evidence.model, sha256: other } }).status, 'mismatch');
  assert.equal(compareBackendArtifactFingerprints(plan, {}).status, 'unconfirmed');
});

test('所有する合成実行物だけを指紋化し絶対パスと形式を検証する', async () => {
  const owned = createTestUserDataEnvironment(process.cwd());
  try {
    const model = path.join(owned.root, 'model.gguf'), executable = path.join(owned.root, 'server.exe');
    const gguf = Buffer.alloc(16); gguf.write('GGUF'); gguf.writeUInt32LE(3, 4);
    const pe = Buffer.alloc(100); pe.write('MZ'); pe.writeUInt32LE(80, 60); pe.write('PE\0\0', 80, 'binary');
    await writeFile(model, gguf); await writeFile(executable, pe);
    const actual = await fingerprintBackendArtifactFile(model, 'gguf');
    assert.equal(actual.sha256, createHash('sha256').update(gguf).digest('hex'));
    await assert.rejects(fingerprintBackendArtifactFile('relative.gguf', 'gguf'));
    await assert.rejects(fingerprintBackendArtifactFile(model, 'pe'));
    await assert.rejects(fingerprintBackendArtifactFile(model, 'gguf', { signal: AbortSignal.abort() }));
    const cli = spawnSync(process.execPath, ['scripts/backend-artifact-fingerprint.js', model, executable, executable], { encoding: 'utf8' });
    assert.equal(cli.status, 0, cli.stderr);
    assert.deepEqual(JSON.parse(cli.stdout).model, actual);
    assert.ok(!cli.stdout.includes(owned.root));
    assert.equal(spawnSync(process.execPath, ['scripts/backend-artifact-fingerprint.js'], { encoding: 'utf8' }).status, 2);
  } finally { owned.cleanup(); }
});
