import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createMediaModelStorageRouting, filterManagedModelInventory } from '../../src/composition/media-model-storage-routing.js';

function store(name, installed = {}, partial = {}) {
  const install = async (id, options) => ({ name, id, options });
  install.inspect = async id => installed[id] ?? null;
  install.partial = async id => partial[id] ?? null;
  return install;
}

test('モデルは現在の保存先だけを使い、実行資産は専用保存先を使う', async () => {
  const old = store('old', { birefnet: { directory: 'old' } }, { 'sdxl-base-1': 'old-partial' });
  const next = store('models', { 'ltxv-2b-098-fp8': { directory: 'new' } });
  let root = '/models';
  const router = createMediaModelStorageRouting({ assets: old, createModels: () => next, resolveDirectory: () => root });
  assert.equal((await router('sdxl-base-1')).name, 'models');
  assert.equal((await router('sdxl-base-1', { resumeId: 'old-partial' })).name, 'models');
  assert.equal(await router.inspect('birefnet'), null);
  assert.deepEqual(await router.inspect('ltxv-2b-098-fp8'), { directory: 'new' });
  assert.equal((await router('comfyui-nvidia')).name, 'old');
  assert.equal(await router.partial('sdxl-base-1'), null);
  root = null;
  await assert.rejects(router('sdxl-base-1'), { code: 'MODEL_STORAGE_DIRECTORY_UNSET' });
  await assert.rejects(router('birefnet'), { code: 'MODEL_STORAGE_DIRECTORY_UNSET' });
});

test('取得済み埋め込みモデルと音声認識モデルを用途別に分ける', () => {
  const root = path.resolve('models');
  const managed = path.join(root, 'ataraxia-managed-media', 'version-test');
  const entries = ['nomic-embed-text-v1.5.Q8_0.gguf', 'whisper-small-q5_1.bin', 'other.gguf']
    .map(name => ({ path: path.join(managed, name) }));
  entries.push({ path: path.join(root, 'other', 'nomic-embed-text-v1.5.Q8_0.gguf') });
  assert.deepEqual(filterManagedModelInventory(entries, 'main', root, path), [entries[2], entries[3]]);
  assert.deepEqual(filterManagedModelInventory(entries, 'embedding', root, path), [entries[0], entries[2], entries[3]]);
  assert.deepEqual(filterManagedModelInventory(entries, 'transcription', root, path), [entries[1], entries[2], entries[3]]);
});
