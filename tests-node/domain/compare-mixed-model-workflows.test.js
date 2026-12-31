import test from 'node:test';
import assert from 'node:assert/strict';
import { compareMixedModelWorkflows } from '../../scripts/compare-mixed-model-workflows.js';

function fixture() {
  const hash = 'a'.repeat(64), seeds = [1, 2, 3], cases = ['primary:dev:1'];
  const header = { phase: 'start', suite: 'primary_dev', names: ['base'], seeds, cases, max_calls: 50 };
  const make = mixed => [{ ...header, ...(mixed ? { secondary_model: 'moe', secondary_roles: ['reviewer'] } : {}) },
    { phase: 'model_start', name: 'base', model_sha256: hash, executable_sha256: hash, gpu_layers: -1 },
    ...(mixed ? [{ phase: 'secondary_ready', model: 'moe', model_sha256: hash }] : []),
    ...seeds.map(seed => ({ phase: 'trial', model: 'base', model_sha256: hash, case_id: cases[0], seed,
      answer: 'answer', dependency_exact: true, calls: 2, elapsed_ms: 10,
      ...(mixed ? { route_trace: [{ role: 'reviewer', model: 'moe', completed: true, elapsed_ms: 5 }] } : {}) })),
    { phase: 'complete' }];
  return [make(false), make(true)];
}

test('実行経路と全シードの結果を対比較する', () => {
  const result = compareMixedModelWorkflows(...fixture());
  assert.equal(result.candidate.stableDependencyAndAnswer, 1);
  assert.deepEqual(result.candidate.routes['reviewer:moe'], { calls: 3, completed: 3, elapsedMs: 15 });
});

test('異なる資源条件、未確認モデル、許可されていない経路を拒否する', () => {
  for (const change of [
    rows => { rows[1].gpu_layers = 0; },
    rows => { rows[2].model_sha256 = 'unknown'; },
    rows => { rows[3].route_trace[0].role = 'executor'; },
    rows => { delete rows[3].route_trace; },
    rows => { for (const row of rows.filter(r => r.phase === 'trial')) row.route_trace[0].model = 'base'; },
  ]) {
    const [base, mixed] = fixture(); change(mixed);
    assert.throws(() => compareMixedModelWorkflows(base, mixed));
  }
});
