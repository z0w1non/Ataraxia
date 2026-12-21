import test from 'node:test';
import assert from 'node:assert/strict';
import { expandRoleplayTags, validateRoleplayProfile, resolveRoleplaySelection } from '../../src/domain/roleplay.js';
import { installDesignedWorkflow, nextWorkflowState, selectDirectReporterStage, isWorkflowWorkRoleId } from '../../src/domain/workflow-model.js';
import { enterReporterContinuation } from '../../src/domain/reporter-continuation.js';

const persona = { id: '123e4567-e89b-12d3-a456-426614174000', kind: 'persona', name: '葵', description: '{{user}}と{{char}}', has_icon: false };
const character = { ...persona, id: '123e4567-e89b-12d3-a456-426614174001', kind: 'character', name: '花' };
test('役割名を文字列として展開し、未選択のタグを保持する', () => {
  assert.equal(expandRoleplayTags('{{user}}と{{char}}', { persona, character }), '葵と花');
  assert.equal(expandRoleplayTags('{{user}}と{{char}}', { persona }), '葵と{{char}}');
  assert.equal(expandRoleplayTags('{{user}}', { persona: { name: '$&' } }), '$&');
});
test('プロフィールと独立した選択を検証する', () => {
  assert.deepEqual(validateRoleplayProfile(persona), persona);
  assert.throws(() => validateRoleplayProfile({ ...persona, id: '../bad' }));
  assert.deepEqual(resolveRoleplaySelection({ persona: persona.id, character: '' }, [persona, character]), { persona, character: null });
  assert.throws(() => resolveRoleplaySelection({ persona: character.id }, [persona, character]));
});
test('キャラクターは作業ロールに選ばれず最終回答と続きの生成に使われる', () => {
  const task = { roles: [{ id: 'core' }, { id: 'researcher' }, { id: 'reporter', display_name: '報告' },
    { id: 'charactor', display_name: 'キャラクター' }], workflow: { terminal_state: 'Complete',
    stages: [{ id: 'Core', role: 'core' }] } };
  assert.equal(isWorkflowWorkRoleId('charactor'), false);
  const result = installDesignedWorkflow(task, { workflow: { roles: [{ role: 'researcher', display_name: '調査' }] } },
    { maxWorkflowRoles: 2, createRequestId: () => 'a'.repeat(32), finalRole: 'charactor' });
  const final = result.workflow.stages.find((stage) => stage.role === 'charactor');
  assert.ok(final);
  assert.equal(nextWorkflowState({}, result.workflow, final, {}).phase, 'Complete');
  const state = { phase: 'Complete', history: [{ phase: final.id, role: 'charactor', status: 'complete',
    result: { response_text: '回答' } }] };
  assert.equal(enterReporterContinuation(result, state).phase, final.id);
  assert.equal(selectDirectReporterStage(task, 'charactor').workflow.stages[0].role, 'charactor');
});
