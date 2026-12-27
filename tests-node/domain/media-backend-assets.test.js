import { validateMediaCheckpoint } from '../../src/domain/media-checkpoint.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mediaBackendAssetIds, resolveMediaBackendAsset, managedMediaAssetIds,
  resolveManagedMediaAsset } from '../../src/domain/media-backend-assets.js';

test('媒体実行物は固定版の配布元とハッシュを返し未知の資産を拒否する', () => {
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

test('取得可能な媒体資産は固定カタログのモデルと実行環境に限定する', () => {
  assert.deepEqual(managedMediaAssetIds, [...mediaBackendAssetIds, 'sdxl-base-1']);
  const model = resolveManagedMediaAsset('sdxl-base-1');
  assert.equal(model.bytes, 6938078334);
  assert.equal(model.sha256.length, 64);
  assert.throws(() => resolveManagedMediaAsset('https://example.org/model'));
});

test('媒体の部分成果は識別子とハッシュを検証する', () => {
  const reference = { kind: 'image', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  assert.deepEqual(validateMediaCheckpoint('image', reference), reference);
  assert.throws(() => validateMediaCheckpoint('../image', reference));
  assert.throws(() => validateMediaCheckpoint('image', { ...reference, id: '../outside' }));
  assert.throws(() => validateMediaCheckpoint('image', { ...reference, sha256: 'invalid' }));
});
