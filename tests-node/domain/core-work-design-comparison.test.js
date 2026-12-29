import test from 'node:test';
import assert from 'node:assert/strict';
import { compareCoreWorkDesign } from '../../scripts/compare-core-work-design.js';

function ledger(variant) {
  return [
    { phase: 'start', suite: 'planning_synthetic', names: ['model'], seeds: [1, 2], cases: ['case'], prompt_variant: variant, product_sha256: 'product' },
    { phase: 'model_start', name: 'model', model_sha256: 'model-hash', executable_sha256: 'executable' },
    ...[1, 2].map(seed => ({ phase: 'trial', model: 'model', case_id: 'case', seed, model_sha256: 'model-hash', installed: { exact: seed === 1 }, calls: 1, elapsed_ms: 10 })),
    { phase: 'complete' }
  ];
}

test('工程比較は完全な同条件の試行だけを集計する', () => {
  const left = ledger('left');
  const right = ledger('right');
  const result = compareCoreWorkDesign(left, right);
  assert.deepEqual(result.variants, ['left', 'right']);
  assert.deepEqual(result.models.model[0], { trials: 2, exact: 1, errors: 0, calls: 2, elapsed_ms: 20, cases: { case: { exact: 1, trials: 2 } } });
  const incomplete = ledger('right');
  incomplete.splice(2, 1);
  assert.throws(() => compareCoreWorkDesign(left, incomplete), /Incomplete trial matrix/);
  const changed = ledger('right');
  changed[0].product_sha256 = 'different';
  assert.throws(() => compareCoreWorkDesign(left, changed), /Conditions differ/);
  const duplicate = ledger('right');
  duplicate.splice(2, 0, duplicate[2]);
  assert.throws(() => compareCoreWorkDesign(left, duplicate), /Invalid trial identity/);
});
