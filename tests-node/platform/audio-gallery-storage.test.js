import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';
import { readdir } from 'node:fs/promises';
import { createAudioGalleryStorage } from '../../src/platform/audio-gallery-storage.js';
import { createSyntheticSpeechWave } from '../../src/electron/gui-smoke-speech.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';
import { readAudioGalleryRecipe } from '../../src/domain/audio-gallery-recipe.js';

test('音声保存一覧は既定の上限を超える素材を指定ページで取得する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const store = createAudioGalleryStorage({ root: path.join(isolated.root, 'audio'), canRead: async () => true });
    const bytes = createSyntheticSpeechWave();
    for (let i = 0; i < 101; i++) await store.save(bytes, { kind: 'audio', label: 'Synthetic', source: 'imported' });
    const first = await store.list(), next = await store.list({ offset: 100, limit: 100 });
    assert.equal(first.length, 100); assert.equal(next.length, 1);
    assert.equal(new Set([...first, ...next].map(record => record.id)).size, 101);
    const page = await store.list({ offset: 100, limit: 100, withNextOffset: true });
    assert.equal(page.records.length, 1); assert.equal(page.nextOffset, null);
    await assert.rejects(store.list({ limit: 0 }));
  } finally { isolated.cleanup(); }
});

test('音素材一覧は指紋・権限・お気に入り・派生元の取消を照合する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    let allowed = true;
    const store = createAudioGalleryStorage({ root: path.join(isolated.root, 'audio'), canRead: async () => allowed });
    const bytes = createSyntheticSpeechWave();
    const source = await store.save(bytes, { kind: 'music', label: 'Synthetic', source: 'imported' });
    const child = await store.save(bytes, { kind: 'audio', label: 'Mix', source: 'mix', parents: [source] });
    await store.setFavorite(source, true);
    assert.equal((await store.read(source)).favorite, true);
    assert.equal((await store.list()).length, 2);
    allowed = false;
    await assert.rejects(store.read(source), /authorized/u);
    assert.deepEqual(await store.list(), []);
    allowed = true;
    await store.revoke(source);
    await assert.rejects(store.read(source));
    assert.deepEqual((await store.read(child)).metadata.parents, []);
    assert.deepEqual((await store.list()).map(item => item.id), [child.id]);
    await assert.rejects(store.save(bytes, { kind: 'audio', label: 'Bad', source: 'mix', parents: [source] }));
    await assert.rejects(store.save(new Uint8Array(44), { kind: 'audio', label: 'Bad', source: 'imported' }));
  } finally { isolated.cleanup(); }
});

test('音声の派生保存中に派生元の権限が取り消された場合は成果を公開しない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const root = path.join(isolated.root, 'audio');
    let checks = 0, revokeAt = Infinity;
    const store = createAudioGalleryStorage({ root, canRead: async () => ++checks < revokeAt });
    const bytes = createSyntheticSpeechWave();
    const source = await store.save(bytes, { kind: 'audio', label: 'Source', source: 'imported' });
    const before = (await readdir(root)).sort();
    for (const phase of [2, 3]) {
      checks = 0; revokeAt = phase;
      await assert.rejects(store.save(bytes, { kind: 'audio', label: 'Mix', source: 'mix', parents: [source] }), /authorized/u);
      assert.deepEqual((await readdir(root)).sort(), before);
    }
  } finally { isolated.cleanup(); }
});

test('混合の派生元を取り消すと埋め込まれた参照と再利用条件を公開しない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const store = createAudioGalleryStorage({ root: path.join(isolated.root, 'audio'), canRead: async () => true });
    const bytes = createSyntheticSpeechWave();
    const source = await store.save(bytes, { kind: 'audio', label: 'Source', source: 'imported' });
    const child = await store.save(bytes, { kind: 'audio', label: 'Mix', source: 'mix', parents: [source],
      settings: { normalize: false, tracks: JSON.stringify([{ source, offsetMs: 0, gain: 1, loopMs: null }]) } });
    assert.ok(readAudioGalleryRecipe((await store.read(child)).metadata));
    await store.revoke(source);
    const record = await store.read(child);
    assert.deepEqual(record.metadata.parents, []);
    assert.equal(record.metadata.settings.tracks, undefined);
    assert.equal(readAudioGalleryRecipe(record.metadata), null);
    assert.ok(!JSON.stringify((await store.list())[0]).includes(source.id));
  } finally { isolated.cleanup(); }
});

test('音声のお気に入り保存中の取消は古い記録で上書きされない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  const context = new AsyncLocalStorage();
  let enter, release, released = false, overlap = false, reads = 0;
  const entered = new Promise(resolve => { enter = resolve; });
  const gate = new Promise(resolve => { release = () => { released = true; resolve(); }; });
  try {
    const store = createAudioGalleryStorage({ root: path.join(isolated.root, 'audio'), canRead: async () => {
      if (context.getStore() === 'favorite' && ++reads === 5) { enter(); await gate; }
      if (context.getStore() === 'revoke' && !released) overlap = true;
      return true;
    } });
    const source = await store.save(createSyntheticSpeechWave(), { kind: 'audio', label: 'Synthetic', source: 'imported' });
    const favorite = context.run('favorite', () => store.setFavorite(source, true));
    await entered;
    const revoke = context.run('revoke', () => store.revoke(source));
    await new Promise(resolve => setImmediate(resolve));
    release();
    const outcomes = await Promise.allSettled([favorite, revoke]);
    assert.equal(overlap, false);
    assert.ok(outcomes.every(result => result.status === 'fulfilled'));
    await assert.rejects(store.read(source));
    assert.deepEqual(await store.list(), []);
  } finally { release(); isolated.cleanup(); }
});
