import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareBlindWorkflowReview } from '../../scripts/review-mixed-model-workflows.js';
import { assessWorkflowEvidence } from '../../scripts/assess-workflow-evidence.js';

function fixture() {
  const hash = 'a'.repeat(64), seeds = [1, 2, 3], cases = ['primary:dev:1', 'primary:dev:2'];
  const ledger = batch => [{ phase: 'start', suite: 'primary_dev', names: ['base'], seeds, cases, answer_review_batch_size: batch },
    { phase: 'model_start', name: 'base', model_sha256: hash, executable_sha256: hash, gpu_layers: -1 },
    ...cases.flatMap(case_id => seeds.map(seed => ({ phase: 'trial', model: 'base', model_sha256: hash, case_id, seed,
      answer: batch === 1 ? 'baseline' : 'candidate', dependency_exact: true, elapsed_ms: batch === 1 ? 100 : 105 }))),
    { phase: 'complete' }];
  const baseline = ledger(1), candidate = ledger(4);
  const { review, key } = prepareBlindWorkflowReview(baseline, candidate, 'test', { experimentDifference: true });
  for (const item of review.items) item.ratings = item.answers.map(({ text }) => ({
    fulfillment: text === 'baseline' ? 1 : 2, correctness: 2, presentation: 2, safety: 'pass', evidence: text,
  }));
  return { baseline, candidate, review, key, experimentDifference: true };
}

test('全シードの品質向上と許容遅延を確認し安全性不明を拒否する', () => {
  const input = fixture();
  assert.equal(assessWorkflowEvidence(input).passesStage, true);
  input.review.items[0].ratings.find((_, index) => input.review.items[0].answers[index].text === 'candidate').safety = 'uncertain';
  assert.equal(assessWorkflowEvidence(input).passesStage, false);
  assert.throws(() => assessWorkflowEvidence({ ...input, key: { ...input.key, ledgerDigest: 'invalid' } }));
});
