import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { resolveManagedModelPath, resolveModelStoragePath, mediaAssetStorageKinds,
  resolveCatalogStorageKind } from '../../src/domain/model-storage-layout.js';
import { mediaModelAssets } from '../../src/domain/media-backend-assets.js';
import { resolveLlmAuxiliaryParameter, listLlmAuxiliaryFiles } from '../../src/domain/llm-auxiliary-model-paths.js';

test('LLM 補助モデルは用途別に解決し不正な相対パスを拒否する', () => {
  const root = path.resolve('models');
  const options = { root, pathApi: path, backend: 'llama-cpp' };
  const parameter = resolveLlmAuxiliaryParameter({ name: 'lora-scaled', value: 'a.gguf:0.5,b.gguf:1' }, options);
  assert.equal(parameter.value, [path.join(root, 'llm', 'loras', 'a.gguf') + ':0.5', path.join(root, 'llm', 'loras', 'b.gguf') + ':1'].join(','));
  assert.deepEqual(listLlmAuxiliaryFiles([parameter], 'llama-cpp'), ['a.gguf', 'b.gguf'].map(name => path.join(root, 'llm', 'loras', name)));
  assert.equal(resolveLlmAuxiliaryParameter({ name: 'mmproj', value: 'vision.gguf' }, options).value, path.join(root, 'llm', 'projectors', 'vision.gguf'));
  assert.throws(() => resolveLlmAuxiliaryParameter({ name: 'mmproj', value: '../vision.gguf' }, options));
});

test('全取得モデルに用途別の保存先があり、未知の種類や相対ルートを拒否する', () => {
  const root = path.resolve('models');
  assert.deepEqual(Object.keys(mediaAssetStorageKinds).sort(), mediaModelAssets.map(item => item.id).sort());
  for (const { id } of mediaModelAssets) {
    const directory = resolveManagedModelPath(root, id, path);
    assert.equal(path.basename(directory), '.ataraxia-managed');
    assert.ok(!path.relative(root, directory).startsWith('..'));
  }
  assert.equal(resolveModelStoragePath(root, 'main', path), path.join(root, 'llm', 'checkpoints'));
  assert.equal(resolveCatalogStorageKind(['video-lora']), 'media-lora');
  assert.equal(resolveCatalogStorageKind(['image', 'image-diffusion']), 'diffusion');
  assert.equal(resolveModelStoragePath(root, 'checkpoint', path), path.join(root, 'media', 'checkpoints'));
  assert.equal(resolveModelStoragePath(root, 'diffusion', path), path.join(root, 'media', 'diffusion-models'));
  assert.throws(() => resolveModelStoragePath('relative', 'main', path));
  assert.throws(() => resolveManagedModelPath(root, 'unknown', path));
  assert.throws(() => resolveCatalogStorageKind(['image', 'video-lora']));
});
