import test from 'node:test';
import assert from 'node:assert/strict';
import { createTextModelAcquisition } from '../../src/application/text-model-acquisition.js';

test('取得は確認済み候補と保存先を照合し不足・失効・未検証を拒否する', async () => {
  let directory = 'first', space = false, calls = 0, time = 0;
  const model = { file: 'x.gguf', bytes: 10, sha256: null };
  const app = createTextModelAcquisition({ inspect: async () => model, download: async () => { calls++; return 'installed'; },
    getDirectory: () => directory, checkSpace: async () => space, observeResources: async () => ({}),
    createId: () => 'id', now: () => time });
  const preview = await app.preview('a/b', 'x.gguf');
  await assert.rejects(app.install(preview.id));
  await assert.rejects(app.install(preview.id, { allowUnverified: true }));
  directory = 'second'; space = true;
  await assert.rejects(app.install(preview.id, { allowUnverified: true }));
  directory = 'first'; time = 600001;
  await assert.rejects(app.install(preview.id, { allowUnverified: true }));
  time = 0;
  assert.equal(await app.install(preview.id, { allowUnverified: true }), 'installed');
  await assert.rejects(app.install(preview.id, { allowUnverified: true }));
  assert.equal(calls, 1);
});

test('取得取消は実行中の取得へ伝播する', async () => {
  let started;
  const ready = new Promise(resolve => { started = resolve; });
  const app = createTextModelAcquisition({ inspect: async () => ({ bytes: 10, sha256: 'hash' }),
    download: async (_model, _dir, { signal }) => {
      started(); return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    }, getDirectory: () => 'dir', checkSpace: async () => true, observeResources: async () => ({}), createId: () => 'id' });
  await app.preview('a/b', 'x.gguf');
  const operation = app.install('id'); await ready; app.cancel();
  await assert.rejects(operation, { name: 'AbortError' });
});
