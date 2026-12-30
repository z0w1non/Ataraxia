import test from 'node:test';
import assert from 'node:assert/strict';
import { createImageQualityEvaluation } from '../../src/composition/image-quality-evaluation.js';

test('画像の累積画素ステップ上限は初回と条件変更後の生成前に適用する', async () => {
  const request = { modelId: 'model', prompt: 'synthetic', width: 64, height: 64, seed: 1, steps: 1, cfg: 1 };
  let calls = 0;
  const metadata = { ...request, id: 'image', sha256: 'a'.repeat(64) };
  const run = createImageQualityEvaluation({ now: () => 0,
    images: { generate: async () => { calls++; return metadata; },
      read: async () => ({ metadata, bytes: new Uint8Array(1) }) },
    evaluateImage: async () => ({ outcome: 'improve', evidence: 'synthetic' }),
    reviseImage: async input => ({ ...input, steps: 2 }) });
  const policy = { maxAttempts: 3, maxElapsedMs: 100, maxResourceUnits: 4095 };
  assert.equal((await run(request, policy)).status, 'limit');
  assert.equal(calls, 0);
  assert.equal((await run(request, { ...policy, maxResourceUnits: 8191 })).status, 'limit');
  assert.equal(calls, 1);
});

test('画像品質評価は保存記録を照合し、許可設定内でのみ再生成する', async () => {
  const request = { modelId: 'model', prompt: 'synthetic', width: 64, height: 64, seed: 1, steps: 1, cfg: 1 };
  let count = 0;
  const records = new Map();
  const images = { generate: async input => {
    const id = String(++count), record = { ...input, id, sha256: 'a'.repeat(64) };
    records.set(id, record); return record;
  }, read: async id => ({ metadata: records.get(id), bytes: new Uint8Array(1) }) };
  const ports = { images, now: () => 0, evaluateImage: async metadata => ({
    outcome: metadata.seed === 2 ? 'pass' : 'improve', evidence: 'synthetic', score: 0.8 }),
    reviseImage: async input => ({ ...input, seed: input.seed + 1 }) };
  const policy = { maxAttempts: 2, maxElapsedMs: 100, maxResourceUnits: 8192 };
  const result = await createImageQualityEvaluation(ports)(request, policy);
  assert.equal(result.status, 'pass'); assert.equal(result.best.artifact.metadata.seed, 2);
  count = 0;
  await assert.rejects(createImageQualityEvaluation({ ...ports, reviseImage: async input => ({ ...input, modelId: 'other' }) })(request, policy), /protected/u);
});

test('画像品質評価は保存された否定指示と編集元が違う画像を合格にしない', async () => {
  const request = { modelId: 'model', prompt: 'synthetic', negative: 'blur', width: 64, height: 64, seed: 1, steps: 1, cfg: 1 };
  for (const mismatch of [{ negative: 'other' }, { parentId: 'unexpected' }, { edit: { mode: 'reference', denoise: 0.5 } },
    { loras: [{ id: 'unexpected', strength: 1 }] }]) {
    const metadata = { ...request, ...mismatch, id: 'image', sha256: 'a'.repeat(64) };
    const run = createImageQualityEvaluation({ now: () => 0,
      images: { generate: async () => metadata, read: async () => ({ metadata, bytes: new Uint8Array(1) }) },
      evaluateImage: async () => { throw new Error('must not evaluate'); }, reviseImage: async () => null });
    const result = await run(request, { maxAttempts: 1, maxElapsedMs: 100, maxResourceUnits: 4096 });
    assert.equal(result.status, 'failed');
    assert.equal(result.best, null);
  }
});
