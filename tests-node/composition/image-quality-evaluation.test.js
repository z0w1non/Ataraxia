import test from 'node:test';
import assert from 'node:assert/strict';
import { createImageQualityEvaluation } from '../../src/composition/image-quality-evaluation.js';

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
