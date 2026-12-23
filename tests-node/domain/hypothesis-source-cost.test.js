import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateHypothesisSourceCost, hypothesisSources } from '../../scripts/evaluate-hypothesis-source-cost.js';

test('仮説比較の取得費用と結論差を同じ資料で記録する', async () => {
  const sources = ['decideWorkflowClarification approval_required', 'evaluateWorkflowOutcome disallowed_changes',
    'getWorkflowEvidenceProvenance external_reference user_instruction model_inference', 'evaluateConfidenceCalibration brier'];
  let tick = 0;
  const result = await evaluateHypothesisSourceCost({ readSource: async (name) => sources[hypothesisSources.indexOf(name)], now: () => ++tick });
  assert.equal(result.model_tokens, null);
  assert.ok(result.cases.every(({ baseline, targeted }) => baseline.reads === 4 && targeted.reads === 2
    && baseline.bytes > targeted.bytes && baseline.elapsed_ms === 1));
  assert.equal(result.cases[2].equal, false);
});
