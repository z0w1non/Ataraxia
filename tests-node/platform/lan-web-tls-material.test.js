import test from 'node:test';
import assert from 'node:assert/strict';
import { X509Certificate, createPrivateKey, randomUUID } from 'node:crypto';
import { createSecureContext } from 'node:tls';
import { mkdtemp, readFile, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { generateLanWebTlsMaterial, saveLanWebTlsMaterial } from '../../src/platform/lan-web-tls-material.js';

test('自己署名証明書は待受IPを含み、秘密鍵と一致し、TLSで利用できる', async () => {
  for (const address of ['192.0.2.1', '2001:db8::1']) {
    const material = await generateLanWebTlsMaterial(address);
    const cert = new X509Certificate(material.certificate);
    assert.equal(cert.checkIP(address), address);
    assert.equal(cert.checkPrivateKey(createPrivateKey(material.privateKey)), true);
    assert.equal(cert.verify(cert.publicKey), true);
    assert.equal(cert.ca, false);
    assert.equal(cert.fingerprint256, material.fingerprint);
    assert.ok(material.expiresAt > Date.now());
    assert.doesNotThrow(() => createSecureContext({ cert: material.certificate, key: material.privateKey }));
  }
  await assert.rejects(generateLanWebTlsMaterial('not-an-ip'), TypeError);
});

test('生成した証明書と鍵は新規の専用領域にだけ保存する', async () => {
  const id = randomUUID();
  const root = await mkdtemp(path.join(tmpdir(), 'ataraxia-lan-tls-' + id + '-'));
  let pair;
  try {
    const material = await generateLanWebTlsMaterial('192.0.2.1');
    pair = await saveLanWebTlsMaterial(root, id, material);
    assert.equal(await readFile(pair.certificatePath, 'utf8'), material.certificate);
    assert.equal(await readFile(pair.keyPath, 'utf8'), material.privateKey);
    await assert.rejects(saveLanWebTlsMaterial(root, id, material), { code: 'EEXIST' });
  } finally {
    if (pair) await pair.cleanup();
    await rmdir(root);
  }
});
