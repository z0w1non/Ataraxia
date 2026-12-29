import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCoreRoleOrder, normalizeCoreWorkflowSelection, normalizeCoreWorkflowSummary } from '../../src/domain/core-workflow-summary.js';

test('宣言された依存順だけを安定して修正し、不正な契約は保持する', () => {
  const output = { workflow: { roles: ['verify', 'review', 'change'].map(role => ({ role })) } };
  const catalog = [{ id: 'verify', after_if_selected: ['change'] }, { id: 'review' }, { id: 'change' }];
  const ordered = normalizeCoreRoleOrder(output, catalog);
  assert.deepEqual(ordered.workflow.roles.map(item => item.role), ['review', 'change', 'verify']);
  assert.deepEqual(output.workflow.roles.map(item => item.role), ['verify', 'review', 'change']);
  assert.equal(normalizeCoreRoleOrder(ordered, catalog), ordered);
  assert.equal(normalizeCoreRoleOrder(output, [...catalog.slice(0, 2), { id: 'change', after_if_selected: ['verify'] }]), output);
  assert.equal(normalizeCoreRoleOrder(output, catalog.slice(0, 2)), output);
  const repeated = { workflow: { roles: [{ role: 'verify' }, { role: 'verify' }] } };
  assert.equal(normalizeCoreRoleOrder(repeated, catalog), repeated);
});

test('依存関係のある全順列を再生成なしで契約順に整える', () => {
  const ids = ['inspect', 'change', 'review', 'verify'];
  const catalog = ids.map((id, index) => ({ id, after_if_selected: index ? [ids[index - 1]] : [] }));
  const permutations = values => values.length ? values.flatMap((value, index) =>
    permutations(values.filter((_, other) => index !== other)).map(tail => [value, ...tail])) : [[]];
  for (const order of permutations(ids)) {
    const output = { workflow: { roles: order.map(role => ({ role })) } };
    assert.deepEqual(normalizeCoreRoleOrder(output, catalog).workflow.roles.map(entry => entry.role), ids);
  }
});

test('会話と役柄のみの解釈では作業ロールを実行せず、複合作業では保持する', () => {
  const output = { interpretation: { modes: ['conversation', 'roleplay'] },
    workflow: { roles: [{ role: 'researcher', display_name: '話者' }] } };
  assert.deepEqual(normalizeCoreWorkflowSelection(output).workflow.roles, []);
  assert.equal(output.workflow.roles.length, 1);
  const work = { ...output, interpretation: { modes: ['roleplay', 'work'] } };
  assert.equal(normalizeCoreWorkflowSelection(work), work);
});

test('Coreの表示言語が異なる場合は選択済みの構造から要約だけを補う', () => {
  const output = { result: 'A reviewer will check the material.', role_text: 'Review the material.',
    workflow: { roles: [{ role: 'reviewer', display_name: 'Review' }] }, clarification_questions: [] };
  const normalized = normalizeCoreWorkflowSummary(output, 'Japanese');
  assert.match(normalized.role_text, /[ぁ-んァ-ン一-龯]/u);
  assert.deepEqual(normalized.workflow, output.workflow);
  assert.deepEqual(normalized.clarification_questions, []);
  assert.equal(output.role_text, 'Review the material.');
  const direct = normalizeCoreWorkflowSummary({ ...output, workflow: { roles: [] } }, 'Japanese');
  assert.match(direct.role_text, /[ぁ-んァ-ン一-龯]/u);
  assert.deepEqual(direct.workflow.roles, []);
});

test('Coreの表示要約だけを補い、選択した工程や質問を変更しない', () => {
  const output = { result: '', role_text: '', workflow: { roles: [{ role: 'researcher', display_name: '調査' }] }, clarification_questions: [] };
  const normalized = normalizeCoreWorkflowSummary(output);
  assert.equal(normalized.result, '調査');
  assert.equal(normalized.role_text, '調査');
  assert.deepEqual(normalized.workflow, output.workflow);
  assert.equal(output.result, '');
  assert.deepEqual(normalizeCoreWorkflowSummary({ ...output, result: '設計', role_text: '' }).role_text, '設計');
  const noDecision = { result: '', role_text: '', workflow: { roles: [] }, clarification_questions: [] };
  assert.equal(normalizeCoreWorkflowSummary(noDecision), noDecision);
  const question = { ...noDecision, clarification_questions: [{ id: 'q1', question: '対象は何ですか。' }] };
  assert.equal(normalizeCoreWorkflowSummary(question).role_text, '対象は何ですか。');
});
