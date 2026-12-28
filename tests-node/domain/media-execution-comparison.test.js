import test from 'node:test';
import assert from 'node:assert/strict';
import { compareMediaExecutionVariants } from '../../src/domain/media-execution-comparison.js';

const trial = (elapsedMs, extra = {}) => ({ workload: 'same-model-task-device-seed', status: 'complete',
  quality: 'pass', elapsedMs, ramBytes: 10, vramBytes: 8, ...extra });
const variant = (id, kind, times) => ({ id, kind, trials: times.map(time => trial(time)) });
test('資源比較は同条件の品質合格を要求し、中央値で候補を比較する', () => {
  const base = variant('base', 'baseline', [100, 110, 90]);
  const quant = variant('quant', 'quantized', [50, 55, 200]);
  const cpu = variant('cpu', 'cpu_offload', [20, 20, 20]);
  cpu.trials[1].quality = 'fail';
  const result = compareMediaExecutionVariants([base, quant, cpu], { ramBytes: 20, vramBytes: 10 });
  assert.equal(result.recommendedId, 'quant');
  assert.equal(result.results[2].reason, 'quality_or_completion');
  quant.trials[0].workload = 'different';
  assert.equal(compareMediaExecutionVariants([base, quant], { ramBytes: 20, vramBytes: 10 }).recommendedId, 'base');
  assert.equal(compareMediaExecutionVariants([base], { ramBytes: 5, vramBytes: 10 }).recommendedId, null);
});
