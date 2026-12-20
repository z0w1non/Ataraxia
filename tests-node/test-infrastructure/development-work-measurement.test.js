import test from 'node:test';
import assert from 'node:assert/strict';
import { compareDevelopmentWorkRecords, compareDevelopmentWorkTrials } from '../../scripts/development-work-measurement.js';

const record = (overrides = {}) => ({ case_id: 'shared-change', conditions: 'windows-node22-v1',
  checks: { regular: true, links: true }, metrics: { elapsed_ms: 100, tool_calls: 4, output_bytes: 1000, retries: 0 },
  usage: { source: 'goal_tokens', value: 200 } , ...overrides });

test('同条件かつ同じ検証を通過した記録だけを比較する', () => {
  const report = compareDevelopmentWorkRecords({ baseline: [record()], candidate: [record({
    metrics: { elapsed_ms: 80, tool_calls: 3, output_bytes: 500, retries: 0 },
    usage: { source: 'goal_tokens', value: 150 } })] });
  assert.equal(report.status, 'comparable');
  assert.equal(report.cases[0].metrics.elapsed_ms.change_percent, -20);
  assert.equal(report.cases[0].usage.change_percent, -25);
});

test('条件差と検証欠落と利用量の異なる出典を節約と判定しない', () => {
  assert.equal(compareDevelopmentWorkRecords({ baseline: [record()], candidate: [record({ conditions: 'other' })] }).status, 'incomparable');
  assert.equal(compareDevelopmentWorkRecords({ baseline: [record()], candidate: [record({ checks: { regular: true } })] }).status, 'incomparable');
  assert.equal(compareDevelopmentWorkRecords({ baseline: [record()], candidate: [record({ checks: { regular: true, links: false } })] }).status, 'incomparable');
  const report = compareDevelopmentWorkRecords({ baseline: [record()], candidate: [record({ usage: { source: 'account_quota', value: 10 } })] });
  assert.equal(report.cases[0].usage, null);
});

test('重複と不正値を拒否し欠測とゼロ基準を明示する', () => {
  assert.throws(() => compareDevelopmentWorkRecords({ baseline: [record(), record()], candidate: [] }));
  assert.throws(() => compareDevelopmentWorkRecords({ baseline: [record({ metrics: { elapsed_ms: -1 } })], candidate: [] }));
  const report = compareDevelopmentWorkRecords({ baseline: [record()], candidate: [record({ usage: null })] });
  assert.equal(report.cases[0].usage, null);
  assert.equal(report.cases[0].metrics.retries.change_percent, null);
});

test('反復測定は外れ値を含む分布と欠測を明示する', () => {
  const trials = (times) => times.map((elapsed_ms) => [record({ metrics: { elapsed_ms } })]);
  const report = compareDevelopmentWorkTrials({
    baseline_trials: trials([100, 110, 1000]), candidate_trials: trials([80, 90, 95]),
  });
  assert.equal(report.status, 'comparable');
  assert.deepEqual(report.cases[0].metrics.elapsed_ms.baseline, { count: 3, min: 100, median: 110, p90: 1000, max: 1000 });
  assert.equal(report.cases[0].metrics.elapsed_ms.median_change.change, -20);
  assert.equal(report.cases[0].metrics.tool_calls, null);
});

test('反復不足・条件差・検証失敗を比較可能にしない', () => {
  const trials = () => [[record()], [record()], [record()]];
  assert.equal(compareDevelopmentWorkTrials({ baseline_trials: trials().slice(1), candidate_trials: trials() }).status, 'insufficient');
  const changed = trials();
  changed[2] = [record({ conditions: 'other' })];
  assert.equal(compareDevelopmentWorkTrials({ baseline_trials: trials(), candidate_trials: changed }).status, 'incomparable');
  changed[2] = [record({ checks: { regular: false, links: true } })];
  assert.equal(compareDevelopmentWorkTrials({ baseline_trials: trials(), candidate_trials: changed }).status, 'incomparable');
  assert.throws(() => compareDevelopmentWorkTrials({ baseline_trials: [[record(), record()]], candidate_trials: trials() }));
});
