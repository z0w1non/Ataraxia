import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeValidationTrials, parseValidationResult, assessBaselineNoise, summarizeSelectionEvidence, classifyValidationExecution } from '../../scripts/evaluate-validation-stages.js';
import { assessValidationTimingEvidence } from '../../scripts/evaluate-validation-stages.js';
import { compareValidationFailureEvidence } from '../../scripts/evaluate-validation-stages.js';
import { summarizeMutationStageTimings } from '../../scripts/evaluate-validation-stages.js';

test('変異比較の反復は検出一致と負荷欠測を分けて時間を解釈する', () => {
  const rounds = [1, 2, 3].map((round) => ({
    round, failure_comparison: { status: 'matched' }, graph_comparison: { status: 'matched' },
    graph_baseline: { passed: true },
    stages: ['full', 'selected', 'graph'].map((mode, index) => ({
      mode, detected: true, selection_valid: true, tests: index === 2 ? 10 : 30, failed: 1,
      elapsed_ms: 100 + round * 10 + index, system_busy_fraction: 0.5,
    })),
  }));
  const result = summarizeMutationStageTimings(rounds, { graph: true });
  assert.equal(result.status, 'observed');
  assert.equal(result.modes.graph.p50, 122);
  assert.equal(result.external_load_attribution, 'unavailable');
  rounds[1].stages[0].system_busy_fraction = null;
  assert.equal(summarizeMutationStageTimings(rounds, { graph: true }).status, 'hold');
  rounds[1].stages[0].system_busy_fraction = 0.9;
  assert.equal(summarizeMutationStageTimings(rounds, { graph: true }).status, 'hold');
  rounds[1].graph_comparison.status = 'different';
  assert.equal(summarizeMutationStageTimings(rounds, { graph: true }).status, 'incomplete');
  assert.equal(summarizeMutationStageTimings(rounds.slice(0, 2), { graph: true }).status, 'incomplete');
  rounds[1].graph_comparison.status = 'matched';
  rounds[1].stages[0] = null;
  assert.equal(summarizeMutationStageTimings(rounds, { graph: true }).status, 'incomplete');
});

test('全件と選択の失敗名を順序に依存せず照合し、欠落や省略は不一致とする', () => {
  const full = { failure_lines: ['- not ok 1 - A (a:1:1)', '- not ok 2 - B (b:2:1)'], omitted_failures: 0 };
  const selected = { failure_lines: ['- not ok 4 - B (b:2:1)', '- not ok 8 - A (a:1:1)'], omitted_failures: 0 };
  assert.equal(compareValidationFailureEvidence(full, selected).status, 'matched');
  assert.equal(compareValidationFailureEvidence(full, { ...selected, failure_lines: selected.failure_lines.slice(1) }).status, 'different');
  assert.equal(compareValidationFailureEvidence(full, { ...selected, omitted_failures: 1 }).status, 'incomplete');
  assert.equal(compareValidationFailureEvidence(full, {}).status, 'incomplete');
});

test('混雑・欠測・大きな時間変動では短縮効果の判定を保留する', () => {
  const result = { exit_code: 0, timed_out: false, output_truncated: false, tests: 2, pass: 2, fail: 0, skipped: 0, test_file_count: 1 };
  const trials = ['full', 'selected'].flatMap((mode) => [1, 2, 3].map((round) => ({
    mode, round, elapsed_ms: round * 1000, baseline_busy_fraction: 0.1, post_busy_fraction: 0.1, system_busy_fraction: 0.4, result,
  })));
  assert.equal(assessValidationTimingEvidence(trials).status, 'hold');
  const stable = trials.map((trial) => ({ ...trial, elapsed_ms: 1000 + trial.round }));
  assert.equal(assessValidationTimingEvidence(stable).status, 'observed');
  for (const patch of [{ baseline_busy_fraction: 0.95 }, { baseline_busy_fraction: null },
    { system_busy_fraction: null }, { system_busy_fraction: 0.95 }, { elapsed_ms: 5000 }]) {
    assert.equal(assessValidationTimingEvidence(stable.map((trial, index) => index === 0 ? { ...trial, ...patch } : trial)).status, 'hold');
  }
  assert.equal(assessValidationTimingEvidence(stable, { definitionsStable: false }).status, 'hold');
});

test('事前負荷の欠測と混雑は比較の注意状態として残す', () => {
  assert.equal(assessBaselineNoise([{ baseline_busy_fraction: 0.9 }]).status, 'high');
  assert.equal(assessBaselineNoise([{ baseline_busy_fraction: null }]).status, 'unavailable');
  assert.equal(assessBaselineNoise([{ baseline_busy_fraction: 0.2 }]).status, 'observed');
});

test('全件復帰と絞り込みを区別し、欠測や反復不一致を削減と認めない', () => {
  const trials = [1, 2, 3].map((round) => ({ mode: 'selected', round,
    selection: { selected: 594, full_fallback: true, shared_changes: 1, unbounded_runtime_imports: 0 } }));
  assert.equal(summarizeSelectionEvidence(trials).status, 'full-fallback');
  const narrowed = trials.map((trial) => ({ ...trial, selection: { ...trial.selection, selected: 20, full_fallback: false } }));
  assert.equal(summarizeSelectionEvidence(narrowed).status, 'selected');
  assert.equal(summarizeSelectionEvidence(narrowed.map((trial, i) => i ? trial : { ...trial, selection: null })).status, 'incomplete');
  assert.equal(summarizeSelectionEvidence(narrowed.map((trial, i) => i ? trial : { ...trial,
    selection: { ...trial.selection, selected: 21 } })).status, 'incomplete');
});

test('比較の失敗理由は終了状態と報告欠落を区別し出力本文を含めない', () => {
  assert.equal(classifyValidationExecution({ status: 1, stdout: 'private output' }).status, 'failed');
  assert.equal(classifyValidationExecution({ status: null, error: { code: 'ETIMEDOUT' } }).status, 'timeout');
  assert.equal(classifyValidationExecution({ status: null, signal: 'SIGTERM' }).status, 'interrupted');
  assert.equal(classifyValidationExecution({ status: 0, stdout: 'missing' }).status, 'missing-report');
  assert.deepEqual(classifyValidationExecution({ status: 1, stdout: 'private output' }), { status: 'failed', exit_code: 1 });
});

test('実行前後の負荷変動と欠測を保留し、実行中の負荷を外部負荷と断定しない', () => {
  const result = { exit_code: 0, timed_out: false, output_truncated: false, tests: 2, pass: 2, fail: 0, skipped: 0, test_file_count: 1 };
  const trials = ['full', 'selected'].flatMap((mode) => [1, 2, 3].map((round) => ({
    mode, round, elapsed_ms: mode === 'full' ? 2000 : 1000, baseline_busy_fraction: 0.1,
    post_busy_fraction: 0.15, system_busy_fraction: 0.4, result,
  })));
  const evidence = assessValidationTimingEvidence(trials);
  assert.equal(evidence.status, 'observed');
  assert.equal(evidence.external_load_attribution, 'unavailable');
  assert.equal(evidence.paired_change_ms.p50, -1000);
  for (const patch of [{ post_busy_fraction: null }, { post_busy_fraction: 0.7 }, { baseline_busy_fraction: 0.9 },
    { system_busy_fraction: 0.95 }]) {
    assert.equal(assessValidationTimingEvidence(trials.map((trial, index) => index ? trial : { ...trial, ...patch })).status, 'hold');
  }
});

test('検証段階の集計は欠測と失敗を除外せず判定不能にする', () => {
  const result = { exit_code: 0, timed_out: false, output_truncated: false, tests: 2, pass: 2, fail: 0, skipped: 0, test_file_count: 1 };
  assert.equal(parseValidationResult(`NODE_SUITE_RESULT:${JSON.stringify(result)}`).tests, 2);
  assert.equal(parseValidationResult('missing'), null);
  const trials = ['full', 'selected'].flatMap((mode) => [1, 2, 3].map((round) =>
    ({ mode, round, elapsed_ms: round * 10, result })));
  assert.equal(summarizeValidationTrials(trials).full.median_ms, 20);
  assert.equal(summarizeValidationTrials(trials, { definitionsStable: false }).status, 'incomplete');
  const changedCoverage = trials.map((trial, index) => index === 1
    ? { ...trial, result: { ...result, pass: 1, skipped: 1 } } : trial);
  assert.equal(summarizeValidationTrials(changedCoverage).status, 'incomplete');
  assert.equal(summarizeValidationTrials(trials.slice(1)).status, 'incomplete');
  trials[0].result = { ...result, exit_code: 1 };
  assert.equal(summarizeValidationTrials(trials).status, 'incomplete');
});
