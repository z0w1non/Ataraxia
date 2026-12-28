import test from 'node:test';
import assert from 'node:assert/strict';
import { assertCoreWorkflowMatchesRequest, getRequiredCoreWorkflowRoles } from '../../src/domain/core-workflow-intent.js';

test('明示された読取専用の代替ロールだけを対応する工程で許可する', () => {
  const roles = [{ id: 'researcher' }, { id: 'reviewer' }, { id: 'analyst', substitutes_for: ['researcher'] },
    { id: 'critic', substitutes_for: ['reviewer'] }, { id: 'executor' }, { id: 'verifier' }];
  const goal = 'Explain why the total differs.';
  assert.deepEqual(getRequiredCoreWorkflowRoles(goal, roles), ['researcher']);
  assert.equal(assertCoreWorkflowMatchesRequest(goal, design('analyst'), roles.map(role => role.id), roles), true);
  assert.throws(() => assertCoreWorkflowMatchesRequest(goal, design('critic'), roles.map(role => role.id), roles), /researcher/u);
  assert.throws(() => assertCoreWorkflowMatchesRequest(goal, design('analyst', 'reviewer'), roles.map(role => role.id), roles), /exactly one/u);
  const change = 'Implement the change and verify it.';
  assert.deepEqual(getRequiredCoreWorkflowRoles(change, roles), ['executor', 'verifier']);
  assert.throws(() => assertCoreWorkflowMatchesRequest(change, design('analyst'), roles.map(role => role.id), roles), /executor/u);
});

const availableRoles = ['researcher', 'planner', 'impact_reviewer', 'reviewer', 'security_reviewer', 'verifier', 'executor', 'improver'];
const design = (...roles) => ({ workflow: { roles: roles.map((role) => ({ role, display_name: role })) } });

test('requires one preferred role for direct questions and how-to requests', () => {
  assert.throws(() => assertCoreWorkflowMatchesRequest('What is 2 + 2?', design('researcher', 'verifier'), availableRoles), /exactly one work role/u);
  assert.throws(() => assertCoreWorkflowMatchesRequest('What is 2 + 2?', design('executor'), availableRoles), /researcher/u);
  assert.throws(() => assertCoreWorkflowMatchesRequest('How do I fix a flat tire?', design('executor'), availableRoles), /researcher/u);
  assert.equal(assertCoreWorkflowMatchesRequest('What is 2 + 2?', design('researcher'), availableRoles), true);
});

test('requires deterministic composite roles in the intended order', () => {
  const goal = 'Create answer.txt with exactly 4, then verify its contents.';
  assert.throws(() => assertCoreWorkflowMatchesRequest(goal, design('verifier'), availableRoles), /executor.*verifier/u);
  assert.throws(() => assertCoreWorkflowMatchesRequest(goal, design('verifier', 'executor'), availableRoles), /executor.*verifier/u);
  assert.equal(assertCoreWorkflowMatchesRequest(goal, design('executor', 'verifier'), availableRoles), true);
  assert.throws(() => assertCoreWorkflowMatchesRequest('Plan and implement the migration.', design('executor', 'planner'), availableRoles), /planner.*executor/u);
});

test('rejects requested review, security, and impact roles in the wrong position', () => {
  assert.throws(() => assertCoreWorkflowMatchesRequest('Implement the change and review it.', design('reviewer', 'executor'), availableRoles), /executor.*reviewer/u);
  assert.throws(() => assertCoreWorkflowMatchesRequest('Plan and implement the migration.', design('executor', 'planner'), availableRoles), /planner.*executor/u);
  assert.throws(() => assertCoreWorkflowMatchesRequest('Implement the change and audit its security.', design('security_reviewer', 'executor'), availableRoles), /executor.*security_reviewer/u);
  assert.throws(() => assertCoreWorkflowMatchesRequest('Assess compatibility and implement the migration.', design('executor', 'impact_reviewer'), availableRoles), /impact_reviewer.*executor/u);
});

test('does not add a redundant reviewer when verification was requested alone', () => {
  assert.throws(() => assertCoreWorkflowMatchesRequest('Implement the change and verify it.', design('executor', 'reviewer', 'verifier'), availableRoles), /executor.*verifier/u);
  assert.equal(assertCoreWorkflowMatchesRequest('Implement the change, review it, and verify it.',
    design('executor', 'reviewer', 'verifier'), availableRoles), true);
});

test('defers focused-role preference when the preferred specialist is unavailable', () => {
  assert.equal(assertCoreWorkflowMatchesRequest('What is 2 + 2?', design('planner'), ['planner']), true);
});

test('accepts the PowerShell reference suite single-role contracts and rejects overbuilt plans', () => {
  const cases = [
    ['日本の首都はどこですか？', 'researcher'],
    ['京都3日旅行の行程を作成してください。', 'planner'],
    ['添付資料を要約してください。', 'researcher'],
    ['この差分を変更せずにレビューしてください。', 'reviewer'],
    ['運用手順書の中で、担当者が判断に迷いそうな箇所を洗い出してください。本文の改稿はまだ不要です。', 'reviewer'],
    ['Explain why first-time users sometimes struggle with checklists.', 'researcher'],
    ['このコードの脆弱性を監査してください。', 'security_reviewer'],
    ['answer.txtの内容が4だけか確認してください。', 'verifier'],
    ['既存アプリにログイン機能を実装してください。', 'executor'],
    ['Use the existing reviewer findings to prepare a prioritized repair plan.', 'improver'],
  ];
  for (const [goal, role] of cases) {
    assert.equal(assertCoreWorkflowMatchesRequest(goal, design(role), availableRoles), true, `${goal}: expected ${role}`);
    if (role !== 'researcher') {
      assert.throws(() => assertCoreWorkflowMatchesRequest(goal, design('researcher'), availableRoles), /focused request|should use/u, goal);
    }
  }
  assert.throws(() => assertCoreWorkflowMatchesRequest('Implement a bug fix in the current application.',
    design('executor', 'reviewer'), availableRoles), /exactly one work role/u);
});

test('accepts the PowerShell reference suite ordered composite-role contracts', () => {
  const cases = [
    ['Fix this code and audit it for security vulnerabilities.', ['executor', 'security_reviewer']],
    ['Assess compatibility, data, dependency, and user-visible impact before implementing this refactor.', ['impact_reviewer', 'executor']],
    ['Plan and assess compatibility impact before implementing this migration.', ['planner', 'impact_reviewer', 'executor']],
    ['Review this patch and prepare a repair plan from its findings.', ['reviewer', 'improver']],
    ['Use the review findings to fix this code and verify the corrections.', ['improver', 'executor', 'verifier']],
    ['Plan, implement, then verify this code change.', ['planner', 'executor', 'verifier']],
    ['Plan and create migration-brief.md. Assess compatibility before implementation, audit its security, and verify the required headings.',
      ['planner', 'impact_reviewer', 'executor', 'security_reviewer', 'verifier']],
  ];
  for (const [goal, roles] of cases) {
    assert.equal(assertCoreWorkflowMatchesRequest(goal, design(...roles), availableRoles), true,
      `${goal}: expected ${roles.join(' -> ')}`);
    const wrongOrder = [...roles].reverse();
    if (roles.length > 1 && wrongOrder.some((role, index) => role !== roles[index])) {
      assert.throws(() => assertCoreWorkflowMatchesRequest(goal, design(...wrongOrder), availableRoles), /ordered work roles|executor|planner|impact_reviewer|reviewer|verifier/u, goal);
    }
  }
});
