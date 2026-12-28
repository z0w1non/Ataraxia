import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createGeneratedVideoStorage } from '../../src/platform/generated-video-storage.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

test('派生動画は指紋と参照権限を照合し、拒否と改変を検出する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const file = path.join(isolated.root, 'input.mp4'), root = path.join(isolated.root, 'videos');
    await writeFile(file, Buffer.from('\x00\x00\x00\x18ftypisomsynthetic', 'binary'));
    let allowed = true;
    const storage = createGeneratedVideoStorage({ root, canRead: async () => allowed });
    const originSession = { project: 'Sample', session: 'session-test' };
    const ref = await storage.save({ file, metadata: { streams: [{ codec_type: 'video' }] }, originSession });
    const result = await storage.read(ref);
    assert.equal(result.sha256, ref.sha256);
    const manifest = JSON.parse(await readFile(path.join(root, ref.id + '.json'), 'utf8'));
    assert.equal(manifest.id, ref.id); assert.equal(manifest.parent, null);
    assert.deepEqual(manifest.originSession, originSession);
    assert.deepEqual((await storage.list())[0].originSession, originSession);
    await assert.rejects(storage.save({ file, originSession: { project: '../bad', session: 'session-test' } }));
    assert.deepEqual((await storage.list()).map(({ id, sha256 }) => ({ id, sha256 })), [{ id: ref.id, sha256: ref.sha256 }]);
    assert.equal(await storage.setFavorite(ref, true), true);
    assert.equal((await storage.list())[0].favorite, true);
    allowed = false;
    await assert.rejects(storage.read(ref), /authorized/u);
    await assert.rejects(storage.setFavorite(ref, false), /authorized/u);
    allowed = true;
    await assert.rejects(storage.setFavorite(ref, 'true'));
    assert.equal(await storage.setFavorite(ref, false), false);
    const child = await storage.save({ file, parent: ref });
    assert.deepEqual((await storage.list()).find(item => item.id === child.id).originSession, originSession);
    assert.equal(await storage.revoke(ref), true);
    await assert.rejects(storage.read(ref), /revoked/u);
    await assert.rejects(storage.save({ file, parent: ref }), /revoked/u);
    assert.deepEqual((await storage.list()).map(record => [record.id, record.parent]), [[child.id, null]]);
    const childFile = (await storage.read(child)).path;
    await writeFile(childFile, Buffer.from('\x00\x00\x00\x18ftypisomchanged', 'binary'));
    await assert.rejects(storage.read(child), /integrity/u);
    assert.deepEqual(await storage.list(), []);
    await assert.rejects(storage.read({ ...ref, id: '../escape' }));
  } finally { isolated.cleanup(); }
});

test('動画保存は参照中の権限取消と不正形式を拒否する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const file = path.join(isolated.root, 'input.mp4'), root = path.join(isolated.root, 'videos');
    await writeFile(file, 'invalid video');
    let calls = 0;
    const storage = createGeneratedVideoStorage({ root, canRead: async () => ++calls === 1 });
    await assert.rejects(storage.save({ file }), /MP4/u);
    await writeFile(file, Buffer.from('\x00\x00\x00\x18ftypisomsynthetic', 'binary'));
    const ref = await storage.save({ file });
    await assert.rejects(storage.read(ref), /authorized/u);
  } finally { isolated.cleanup(); }
});

test('動画一覧は検証済み生成条件を公開し参照画像の識別子を含めない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const file = path.join(isolated.root, 'input.mp4'), root = path.join(isolated.root, 'videos');
    await writeFile(file, Buffer.from('\x00\x00\x00\x18ftypisomsynthetic', 'binary'));
    const storage = createGeneratedVideoStorage({ root, canRead: async () => true });
    const settings = { prompt: 'Synthetic', negative: '', width: 512, height: 320, frames: 17, steps: 8, seed: 123, cfg: 3 };
    const generation = { modelId: 'ltxv-2b-098-fp8', modelSha256: 'a'.repeat(64), encoderSha256: 'b'.repeat(64), settings,
      image: { kind: 'image', id: '12345678-1234-4234-8234-123456789abc', sha256: 'c'.repeat(64) } };
    await storage.save({ file, generation: { ...generation, transform: { start: 1, strength: 0.65 } } });
    const [record] = await storage.list();
    assert.deepEqual(record.generation.settings, settings);
    assert.equal(record.generation.modelId, generation.modelId);
    assert.equal(record.generation.image, undefined);
    assert.equal(record.recipeSources, undefined);
    assert.deepEqual((await storage.list({ includeRecipeSources: true }))[0].recipeSources.image, generation.image);
    assert.deepEqual(record.generation.transform, { start: 1, strength: 0.65 });
  } finally { isolated.cleanup(); }
});
