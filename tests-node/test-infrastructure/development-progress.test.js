import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsePlanProgress, summarizeMigration, formatProgress, selectPlanWork, parseProgressArguments, briefPlanItem } from '../../scripts/development-progress.js';
import { compareProgressViews } from '../../scripts/measure-progress-output.js';

const plan = (rows) => `### 現在の進捗
| 優先項目 | 状態 | 現在の根拠・次の作業 |
|---|---|---|
${rows}

次の節
`;

test('再開時の絞り込みは計画順を保ち保留と完了を自動選択しない', () => {
  const result = parsePlanProgress(plan('| DEV-003 保留 | 保留 | 再開条件 |\n| DEV-002 作業 | 実施中 | 根拠 |\n| DEV-001 完了 | 完了 | 根拠 |\n| DEV-004 次 | 承認済み | 根拠 |'));
  const rule = (priority) => ({ priority, requires: [], parallel: true, resources: [],
    remaining: '確認', environment: 'Windows', resume: '条件充足', scope: '検証' });
  const rules = { 'DEV-002': rule(2), 'DEV-003': rule(1), 'DEV-004': rule(1) };
  assert.deepEqual(selectPlanWork(result, { limit: 1, rules }).map((item) => item.id), ['DEV-004']);
  assert.deepEqual(selectPlanWork(result, { ids: ['DEV-003', 'DEV-001'] }).map((item) => item.id), ['DEV-003', 'DEV-001']);
  assert.throws(() => selectPlanWork(result, { ids: ['DEV-999'] }));
  assert.throws(() => selectPlanWork(result, { limit: 0 }));
});

test('進捗引数は限定表示とJSONを組み合わせ未知・重複・競合を拒否する', () => {
  assert.deepEqual(parseProgressArguments(['--json', '--next', '3']), { json: true, limit: 3 });
  assert.deepEqual(parseProgressArguments(['--item', 'DEV-123', '--item', 'DEV-124']), { json: false, ids: ['DEV-123', 'DEV-124'] });
  assert.deepEqual(parseProgressArguments(['--next', '2', '--running', 'DEV-120']),
    { json: false, limit: 2, running: ['DEV-120'] });
  assert.deepEqual(parseProgressArguments(['--item', 'DEV-123', '--verifying', 'DEV-120']),
    { json: false, ids: ['DEV-123'], verifying: ['DEV-120'] });
  assert.throws(() => parseProgressArguments(['--verifying', 'DEV-120']));
  assert.throws(() => parseProgressArguments(['--next', '1', '--verifying', 'DEV-120', '--verifying', 'DEV-120']));
  for (const args of [['--next'], ['--next', '0'], ['--next', '51'], ['--item', 'DEV-123', '--next', '2'],
    ['--item', 'DEV-123', '--item', 'DEV-123'], ['--running', 'DEV-120'], ['--unknown']]) assert.throws(() => parseProgressArguments(args));
});

test('簡潔表示は最新の根拠を残し省略を明示する', () => {
  const item = { id: 'DEV-001', title: '作業', state: '実施中', evidence: '古い根拠と最新の根拠' };
  assert.deepEqual(briefPlanItem(item, 3), { ...item, evidence: 'の根拠', evidence_truncated: true });
  assert.equal(briefPlanItem(item, 100).evidence_truncated, false);
  assert.deepEqual(parseProgressArguments(['--brief', '--item', 'DEV-001']), { json: false, brief: true, ids: ['DEV-001'] });
  assert.throws(() => parseProgressArguments(['--brief']));
  assert.throws(() => parseProgressArguments(['--brief', '--brief', '--item', 'DEV-001']));
});

test('進捗照会の比較は同じ状態・根拠末尾・依存判定を要求する', () => {
  const item = { id: 'DEV-001', title: '作業', state: '実施中', evidence: '根拠' };
  const full = { plan: { completed: 1 }, migration: {}, selected: [item], explanations: [{ id: item.id }] };
  const brief = { ...full, selected: [briefPlanItem(item)] };
  assert.equal(compareProgressViews(full, brief), true);
  assert.equal(compareProgressViews(full, { ...brief, explanations: [] }), false);
  assert.equal(compareProgressViews(full, { ...brief, selected: [{ ...brief.selected[0], state: '完了' }] }), false);
});

test('開発計画は完了・保留・対象外を区別し対象外を分母から除く', () => {
  const result = parsePlanProgress(plan('| DEV-001 完了作業 | 完了 | 検証済み |\n| DEV-002 継続作業 | 保留 | 再開条件 |\n| DEV-003 対象外作業 | 対象外 | 理由 |'));
  assert.equal(result.total, 3);
  assert.equal(result.applicable, 2);
  assert.equal(result.completed, 1);
  assert.equal(result.percent, 50);
  assert.equal(result.states['保留'], 1);
});

test('拡張桁の計画IDを集計と項目指定で保持する', () => {
  const result = parsePlanProgress(plan('| DEV-1000 作業 | 実施中 | 根拠 |\n| DEV-10000 別 | 完了 | 証拠 |'));
  const options = parseProgressArguments(['--item', 'DEV-10000']);
  assert.equal(result.completed, 1);
  assert.equal(selectPlanWork(result, options)[0].id, 'DEV-10000');
  assert.throws(() => parseProgressArguments(['--item', 'DEV-01']));
  assert.throws(() => parsePlanProgress(plan('| DEV-1000 A | 完了 | 証拠 |\n| DEV-1000 B | 実施中 | 根拠 |')));
});

test('計画の重複・未知状態・根拠なしを拒否し空の分母を百分率にしない', () => {
  for (const rows of [
    '| DEV-001 A | 完了 | 根拠 |\n| DEV-001 B | 実施中 | 根拠 |',
    '| DEV-001 A | 不明 | 根拠 |',
    '| DEV-001 A | 完了 |  |',
  ]) assert.throws(() => parsePlanProgress(plan(rows)));
  assert.equal(parsePlanProgress(plan('| DEV-001 A | 対象外 | 理由 |')).percent, null);
});

test('移行台帳は部分対応を完了に加算せず廃止と現役の分母を区別する', () => {
  const result = summarizeMigration(['covered', 'partial', 'retired', 'unreviewed'].map((audit_state, i) => ({ id: `LTC-000${i}`, audit_state })));
  assert.equal(result.total, 4);
  assert.equal(result.dispositionPercent, 50);
  assert.equal(result.activeCoveragePercent, 100 / 3);
  assert.equal(summarizeMigration([{ id: 'LTC-0001', audit_state: 'retired' }]).activeCoveragePercent, null);
  assert.throws(() => summarizeMigration([{ id: 'LTC-0001', audit_state: 'unknown' }]));
  assert.throws(() => summarizeMigration([{ id: 'x', audit_state: 'covered' }, { id: 'x', audit_state: 'partial' }]));
});

test('現行の正本から計画と移行の集計を生成する', () => {
  const planResult = parsePlanProgress(readFileSync('docs/DEVELOPMENT_PLAN.md', 'utf8'),
    readFileSync('docs/DEVELOPMENT_EXECUTION_HISTORY.md', 'utf8'));
  const migration = summarizeMigration(JSON.parse(readFileSync('tests-node/legacy-test-crosswalk.json', 'utf8')).cases);
  assert.ok(planResult.applicable > 0);
  assert.equal(migration.total, Object.values(migration.states).reduce((a, b) => a + b, 0));
  assert.match(formatProgress(planResult, migration), /進捗/);
  assert.match(formatProgress(planResult, migration), /検証対象: Windows/u);
  assert.equal(planResult.total, Object.values(planResult.states).reduce((a, b) => a + b, 0));
  assert.equal(planResult.completed, planResult.states['完了']);
  assert.equal(planResult.percent, 100 * planResult.completed / planResult.applicable);
  assert.equal(migration.states.partial, 0);
  assert.equal(migration.states.unreviewed, 0);
  assert.equal(migration.dispositionPercent, 100);
});

test('完了・対象外を履歴から復元し重複と未完了の混入を拒否する', () => {
  const current = plan('| DEV-002 次 | 実施中 | 残条件 |');
  const history = (rows) => '### 開発計画の完了・対象外記録\n| 優先項目 | 状態 | 根拠 |\n|---|---|---|\n' + rows;
  const result = parsePlanProgress(current, history('| DEV-001 済 | 完了 | 証拠 |'));
  assert.equal(result.total, 2);
  assert.equal(result.completed, 1);
  assert.throws(() => parsePlanProgress(current, history('| DEV-002 重複 | 完了 | 証拠 |')));
  assert.throws(() => parsePlanProgress(current, history('| DEV-003 未完 | 保留 | 条件 |')));
});
