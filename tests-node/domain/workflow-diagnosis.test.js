import test from 'node:test';
import assert from 'node:assert/strict';
import { diagnoseWorkflowLog } from '../../src/domain/workflow-diagnosis.js';

test('summarizes only the latest Node workflow run and omits request or error message text', () => {
  const records = [
    { timestamp: '2026-12-07T10:00:00.000Z', process_id: 21, event: 'workflow-run-started', workflow_run_id: 'run-old' },
    { timestamp: '2026-12-07T10:00:01.000Z', process_id: 21, event: 'workflow-role-started', workflow_run_id: 'run-old', role: 'researcher', phase: 'Research' },
    { timestamp: '2026-12-07T10:00:02.000Z', process_id: 21, event: 'workflow-role-completed', workflow_run_id: 'run-old', role: 'researcher', phase: 'Research' },
    { timestamp: '2026-12-07T11:00:00.000Z', process_id: 22, event: 'workflow-run-started', workflow_run_id: 'run-latest' },
    { timestamp: '2026-12-07T11:00:01.000Z', process_id: 22, event: 'workflow-role-started', workflow_run_id: 'run-latest', role: 'reporter', phase: 'Report' },
    { timestamp: '2026-12-07T11:00:02.000Z', process_id: 22, event: 'workflow-role-failed', workflow_run_id: 'run-latest', role: 'reporter', phase: 'Report', error_code: 'MODEL_TIMEOUT', message: 'sensitive request body' },
    '{invalid',
  ];
  const result = diagnoseWorkflowLog(records.map((record) => typeof record === 'string' ? record : JSON.stringify(record)).join('\n'));
  assert.equal(result.workflow_run_id, 'run-latest');
  assert.equal(result.gui_process_id, 22);
  assert.deepEqual(result.roles_started, ['reporter']);
  assert.deepEqual(result.roles_completed, []);
  assert.deepEqual(result.failure, { event: 'workflow-role-failed', role: 'reporter', exception_type: '', script: '', line: 0, error_code: 'MODEL_TIMEOUT' });
  assert.doesNotMatch(JSON.stringify(result), /sensitive request body/u);
  assert.equal(result.invalid_line_count, 1);
});

test('selects the chronologically latest ISO timestamp across timezone offsets', () => {
  const records = [
    { timestamp: '2026-12-07T04:00:00.000Z', process_id: 90, event: 'workflow-run-started', workflow_run_id: 'later-utc' },
    { timestamp: '2026-12-07T05:00:00.000+02:00', process_id: 91, event: 'workflow-run-started', workflow_run_id: 'earlier-offset' },
    { timestamp: '2026-12-07T04:00:01.000Z', process_id: 90, event: 'workflow-role-started', workflow_run_id: 'later-utc', role: 'reporter' },
  ];
  const result = diagnoseWorkflowLog(records.map((record) => JSON.stringify(record)).join('\n'));
  assert.equal(result.workflow_run_id, 'later-utc');
  assert.equal(result.gui_process_id, 90);
});

test('summarizes the latest legacy PowerShell runner process without exposing exception messages', () => {
  const records = [
    { timestamp_utc: '2026-12-07T12:00:00.000Z', process_id: 80, event: 'agent_runner_started', data: {} },
    { timestamp_utc: '2026-12-07T12:00:01.000Z', process_id: 80, event: 'agent_role_invocation_started', data: { role: 'researcher' } },
    { timestamp_utc: '2026-12-07T12:00:02.000Z', process_id: 80, event: 'agent_role_invocation_completed', data: { role: 'researcher' } },
    { timestamp_utc: '2026-12-07T12:00:03.000Z', process_id: 80, event: 'agent_runner_finished', data: { final_phase: 'Complete' } },
  ];
  const result = diagnoseWorkflowLog(records.map((record) => JSON.stringify(record)).join('\n'));
  assert.equal(result.agent_process_id, 80);
  assert.deepEqual(result.roles_started, ['researcher']);
  assert.deepEqual(result.roles_completed, ['researcher']);
  assert.equal(result.summary, '実行は終了しました。最終フェーズ: Complete');
});

test('rejects missing or unusable workflow logs', () => {
  assert.throws(() => diagnoseWorkflowLog('not json'), { code: 'WORKFLOW_DIAGNOSIS_NO_EVENTS' });
});
