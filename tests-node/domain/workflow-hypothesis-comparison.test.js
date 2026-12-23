import test from 'node:test';
import assert from 'node:assert/strict';
import { compareWorkflowHypotheses } from '../../scripts/workflow-hypothesis-comparison.js';
import { evaluateHypothesisComparisonCases } from '../../scripts/evaluate-workflow-hypotheses.js';

const source = 'a'.repeat(64);
function fixture() {
  return { hypotheses: ['A', 'B'], history: [{ phase: 'Read', status: 'complete',
    workspace_reference_evidence: [{ reference_id: source }] }], max_checks: 3, checks: [
    { hypothesis_id: 'A', outcome: 'support', source_id: source },
    { hypothesis_id: 'B', outcome: 'refute', source_id: source },
  ] };
}

test('対立仮説を観測出典に照らして比較し欠測は保留する', () => {
  assert.deepEqual(compareWorkflowHypotheses(fixture()).hypotheses, [
    { id: 'A', status: 'supported' }, { id: 'B', status: 'refuted' },
  ]);
  const input = fixture();
  input.checks[0].source_id = 'b'.repeat(64);
  assert.equal(compareWorkflowHypotheses(input).hypotheses[0].status, 'unconfirmed');
  input.checks.push({ hypothesis_id: 'A', outcome: 'support', source_id: source });
  assert.equal(compareWorkflowHypotheses(input).hypotheses[0].status, 'unconfirmed');
});

test('合成評価は通常調査の検査数と予算内の未確認を記録する', () => {
  const result = evaluateHypothesisComparisonCases();
  assert.ok(result.case_count >= 4);
  assert.ok(result.budgeted_checks <= result.baseline_checks);
  assert.ok(result.truncated_cases > 0);
  assert.equal(result.incorrect_conclusions, 0);
  assert.equal(result.baseline_incorrect_conclusions, 0);
  assert.equal(result.paired.equal + result.paired.changed, result.case_count);
  assert.ok(result.paired.changed > 0);
  assert.ok(result.timing.baseline_ms >= 0 && result.timing.budgeted_ms >= 0);
  assert.equal(result.measured_model_tokens, null);
});

test('予算超過と矛盾する観測から結論を確定しない', () => {
  const input = fixture();
  input.checks.push({ hypothesis_id: 'A', outcome: 'refute', source_id: source });
  assert.equal(compareWorkflowHypotheses(input).hypotheses[0].status, 'contested');
  const limited = compareWorkflowHypotheses({ ...input, max_checks: 1 });
  assert.equal(limited.checks_examined, 1);
  assert.equal(limited.truncated, true);
  assert.equal(limited.hypotheses[0].status, 'unconfirmed');
  assert.equal(limited.hypotheses[1].status, 'unconfirmed');
});

test('比較時間は両方式を測定し時計の欠測をゼロにしない', () => {
  let tick = 0;
  assert.deepEqual(evaluateHypothesisComparisonCases({ now: () => ++tick }).timing,
    { baseline_ms: 4, budgeted_ms: 4 });
  assert.deepEqual(evaluateHypothesisComparisonCases({ now: () => null }).timing,
    { baseline_ms: null, budgeted_ms: null });
  assert.deepEqual(evaluateHypothesisComparisonCases({ now: () => --tick }).timing,
    { baseline_ms: null, budgeted_ms: null });
});
