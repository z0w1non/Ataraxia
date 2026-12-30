import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createGeneratedVideoStorage } from '../../src/platform/generated-video-storage.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

test('Wan 動画の生成条件と VAE 指紋を保持し不一致を拒否する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const file = path.join(isolated.root, 'input.mp4');
    await writeFile(file, Buffer.from('000000186674797069736f6d73796e746865746963', 'hex'));
    const storage = createGeneratedVideoStorage({ root: path.join(isolated.root, 'videos'), canRead: async () => true });
    const settings = { modelId: 'wan22-ti2v-5b', prompt: 'Synthetic', negative: '', width: 512, height: 320,
      frames: 17, steps: 20, seed: 123, cfg: 5 };
    const generation = { modelId: settings.modelId, modelSha256: 'a'.repeat(64), encoderSha256: 'b'.repeat(64),
      vaeSha256: 'c'.repeat(64), settings };
    await assert.rejects(storage.save({ file, generation: { ...generation, vaeSha256: undefined } }));
    await assert.rejects(storage.save({ file, generation: { ...generation, settings: { ...settings, modelId: undefined } } }));
    await storage.save({ file, generation });
    const [record] = await storage.list();
    assert.deepEqual(record.generation.settings, settings);
    assert.equal(record.generation.vaeSha256, generation.vaeSha256);
  } finally { isolated.cleanup(); }
});

test('動画保存一覧は既定の上限を超える素材を指定ページで取得する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const file = path.join(isolated.root, 'input.mp4');
    await writeFile(file, Buffer.from('\x00\x00\x00\x18ftypisomsynthetic', 'binary'));
    const store = createGeneratedVideoStorage({ root: path.join(isolated.root, 'videos'), canRead: async () => true });
    for (let i = 0; i < 51; i++) await store.save({ file });
    const first = await store.list(), next = await store.list({ offset: 50, limit: 50 });
    assert.equal(first.length, 50); assert.equal(next.length, 1);
    assert.equal(new Set([...first, ...next].map(record => record.id)).size, 51);
    await writeFile(path.join(isolated.root, 'videos', first[0].id + '.mp4'), 'corrupt');
    const damaged = await store.list({ offset: 0, limit: 50, withNextOffset: true });
    assert.equal(damaged.records.length, 49); assert.equal(damaged.nextOffset, 50);
    assert.equal((await store.list({ offset: damaged.nextOffset, limit: 50, withNextOffset: true })).records.length, 1);
    await assert.rejects(store.list({ limit: 0 }));
  } finally { isolated.cleanup(); }
});

test('動画のお気に入り保存中の取消は古い記録で上書きされない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  const context = new AsyncLocalStorage();
  let enter, release, released = false, overlap = false, reads = 0;
  const entered = new Promise(resolve => { enter = resolve; });
  const gate = new Promise(resolve => { release = () => { released = true; resolve(); }; });
  try {
    const file = path.join(isolated.root, 'input.mp4');
    await writeFile(file, Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisomsynthetic')]));
    const storage = createGeneratedVideoStorage({ root: path.join(isolated.root, 'videos'), canRead: async () => {
      if (context.getStore() === 'favorite' && ++reads === 3) { enter(); await gate; }
      if (context.getStore() === 'revoke' && !released) overlap = true;
      return true;
    } });
    const ref = await storage.save({ file });
    const favorite = context.run('favorite', () => storage.setFavorite(ref, true));
    await entered;
    const revoke = context.run('revoke', () => storage.revoke(ref));
    await new Promise(resolve => setImmediate(resolve));
    release();
    const outcomes = await Promise.allSettled([favorite, revoke]);
    assert.equal(overlap, false);
    assert.ok(outcomes.every(result => result.status === 'fulfilled'));
    await assert.rejects(storage.read(ref), /revoked/u);
    assert.deepEqual(await storage.list(), []);
  } finally { release(); isolated.cleanup(); }
});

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

test('動画の派生保存中に元動画の権限が取り消された場合は成果を残さない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const file = path.join(isolated.root, 'input.mp4'), root = path.join(isolated.root, 'videos');
    await writeFile(file, Buffer.from('\x00\x00\x00\x18ftypisomsynthetic', 'binary'));
    let checks = 0, revokeAt = Infinity;
    const storage = createGeneratedVideoStorage({ root, canRead: async () => ++checks < revokeAt });
    const parent = await storage.save({ file });
    const before = (await readdir(root)).sort();
    for (const phase of [3, 4]) {
      checks = 0; revokeAt = phase;
      await assert.rejects(storage.save({ file, parent }), /authorized/u);
      assert.deepEqual((await readdir(root)).sort(), before);
    }
  } finally { isolated.cleanup(); }
});

test('動画一覧は検証済み生成条件を公開し参照画像の識別子を含めない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const file = path.join(isolated.root, 'input.mp4'), root = path.join(isolated.root, 'videos');
    await writeFile(file, Buffer.from('\x00\x00\x00\x18ftypisomsynthetic', 'binary'));
    const storage = createGeneratedVideoStorage({ root, canRead: async () => true });
    const settings = { prompt: 'Synthetic', negative: '', width: 512, height: 320, frames: 17, steps: 8, seed: 123, cfg: 3 };
    const generation = { modelId: 'ltxv-2b-098-fp8', modelVersion: '0.9.8', modelSha256: 'a'.repeat(64), encoderSha256: 'b'.repeat(64), settings,
      image: { kind: 'image', id: '12345678-1234-4234-8234-123456789abc', sha256: 'c'.repeat(64) } };
    await storage.save({ file, generation: { ...generation, transform: { start: 1, strength: 0.65 } } });
    const [record] = await storage.list();
    assert.deepEqual(record.generation.settings, settings);
    assert.equal(record.generation.modelId, generation.modelId);
    assert.equal(record.generation.modelVersion, generation.modelVersion);
    assert.equal(record.generation.image, undefined);
    assert.equal(record.recipeSources, undefined);
    assert.deepEqual((await storage.list({ includeRecipeSources: true }))[0].recipeSources.image, generation.image);
    assert.deepEqual(record.generation.transform, { start: 1, strength: 0.65 });
  } finally { isolated.cleanup(); }
});
