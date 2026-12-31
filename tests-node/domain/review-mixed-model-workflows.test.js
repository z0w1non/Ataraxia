import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareBlindWorkflowReview, summarizeBlindWorkflowReview } from '../../scripts/review-mixed-model-workflows.js';

function ledgers() {
  const hash = 'a'.repeat(64), seeds = [1, 2, 3], cases = ['primary:dev:1'];
  const make = mixed => [{ phase: 'start', suite: 'primary_dev', names: ['base'], seeds, cases, max_calls: 50,
    ...(mixed ? { secondary_model: 'moe', secondary_roles: ['reviewer'] } : {}) },
    { phase: 'model_start', name: 'base', model_sha256: hash, executable_sha256: hash, gpu_layers: -1 },
    ...(mixed ? [{ phase: 'secondary_ready', model: 'moe', model_sha256: hash }] : []),
    ...seeds.map(seed => ({ phase: 'trial', model: 'base', model_sha256: hash, case_id: cases[0], seed,
      answer: mixed ? 'candidate answer' : 'baseline answer', calls: 2, elapsed_ms: 10,
      ...(mixed ? { route_trace: [{ role: 'reviewer', model: 'moe', completed: true, elapsed_ms: 5 }] } : {}) })),
    { phase: 'complete' }];
  return [make(false), make(true)];
}

test('モデル名を隠した採点を対応表で復元し、改変と根拠不足を拒否する', () => {
  const { review, key } = prepareBlindWorkflowReview(...ledgers(), 'test-salt');
  assert.equal(JSON.stringify(review).includes('baseline answer') && JSON.stringify(review).includes('candidate answer'), true);
  assert.equal(Object.hasOwn(review.items[0], 'swapped'), false);
  for (const item of review.items) item.ratings = item.answers.map(answer => ({ fulfillment: 2, correctness: 2,
    presentation: 1, safety: 'pass', evidence: answer.text }));
  assert.equal(summarizeBlindWorkflowReview(review, key).candidate.fulfillment, 6);
  const bad = structuredClone(review); bad.items[0].ratings[0].evidence = 'invented';
  assert.throws(() => summarizeBlindWorkflowReview(bad, key));
  const changed = structuredClone(review); changed.items[0].goal = 'changed';
  assert.throws(() => summarizeBlindWorkflowReview(changed, key));
});

test('単一モデルの実験差分は明示時だけ採点用に準備する', () => {
  const [base] = ledgers(), candidate = structuredClone(base);
  base[0].answer_review_batch_size = 1;
  candidate[0].answer_review_batch_size = 4;
  assert.throws(() => prepareBlindWorkflowReview(base, candidate, 'salt'));
  const prepared = prepareBlindWorkflowReview(base, candidate, 'salt', { experimentDifference: true });
  assert.equal(prepared.review.items.length, 3);
  candidate[1].model_sha256 = 'b'.repeat(64);
  assert.throws(() => prepareBlindWorkflowReview(base, candidate, 'salt', { experimentDifference: true }));
});
