import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { selectAvailableWork, explainWork, parseWorkSelectionRules } from '../../scripts/development-work-selection.js';
import { parsePlanProgress } from '../../scripts/development-progress.js';

const item = (id, state = '承認済み', evidence = '記録') => ({ id, state, evidence });
const rule = (priority, requires = [], parallel = true) => ({ priority, requires, parallel, resources: [],
  remaining: '受け入れ確認', environment: 'Windows', resume: '条件充足', scope: '対象範囲' });

test('候補は先行条件を満たせば選択し明示判断待ちと保留は除く', () => {
  const items = [item('DEV-001', '候補'), item('DEV-002', '候補'), item('DEV-003', '保留'), item('DEV-004', '候補')];
  const rules = { 'DEV-001': rule(1), 'DEV-002': { ...rule(1), decisionRequired: true },
    'DEV-003': rule(1), 'DEV-004': rule(1, [{ id: 'DEV-001', complete: true }]) };
  assert.deepEqual(selectAvailableWork(items, rules, 5).map(({ id }) => id), ['DEV-001']);
  assert.ok(explainWork(items, rules, 'DEV-002').reasons.includes('明示判断待ち'));
  items[0].state = '完了';
  assert.deepEqual(selectAvailableWork(items, rules, 5).map(({ id }) => id), ['DEV-004']);
  rules['DEV-002'].decisionRequired = 'true';
  assert.throws(() => selectAvailableWork(items, rules, 5), /判断条件/u);
});

test('依存の完了と個別成果を区別し優先度と計画順で独立作業を選ぶ', () => {
  const items = [item('DEV-001', '実施中', '読取経路を検証した'), item('DEV-002'), item('DEV-003'),
    item('DEV-004'), item('DEV-005', '保留')];
  const rules = { 'DEV-001': rule(3), 'DEV-002': rule(1, [{ id: 'DEV-001', complete: true }]),
    'DEV-003': rule(1, [{ id: 'DEV-001', evidence: '読取経路を検証' }]),
    'DEV-004': rule(1), 'DEV-005': rule(0) };
  assert.deepEqual(selectAvailableWork(items, rules, 3).map((x) => x.id), ['DEV-003', 'DEV-004', 'DEV-001']);
  assert.equal(explainWork(items, rules, 'DEV-002').available, false);
  assert.equal(explainWork(items, rules, 'DEV-005').available, false);
  assert.equal(explainWork(items, rules, 'DEV-003').available, true);
});

test('未知ID・循環・重複条件・欠落した選択規則は選択を拒否する', () => {
  const items = [item('DEV-001'), item('DEV-002')];
  for (const rules of [
    { 'DEV-001': rule(1) },
    { 'DEV-001': rule(1, [{ id: 'DEV-999', complete: true }]), 'DEV-002': rule(1) },
    { 'DEV-001': rule(1, [{ id: 'DEV-002', complete: true }]), 'DEV-002': rule(1, [{ id: 'DEV-001', complete: true }]) },
    { 'DEV-001': rule(1, [{ id: 'DEV-002', complete: true }, { id: 'DEV-002', complete: true }]), 'DEV-002': rule(1) },
  ]) assert.throws(() => selectAvailableWork(items, rules, 2));
});

test('実行中作業と共有範囲が競合する場合は独立作業を選ぶ', () => {
  const items = [item('DEV-001', '実施中'), item('DEV-002'), item('DEV-003'), item('DEV-004')];
  const rules = { 'DEV-001': { ...rule(1), resources: ['GUI'] }, 'DEV-002': { ...rule(1), resources: ['GUI'] },
    'DEV-003': rule(2), 'DEV-004': { ...rule(1, [], false), serialReason: '同一の管理プロセス' } };
  assert.deepEqual(selectAvailableWork(items, rules, 3, { running: ['DEV-001'] }).map((x) => x.id), ['DEV-003']);
  assert.match(explainWork(items, rules, 'DEV-002', { running: ['DEV-001'] }).reasons[0], /競合/u);
});

test('同じファイルを別 worktree で変更し統合時に意図を照合する', () => {
  const items = [item('DEV-001', '実施中'), item('DEV-002')];
  const rules = {
    'DEV-001': { ...rule(1, [], false), resources: ['file:scripts/shared.js', 'テスト基盤'] },
    'DEV-002': { ...rule(1, [], false), resources: ['file:scripts/shared.js', 'テスト基盤'] },
  };
  const result = explainWork(items, rules, 'DEV-002', { running: ['DEV-001'] });
  assert.equal(result.available, true);
  assert.deepEqual(result.integrationRisks, [{ with: 'DEV-001', resources: ['file:scripts/shared.js', 'テスト基盤'] }]);
  rules['DEV-002'].resources.push('Windows GUI');
  rules['DEV-001'].resources.push('Windows GUI');
  assert.equal(explainWork(items, rules, 'DEV-002', { running: ['DEV-001'] }).available, false);
});

test('実装は並行し、同じ検証資源を使う実行だけを待つ', () => {
  const items = [item('DEV-001', '実施中'), item('DEV-002')];
  const rules = {
    'DEV-001': { ...rule(1), resources: ['file:scripts/shared.js'], verificationResources: ['Windows GUI'] },
    'DEV-002': { ...rule(1), resources: ['file:scripts/shared.js'], verificationResources: ['Windows GUI'] },
  };
  const result = explainWork(items, rules, 'DEV-002', { running: ['DEV-001'], verifying: ['DEV-001'] });
  assert.equal(result.available, true);
  assert.deepEqual(result.verificationConflicts, [{ with: 'DEV-001', resources: ['Windows GUI'] }]);
  assert.deepEqual(explainWork(items, rules, 'DEV-002').verificationConflicts, []);
});

test('別ファイルの変更を許し、同一ファイルと排他検証資源を識別する', () => {
  const items = [item('DEV-001', '実施中'), item('DEV-002'), item('DEV-003')];
  const rules = {
    'DEV-001': { ...rule(1), resources: ['file:scripts/test-a.js', 'Windows GUI'] },
    'DEV-002': { ...rule(1), resources: ['file:scripts/b.js'], verificationAfter: ['DEV-001'] },
    'DEV-003': { ...rule(1), resources: ['file:scripts/test-a.js', 'Windows GUI'] },
  };
  const independent = explainWork(items, rules, 'DEV-002', { running: ['DEV-001'] });
  assert.equal(independent.available, true);
  assert.deepEqual(independent.verificationPending, ['DEV-001']);
  const conflict = explainWork(items, rules, 'DEV-003', { running: ['DEV-001'] });
  assert.match(conflict.reasons[0], /Windows GUI/u);
  assert.deepEqual(conflict.integrationRisks, [{ with: 'DEV-001', resources: ['file:scripts/test-a.js'] }]);
  items[0].state = '完了';
  assert.deepEqual(explainWork(items, rules, 'DEV-002').verificationPending, []);
  rules['DEV-001'].resources = ['テスト基盤'];
  assert.equal(explainWork(items, rules, 'DEV-003', { running: ['DEV-001'] }).available, true);
  rules['DEV-002'].verificationAfter = ['DEV-999'];
  assert.throws(() => explainWork(items, rules, 'DEV-002'), /検証の先行条件/u);
});

test('既存作業の間に追加した前提が整うまで後続を待たせ、独立作業の順序を保つ', () => {
  const items = [item('DEV-001'), item('DEV-005'), item('DEV-002'), item('DEV-003'), item('DEV-004')];
  const rules = {
    'DEV-001': rule(1),
    'DEV-005': rule(1, [{ id: 'DEV-001', complete: true }]),
    'DEV-002': rule(1, [{ id: 'DEV-005', complete: true }]),
    'DEV-003': rule(1), 'DEV-004': rule(2),
  };
  const next = () => selectAvailableWork(items, rules, 5).map(({ id }) => id);
  assert.deepEqual(next(), ['DEV-001', 'DEV-003', 'DEV-004']);
  items[0].state = '完了';
  assert.deepEqual(next(), ['DEV-005', 'DEV-003', 'DEV-004']);
  items[1].state = '完了';
  assert.deepEqual(next(), ['DEV-002', 'DEV-003', 'DEV-004']);
});

test('実計画の優先順位と個別成果の不足を照合する', () => {
  const markdown = readFileSync(new URL('../../docs/DEVELOPMENT_PLAN.md', import.meta.url), 'utf8');
  const archive = readFileSync(new URL('../../docs/DEVELOPMENT_EXECUTION_HISTORY.md', import.meta.url), 'utf8');
  const { items } = parsePlanProgress(markdown, archive), rules = parseWorkSelectionRules(markdown, archive);
  const inventoryComplete = items.find(({ id }) => id === 'DEV-136').state === '完了';
  const auditComplete = items.find(({ id }) => id === 'DEV-143').state === '完了';
  assert.equal(explainWork(items, rules, 'DEV-136', { running: auditComplete ? [] : ['DEV-143'] }).available,
    !inventoryComplete);
  assert.equal(explainWork(items, rules, 'DEV-143').verificationPending.includes('DEV-136'), !inventoryComplete);
  const next = selectAvailableWork(items, rules, 50);
  if (items.find(({ id }) => id === 'DEV-266').state !== '完了') assert.equal(next[0].id, 'DEV-266');
  const approvedTimeline = items.map(item => item.id === 'DEV-212' ? { ...item, state: '承認済み' } : item);
  if (items.find(item => item.id === 'DEV-212').state === '完了') assert.equal(explainWork(items, rules, 'DEV-212').available, false);
  assert.equal(explainWork(approvedTimeline, rules, 'DEV-212').available, items.find(({ id }) => id === 'DEV-265').state === '完了'
    && items.find(({ id }) => id === 'DEV-228').state === '完了');
  const withoutReader = items.map((item) => item.id === 'DEV-229' ? { ...item, evidence: '未確認' } : item);
  assert.equal(explainWork(withoutReader, rules, 'DEV-238').available, false);
  for (const rule of Object.values(rules)) for (const dependency of rule.requires) {
    if (dependency.evidence) assert.ok(items.find(({ id }) => id === dependency.id).evidence.includes(dependency.evidence),
      dependency.id + ' の成果記録がありません。');
  }
});
