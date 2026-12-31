import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createMediaModelStorageRouting, filterManagedModelInventory } from '../../src/composition/media-model-storage-routing.js';
import { resolveManagedModelPath } from '../../src/domain/model-storage-layout.js';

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
  const router = createMediaModelStorageRouting({ assets: old, createModels: () => next, resolveDirectory: () => root,
    resolveModelDirectory: (directory, id) => resolveManagedModelPath(directory, id, path), inspectPublicModel: async () => null });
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

test('公開配置が検証済みなら取得せず同じ資産を実行へ渡す', async () => {
  const old = store('backend'), managed = store('managed');
  const root = path.resolve('models');
  const publicDirectory = path.join(root, 'shared', 'vae');
  const installed = { id: 'wan22-vae', version: '1', directory: publicDirectory };
  const router = createMediaModelStorageRouting({ assets: old, createModels: () => managed, resolveDirectory: () => root,
    resolveModelDirectory: (directory, id) => resolveManagedModelPath(directory, id, path),
    inspectPublicModel: async (id, directory) => {
      assert.equal(directory, path.join(publicDirectory, '.ataraxia-managed'));
      return id === installed.id ? installed : null;
    } });
  assert.deepEqual(await router.inspect(installed.id), installed);
  assert.deepEqual(await router(installed.id), installed);
  assert.deepEqual(await router.reconcile(installed.id), installed);
});

test('取得済み埋め込みモデルと音声認識モデルを用途別に分ける', () => {
  const root = path.resolve('models');
  const managed = path.join(root, 'embedding', '.ataraxia-managed', 'version-test');
  const entries = ['nomic-embed-text-v1.5.Q8_0.gguf', 'whisper-small-q5_1.bin', 'other.gguf']
    .map(name => ({ path: path.join(managed, name) }));
  entries.push({ path: path.join(root, 'other', 'nomic-embed-text-v1.5.Q8_0.gguf') });
  assert.deepEqual(filterManagedModelInventory(entries, 'main', root, path), [entries[2], entries[3]]);
  assert.deepEqual(filterManagedModelInventory(entries, 'embedding', root, path), [entries[0], entries[2], entries[3]]);
  assert.deepEqual(filterManagedModelInventory(entries, 'transcription', root, path), [entries[1], entries[2], entries[3]]);
});

test('用途別の配置先を他のモデル一覧へ混ぜない', () => {
  const root = path.resolve('models');
  const entries = ['llm/checkpoints/main.gguf', 'embedding/embed.gguf', 'transcription/audio.gguf',
    'llm/projectors/projector.gguf', 'llm/loras/adapter.gguf'].map(name => ({ path: path.join(root, name) }));
  assert.deepEqual(filterManagedModelInventory(entries, 'main', root, path), [entries[0]]);
  assert.deepEqual(filterManagedModelInventory(entries, 'embedding', root, path), [entries[1]]);
  assert.deepEqual(filterManagedModelInventory(entries, 'transcription', root, path), [entries[2]]);
});
