import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCoreWorkflowSummary } from '../../src/domain/core-workflow-summary.js';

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
