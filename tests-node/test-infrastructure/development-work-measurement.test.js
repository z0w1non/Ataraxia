import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, realpath, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createOwnedWorkspace, removeOwnedWorkspace } from '../support/owned-workflow-workspace.js';
import { assessCodexEfficiencyAcceptance, compareDevelopmentWorkRecords, compareDevelopmentWorkTrials, extractCodexQuotaSnapshot, measureAccountQuotaChange, summarizeDevelopmentWorkEvents, saveDevelopmentWorkReport } from '../../scripts/development-work-measurement.js';
import { captureSystemLoadSnapshot, summarizeSystemLoadSnapshots } from '../../scripts/development-work-measurement.js';

test('CPU累積値の差分から前・中・後の全体負荷を算出し不正な観測を拒否する', () => {
  const sample = captureSystemLoadSnapshot([{ times: { user: 20, nice: 0, sys: 10, idle: 70, irq: 0 } }]);
  assert.deepEqual(sample, { cpu_count: 1, idle: 70, total: 100 });
  const snapshots = { before_start: sample, work_start: { cpu_count: 1, idle: 150, total: 200 },
    work_end: { cpu_count: 1, idle: 200, total: 300 }, after_end: { cpu_count: 1, idle: 280, total: 400 } };
  assert.deepEqual(summarizeSystemLoadSnapshots(snapshots), { before: 0.2, during: 0.5, after: 0.2 });
  const events = [{ type: 'start', at_ms: 0 }, { type: 'finish', at_ms: 10 }];
  const report = summarizeDevelopmentWorkEvents({ case_id: 'local', conditions: 'win', events, system_load_snapshots: snapshots });
  assert.deepEqual(report.record.load, { before: 0.2, during: 0.5, after: 0.2 });
  assert.throws(() => summarizeDevelopmentWorkEvents({ case_id: 'local', conditions: 'win', events,
    system_load_snapshots: { ...snapshots, after_end: null } }));
  assert.equal(summarizeSystemLoadSnapshots({ ...snapshots, work_end: { cpu_count: 2, idle: 200, total: 300 } }), null);
  assert.equal(summarizeSystemLoadSnapshots({ ...snapshots, work_end: { cpu_count: 1, idle: 100, total: 300 } }), null);
  assert.equal(summarizeSystemLoadSnapshots({ ...snapshots, after_end: null }), null);
});

test('公式利用枠から共有枠の数値だけを抽出し不明な枠を欠測にする', () => {
  const codex = { limitId: 'codex', primary: { usedPercent: 11, windowDurationMins: 10080, resetsAt: 1798322302 }, accountId: 'private' };
  const expected = { used_percent: 11, window_minutes: 10080, resets_at: 1798322302 };
  assert.deepEqual(extractCodexQuotaSnapshot({ rateLimitsByLimitId: { codex }, rateLimits: codex }), expected);
  assert.deepEqual(extractCodexQuotaSnapshot({ rateLimits: codex }), expected);
  assert.equal(extractCodexQuotaSnapshot({ rateLimitsByLimitId: {}, rateLimits: codex }), null);
  assert.equal(extractCodexQuotaSnapshot({ rateLimits: { ...codex, limitId: 'other' } }), null);
  assert.equal(extractCodexQuotaSnapshot({ rateLimits: { ...codex, primary: { ...codex.primary, usedPercent: 101 } } }), null);
  assert.equal(extractCodexQuotaSnapshot(null), null);
});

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

test('モデル呼出しの実測量は重複を拒否し、欠測した項目を部分合計にしない', () => {
  const summarize = (models) => summarizeDevelopmentWorkEvents({ case_id: 'local', conditions: 'win', events: [
    { type: 'start', at_ms: 0 }, ...models, { type: 'finish', at_ms: 10 },
  ] });
  const first = { type: 'model-usage', at_ms: 1, id: 'call-1', input_tokens: 100, generated_tokens: 20 };
  const second = { type: 'model-usage', at_ms: 2, id: 'call-2', input_tokens: 50, generated_tokens: null };
  const report = summarize([first, second]);
  assert.equal(report.record.metrics.measured_input_tokens, 150);
  assert.equal(report.record.metrics.measured_generated_tokens, null);
  assert.throws(() => summarize([first, { ...second, id: first.id }]));
  assert.throws(() => summarize([{ ...first, input_tokens: -1 }]));
  assert.throws(() => summarize([{ ...first, body: 'secret' }]));
  assert.throws(() => summarize([{ ...first, input_tokens: Number.MAX_SAFE_INTEGER }, second]));
  assert.equal(summarize([first, second, { ...first, at_ms: 3, id: 'call-3' }])
    .record.metrics.measured_generated_tokens, null);
  assert.equal(summarize([{ ...first, input_tokens: 0, generated_tokens: 0 }]).record.metrics.measured_generated_tokens, 0);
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

test('Codex利用量の受け入れは品質の欠落・失敗・共有利用量を区別する', () => {
  const trials = (checks, value) => Array.from({ length: 3 }, () =>
    [record({ checks, usage: { source: 'goal_tokens', value } })]);
  const checks = { 'task-completion': true, detection: true, safety: true };
  const baseline_trials = trials(checks, 200);
  const candidate_trials = trials(checks, 100);
  const report = assessCodexEfficiencyAcceptance({ baseline_trials, candidate_trials });
  assert.equal(report.status, 'hold');
  assert.ok(report.reasons.includes('利用量を個別作業へ帰属できません。'));
  assert.equal(assessCodexEfficiencyAcceptance({ baseline_trials,
    candidate_trials: trials({ ...checks, safety: false }, 100) }).status, 'rejected');
  assert.equal(assessCodexEfficiencyAcceptance({ baseline_trials,
    candidate_trials: trials({ 'task-completion': true }, 100) }).status, 'hold');
  assert.equal(assessCodexEfficiencyAcceptance({ baseline_trials: baseline_trials.slice(1), candidate_trials }).status, 'hold');
});

test('利用量の採否では時間分布と再試行の悪化・欠測を個別に示す', () => {
  const checks = { 'task-completion': true, detection: true, safety: true };
  const trials = (values) => values.map((metrics) => [record({ checks, metrics,
    load: { before: 0.2, during: 0.3, after: 0.2 } })]);
  const report = assessCodexEfficiencyAcceptance({
    baseline_trials: trials([{ elapsed_ms: 100, retries: 0 }, { elapsed_ms: 110, retries: 0 }, { elapsed_ms: 120, retries: 0 }]),
    candidate_trials: trials([{ elapsed_ms: 150, retries: 1 }, { elapsed_ms: 160, retries: 1 }, { elapsed_ms: 170, retries: 1 }]),
  });
  assert.equal(report.status, 'hold');
  assert.equal(report.performance[0].elapsed_ms, 'higher');
  assert.equal(report.performance[0].retries, 'higher');
  assert.equal(report.performance[0].tool_calls, 'unavailable');
  assert.ok(report.reasons.includes('再試行数の分布が悪化しています。'));
});

test('共有環境の欠測・高負荷・変動では時間の改善や悪化を断定しない', () => {
  const checks = { 'task-completion': true, detection: true, safety: true };
  const trials = (elapsed_ms, load) => Array.from({ length: 3 }, () => [record({ checks, load,
    metrics: { elapsed_ms, retries: 0 } })]);
  const baseline_trials = trials(100, { before: 0.2, during: 0.3, after: 0.2 });
  for (const load of [undefined, { before: 0.9, during: 0.9, after: 0.9 },
    { before: 0.1, during: 0.5, after: 0.5 }]) {
    const report = assessCodexEfficiencyAcceptance({ baseline_trials, candidate_trials: trials(50, load) });
    assert.equal(report.timing_evidence.status, 'hold');
    assert.equal(report.performance[0].elapsed_ms, 'uninterpretable');
  }
  assert.throws(() => compareDevelopmentWorkRecords({ baseline: baseline_trials[0],
    candidate: trials(50, { before: -1 })[0] }));
});

test('負荷イベントは順序を検査し共有環境の観測値だけを保存する', () => {
  const events = [{ type: 'start', at_ms: 0 },
    { type: 'load', at_ms: 1, phase: 'before', busy_fraction: 0.2 },
    { type: 'load', at_ms: 2, phase: 'during', busy_fraction: 0.3 },
    { type: 'load', at_ms: 3, phase: 'after', busy_fraction: 0.2 },
    { type: 'finish', at_ms: 4 }];
  const summarize = (value) => summarizeDevelopmentWorkEvents({ case_id: 'local', conditions: 'win', events: value });
  assert.deepEqual(summarize(events).record.load, { before: 0.2, during: 0.3, after: 0.2 });
  assert.throws(() => summarize([events[0], events[2], events[1], events[4]]));
  assert.throws(() => summarize([events[0], { ...events[1], busy_fraction: 1.1 }, events[4]]));
});
