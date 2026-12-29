import test from 'node:test';
import assert from 'node:assert/strict';
import { createHuggingFaceTextModelMetadata } from '../../src/platform/huggingface-text-model-metadata.js';

test('公開情報から固定版と LFS 指紋を取得し認証要求と欠損を拒否する', async () => {
  const data = { sha: 'a'.repeat(40), cardData: { license: 'mit' }, siblings: [
    { rfilename: 'x.gguf', size: 100, lfs: { sha256: 'b'.repeat(64), size: 100 } }] };
  const inspect = createHuggingFaceTextModelMetadata({ fetchImpl: async (url, options) => {
    assert.equal(url, 'https://huggingface.co/api/models/a/b?blobs=true');
    assert.equal(options.redirect, 'error');
    return Response.json(data);
  } });
  const result = await inspect('a/b', 'x.gguf');
  assert.equal(result.sha256, 'b'.repeat(64)); assert.ok(result.url.includes('/resolve/' + data.sha));
  await assert.rejects(inspect('a/b', 'missing.gguf'));
  data.gated = 'manual';
  await assert.rejects(inspect('a/b', 'x.gguf'));
});
