import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createAudioGalleryStorage } from '../../src/platform/audio-gallery-storage.js';
import { createSyntheticSpeechWave } from '../../src/electron/gui-smoke-speech.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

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
