import { validateMediaCheckpoint } from '../../src/domain/media-checkpoint.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mediaBackendAssetIds, resolveMediaBackendAsset, managedMediaAssetIds, mediaModelAssets,
  resolveManagedMediaAsset } from '../../src/domain/media-backend-assets.js';

test('メディア実行物は固定版の配布元とハッシュを返し未知の資産を拒否する', () => {
  for (const id of mediaBackendAssetIds) {
    const asset = resolveMediaBackendAsset(id);
    assert.equal(new URL(asset.url).protocol, 'https:');
    assert.match(asset.sha256, /^[a-f0-9]{64}$/u);
    assert.ok(asset.bytes > 0 && asset.requiredFiles.length);
    asset.requiredFiles.length = 0;
    assert.ok(resolveMediaBackendAsset(id).requiredFiles.length);
  }
  assert.throws(() => resolveMediaBackendAsset('../other'));
});

test('取得可能なメディア資産は固定カタログのモデルと実行環境に限定する', () => {
  assert.deepEqual(managedMediaAssetIds, [...mediaBackendAssetIds, 'wan22-ti2v-5b', 'wan22-umt5-fp8', 'wan22-vae', 'sdxl-base-1', 'ltxv-2b-098-fp8', 't5xxl-fp16',
    'ltx-23-distilled-fp8', 'gemma-3-12b-fp4', 'birefnet', 'controlnet-openpose-sdxl',
    'realesrgan-x4plus', 'anime-face-detector', 'face-yolov8m', 'pixel-art-xl',
    'kobold-whisper-small-q5', 'nomic-embed-text-v15-q8']);
  for (const model of mediaModelAssets) {
    const asset = resolveManagedMediaAsset(model.id);
    assert.match(asset.sha256, /^[a-f0-9]{64}$/u);
    assert.ok(asset.entry && asset.bytes > 0 && asset.licenseUrl && asset.releaseUrl);
    assert.ok(asset.magic || asset.signature === 'safetensors');
  }
  for (const id of ['ltxv-2b-098-fp8', 't5xxl-fp16', 'ltx-23-distilled-fp8', 'gemma-3-12b-fp4', 'birefnet', 'controlnet-openpose-sdxl']) {
    const asset = resolveManagedMediaAsset(id);
    assert.match(asset.sha256, /^[a-f0-9]{64}$/u);
    assert.equal(new URL(asset.url).protocol, 'https:');
  }
  const model = resolveManagedMediaAsset('sdxl-base-1');
  assert.equal(model.bytes, 6938078334);
  assert.equal(model.sha256.length, 64);
  assert.throws(() => resolveManagedMediaAsset('https://example.org/model'));
});

test('メディアの部分成果は識別子とハッシュを検証する', () => {
  const reference = { kind: 'image', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  assert.deepEqual(validateMediaCheckpoint('image', reference), reference);
  assert.throws(() => validateMediaCheckpoint('../image', reference));
  assert.throws(() => validateMediaCheckpoint('image', { ...reference, id: '../outside' }));
  assert.throws(() => validateMediaCheckpoint('image', { ...reference, sha256: 'invalid' }));
});
