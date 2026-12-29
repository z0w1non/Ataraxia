import test from 'node:test';
import assert from 'node:assert/strict';
import { describeWorkflowFailure } from '../../src/presentation/workflow-failure-presentation.js';

test('通知の表示先と操作を既知の値に限定する', () => {
  assert.deepEqual(describeWorkflowFailure({ version: 1, category: 'connection', code: 'MODEL_UNAVAILABLE',
    stage: 'role_execution', role: 'researcher', recovery: 'not_required',
    actions: ['connection', 'private', 'logs', 'connection'] }), {
    messageKey: 'gui_workflow_failure_connection', code: 'MODEL_UNAVAILABLE', stage: 'role_execution',
    role: 'researcher', recovery: 'not_required', actions: ['connection', 'logs'],
  });
  assert.deepEqual(describeWorkflowFailure({ version: 2, category: 'private', code: '<secret>',
    role: '<secret>', actions: [] }), {
    messageKey: 'gui_workflow_failure_unknown', code: 'WORKFLOW_UNKNOWN', stage: 'unknown',
    role: null, recovery: 'unknown', actions: ['status', 'logs'],
  });
});
