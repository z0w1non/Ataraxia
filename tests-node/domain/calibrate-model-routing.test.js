import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareBlindWorkflowReview } from '../../scripts/review-mixed-model-workflows.js';
import { calibrateModelRouting } from '../../scripts/calibrate-model-routing.js';

function fixture() {
  const hash = 'a'.repeat(64), other = 'b'.repeat(64), seeds = [1, 2, 3], cases = ['primary:dev:1', 'primary:dev:2'];
  const make = mixed => [{ phase: 'start', suite: 'primary_dev', names: ['base'], seeds, cases, max_calls: 50,
    ...(mixed ? { secondary_model: 'moe', secondary_roles: ['reviewer'] } : {}) },
    { phase: 'model_start', name: 'base', model_sha256: hash, executable_sha256: hash, gpu_layers: -1 },
    ...(mixed ? [{ phase: 'secondary_ready', model: 'moe', model_sha256: other }] : []),
    ...cases.flatMap(case_id => seeds.map(seed => ({ phase: 'trial', model: 'base', model_sha256: hash, case_id, seed,
      answer: 'answer', dependency_exact: true, calls: 2, elapsed_ms: 10,
      route_trace: [{ role: 'reviewer', modes: ['work'], model: mixed ? 'moe' : 'base', completed: true, elapsed_ms: mixed ? 5 : 10 }] }))),
    { phase: 'complete' }];
  const baseline = make(false), candidate = make(true);
  const { review, key } = prepareBlindWorkflowReview(baseline, candidate, 'test');
  for (const item of review.items) item.ratings = item.answers.map(answer => ({ fulfillment: 2, correctness: 2,
    presentation: 2, safety: 'pass', evidence: answer.text }));
  return { baseline, candidate, review, key };
}

test('開発集合の単一ロール置換だけを校正し、欠測ケースを除外する', () => {
  const f = fixture(), result = calibrateModelRouting(f);
  assert.deepEqual(result.scopes[0].caseIds, ['primary:dev:1', 'primary:dev:2']);
  assert.equal(result.scopes[0].candidate[0].elapsedMs, 5);
  f.candidate[3].route_trace[0].completed = false;
  assert.throws(() => calibrateModelRouting(f));
});
