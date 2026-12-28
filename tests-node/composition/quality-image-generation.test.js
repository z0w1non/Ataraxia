import test from 'node:test';
import assert from 'node:assert/strict';
import { createQualityImageGeneration } from '../../src/composition/quality-image-generation.js';

test('画像の品質再生成は事前確認と同じ予算内で永続キューを使用する', async () => {
  const request = { modelId: 'model', prompt: 'blue', width: 64, height: 64, steps: 1, cfg: 1, seed: 1 };
  const records = new Map(); let checked = false, calls = 0;
  const images = { generate: async input => {
    assert.equal(checked, true);
    const record = { ...input, id: String(++calls), sha256: 'a'.repeat(64) };
    records.set(record.id, record); return record;
  }, read: async id => ({ metadata: records.get(id), bytes: new Uint8Array(12) }) };
  const assessment = { check: async () => { checked = true; },
    evaluate: async metadata => ({ outcome: metadata.prompt === 'blue square' ? 'pass' : 'improve',
      evidence: 'Specify shape.', score: 0.8 }),
    revise: async input => ({ ...input, prompt: 'blue square' }) };
  const generate = createQualityImageGeneration({ images, assessment });
  const policy = { maxAttempts: 2, maxElapsedMs: 10000, maxResourceUnits: 8192 };
  const result = await generate(request, policy);
  assert.equal(result.status, 'pass'); assert.equal(calls, 2);
  await assert.rejects(generate({ ...request, count: 2 }, policy), /single/u);
  await assert.rejects(createQualityImageGeneration({ images, assessment: { ...assessment,
    check: async () => { throw new Error('No local vision'); } } })(request, policy), /vision/u);
  assert.equal(calls, 2);
});
