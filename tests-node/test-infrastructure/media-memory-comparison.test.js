import test from 'node:test';
import assert from 'node:assert/strict';
import { assessMediaMemoryComparison } from '../../scripts/media-memory-comparison.js';

const limits = { ramBytes: 1000, vramBytes: 1000 };
const record = (mode, round, elapsedMs = 100) => ({ mode, round, elapsedMs, workload: 'model-seed-settings',
  device: 'gpu-1', ramBytes: 500, vramBytes: 400, status: 'complete', quality: 'pass' });

test('同条件の省メモリ比較だけを推奨し欠測と品質退行を除外する', () => {
  const records = [0, 1, 2].flatMap(round => [record('automatic', round), record('low_memory', round, 50)]);
  assert.equal(assessMediaMemoryComparison(records, limits).recommendedId, 'low_memory');
  records[1].quality = 'unknown';
  assert.equal(assessMediaMemoryComparison(records, limits).recommendedId, 'automatic');
  records[1].quality = 'pass'; records[1].device = 'gpu-2';
  assert.equal(assessMediaMemoryComparison(records, limits).recommendedId, 'automatic');
  assert.equal(assessMediaMemoryComparison(records.slice(0, 4), limits).recommendedId, null);
  assert.throws(() => assessMediaMemoryComparison([records[0], records[0]], limits));
  assert.equal(assessMediaMemoryComparison([], limits).recommendedId, null);
});
