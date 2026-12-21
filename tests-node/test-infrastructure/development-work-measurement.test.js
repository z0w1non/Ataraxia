import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, realpath, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createOwnedWorkspace, removeOwnedWorkspace } from '../support/owned-workflow-workspace.js';
import { compareDevelopmentWorkRecords, compareDevelopmentWorkTrials, measureAccountQuotaChange, summarizeDevelopmentWorkEvents, saveDevelopmentWorkReport } from '../../scripts/development-work-measurement.js';

test('測定記録は所有領域へ要約だけを保存し異なる所有マーカーを拒否する', async () => {
  const workspace = await createOwnedWorkspace(await realpath(os.tmpdir()), randomUUID().replaceAll('-', ''));
  const input = { case_id: 'local', conditions: 'win', events: [
    { type: 'start', at_ms: 0 }, { type: 'tool', at_ms: 1, output_bytes: 12 },
    { type: 'check', at_ms: 2, id: 'regular', passed: true }, { type: 'finish', at_ms: 3 },
  ] };
  try {
    const { id, report } = await saveDevelopmentWorkReport(workspace.path, input);
    const directory = path.join(workspace.path, 'runtime', 'development-work');
    assert.deepEqual(JSON.parse(await readFile(path.join(directory, id + '.json'), 'utf8')).report, report);
    assert.equal(report.record.metrics.tool_calls, 1);
    await writeFile(path.join(directory, '.owner'), 'different');
    await assert.rejects(saveDevelopmentWorkReport(workspace.path, input));
  } finally { await removeOwnedWorkspace(workspace, true); }
});

test('作業イベントは本文を保持せず呼出し・再試行・検証と公式累積の差を分離する', () => {
  const report = summarizeDevelopmentWorkEvents({ case_id: 'local', conditions: 'win-node22', events: [
    { type: 'start', at_ms: 10, goal: { scope: 'thread-a', tokens: 100 }, quota: { used_percent: 6, window_minutes: 10080, resets_at: 123 } },
    { type: 'tool', at_ms: 20, output_bytes: 30 }, { type: 'retry', at_ms: 21 },
    { type: 'check', at_ms: 30, id: 'regular', passed: false },
    { type: 'check', at_ms: 40, id: 'regular', passed: true },
    { type: 'finish', at_ms: 50, goal: { scope: 'thread-a', tokens: 140 }, quota: { used_percent: 7, window_minutes: 10080, resets_at: 123 } },
  ] });
  assert.deepEqual(report.record.metrics, { elapsed_ms: 40, tool_calls: 1, output_bytes: 30, retries: 1 });
  assert.deepEqual(report.record.checks, { regular: true });
  assert.deepEqual(report.record.usage, { source: 'goal_tokens', value: 40 });
  assert.equal(report.quota.percentage_points, 1);
  assert.equal(report.check_attempts.regular, 2);
});

test('欠測・異なるGoal・機密本文・時刻逆転を安全に扱う', () => {
  const summarize = (events) => summarizeDevelopmentWorkEvents({ case_id: 'local', conditions: 'win', events });
  const start = { type: 'start', at_ms: 10, goal: { scope: 'a', tokens: 10 } };
  const finish = { type: 'finish', at_ms: 20, goal: { scope: 'b', tokens: 30 } };
  assert.equal(summarize([start, { type: 'tool', at_ms: 11 }, finish]).record.metrics.output_bytes, null);
  assert.equal(summarize([start, finish]).record.usage, null);
  assert.throws(() => summarize([start, { type: 'tool', at_ms: 11, body: 'secret' }, finish]));
  assert.throws(() => summarize([start, { type: 'retry', at_ms: 9 }, finish]));
  assert.throws(() => summarize([start]));
});

test('共有利用枠の差分は同一期間だけを百分率ポイントで示し、作業へ帰属させない', () => {
  const before = { used_percent: 4, window_minutes: 10080, resets_at: 1000 };
  const after = { ...before, used_percent: 6 };
  assert.deepEqual(measureAccountQuotaChange(before, after), { status: 'observed', percentage_points: 2, scope: 'shared-account' });
  for (const invalid of [null, { ...after, resets_at: 2000 }, { ...after, window_minutes: 300 },
    { ...after, used_percent: 3 }, { ...after, used_percent: 101 }, { ...after, used_percent: null }]) {
    assert.equal(measureAccountQuotaChange(before, invalid).status, 'unavailable');
  }
});

const record = (overrides = {}) => ({ case_id: 'shared-change', conditions: 'windows-node22-v1',
  checks: { regular: true, links: true }, metrics: { elapsed_ms: 100, tool_calls: 4, output_bytes: 1000, retries: 0 },
  usage: { source: 'goal_tokens', value: 200 } , ...overrides });

test('モデルの実測入出力トークンを比較し欠測を節約として扱わない', () => {
  const report = compareDevelopmentWorkRecords({ baseline: [record({ metrics: {
    measured_input_tokens: 1000, measured_generated_tokens: 200 } })], candidate: [record({ metrics: {
    measured_input_tokens: 600, measured_generated_tokens: null } })] });
  assert.equal(report.cases[0].metrics.measured_input_tokens.change_percent, -40);
  assert.equal(report.cases[0].metrics.measured_generated_tokens, null);
});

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

test('共有枠と会話累積の差は個別作業の節約として帰属させない', () => {
  for (const source of ['goal_tokens', 'account_quota']) {
    const usage = { source, value: 20 };
    const report = compareDevelopmentWorkRecords({
      baseline: [record({ usage })], candidate: [record({ usage: { ...usage, value: 10 } })],
    });
    assert.equal(report.cases[0].usage.attributable_to_case, false);
    assert.equal(report.cases[0].usage.scope, source === 'goal_tokens' ? 'shared-thread' : 'shared-account');
  }
  assert.throws(() => compareDevelopmentWorkRecords({
    baseline: [record({ usage: { source: 'account_quota', value: 101 } })], candidate: [record()],
  }));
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
