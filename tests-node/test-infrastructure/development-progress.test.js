import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsePlanProgress, summarizeMigration, formatProgress, selectPlanWork, parseProgressArguments } from '../../scripts/development-progress.js';

const plan = (rows) => `### 現在の進捗
| 優先項目 | 状態 | 現在の根拠・次の作業 |
|---|---|---|
${rows}

次の節
`;

test('再開時の絞り込みは計画順を保ち保留と完了を自動選択しない', () => {
  const result = parsePlanProgress(plan('| DEV-003 保留 | 保留 | 再開条件 |\n| DEV-002 作業 | 実施中 | 根拠 |\n| DEV-001 完了 | 完了 | 根拠 |\n| DEV-004 次 | 承認済み | 根拠 |'));
  assert.deepEqual(selectPlanWork(result, { limit: 1 }).map((item) => item.id), ['DEV-002']);
  assert.deepEqual(selectPlanWork(result, { ids: ['DEV-003', 'DEV-001'] }).map((item) => item.id), ['DEV-003', 'DEV-001']);
  assert.throws(() => selectPlanWork(result, { ids: ['DEV-999'] }));
  assert.throws(() => selectPlanWork(result, { limit: 0 }));
});

test('進捗引数は限定表示とJSONを組み合わせ未知・重複・競合を拒否する', () => {
  assert.deepEqual(parseProgressArguments(['--json', '--next', '3']), { json: true, limit: 3 });
  assert.deepEqual(parseProgressArguments(['--item', 'DEV-123', '--item', 'DEV-124']), { json: false, ids: ['DEV-123', 'DEV-124'] });
  for (const args of [['--next'], ['--next', '0'], ['--next', '51'], ['--item', 'DEV-123', '--next', '2'],
    ['--item', 'DEV-123', '--item', 'DEV-123'], ['--unknown']]) assert.throws(() => parseProgressArguments(args));
});

test('統合計画は完了・保留・対象外を区別し対象外を分母から除く', () => {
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
  const planResult = parsePlanProgress(readFileSync('docs/DEVELOPMENT_PLAN.md', 'utf8'));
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
