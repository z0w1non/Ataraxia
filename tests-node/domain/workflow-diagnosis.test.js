import test from 'node:test';
import assert from 'node:assert/strict';
import { diagnoseWorkflowLog, summarizeWorkflowStageTimings } from '../../src/domain/workflow-diagnosis.js';

test('実評価の段階別時間は既知の項目だけを集計し欠測を保持する', () => {
  const result = summarizeWorkflowStageTimings([
    { event: 'workflow_stage_timing', data: { stage: 'model_request', status: 'passed', elapsed_ms: 20, private: 'secret' } },
    { event: 'workflow_stage_timing', data: { stage: 'total', status: 'failed', elapsed_ms: null } },
    { event: 'workflow_stage_timing', data: { stage: 'private', status: 'passed', elapsed_ms: 10 } },
  ]);
  assert.equal(result.timings.model_request.measured_ms, 20);
  assert.equal(result.timing_quality.total_status, 'missing');
  assert.doesNotMatch(JSON.stringify(result), /secret|private/u);
});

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

test('検証の再試行と復旧を分類し、未知のコードや本文を集計に含めない', () => {
  const events = [
    { event: 'workflow-run-started' },
    { event: 'workflow-role-started', role: 'researcher' },
    { event: 'model_validation_rejected', role: 'researcher', category: 'structured_output_contract', attempt: 0 },
    { event: 'model_validation_rejected', role: 'researcher', category: 'private text', attempt: 1 },
    { event: 'model_retry_started', role: 'researcher', attempt: 1 },
    { event: 'model_retry_started', role: 'researcher', attempt: 2 },
    { event: 'workflow-role-completed', role: 'researcher' },
    { event: 'workflow-role-failed', role: 'executor', error_code: 'MODEL_TIMEOUT', message: 'private text' },
    { event: 'workflow-run-failed', error_code: 'MODEL_TIMEOUT' },
  ].map((event, index) => ({ ...event, workflow_run_id: 'run', timestamp: new Date(index * 1000).toISOString() }));
  const result = diagnoseWorkflowLog(events.map((event) => JSON.stringify(event)).join('\n'));
  assert.deepEqual(result.recovery, {
    validation_rejections: 2, retry_attempts: 2, recovered_roles: 1, unresolved_roles: 0,
    failure_categories: { timeout: 1 }, run_failed: true,
  });
  assert.doesNotMatch(JSON.stringify(result.recovery), /private text/u);
});

test('ロール失敗のない実行は全体の失敗を一度だけ分類する', () => {
  const events = [
    { event: 'workflow-run-started' },
    { event: 'model_validation_rejected', role: 'core' },
    { event: 'workflow-run-failed', error_code: 'REQUEST_ABORTED' },
  ].map((event) => JSON.stringify({ ...event, workflow_run_id: 'run', timestamp: '2026-12-07T00:00:00Z' })).join('\n');
  assert.deepEqual(diagnoseWorkflowLog(events).recovery, {
    validation_rejections: 1, retry_attempts: 0, recovered_roles: 0, unresolved_roles: 1,
    failure_categories: { cancelled: 1 }, run_failed: true,
  });
});

test('段階別時間は欠測と失敗を分け、未知の段階と本文を除外する', () => {
  const events = [
    { event: 'workflow-run-started' },
    { event: 'workflow_stage_timing', stage: 'input_preparation', status: 'passed', elapsed_ms: 12 },
    { event: 'workflow_stage_timing', stage: 'input_preparation', status: 'failed', elapsed_ms: null },
    { event: 'workflow_stage_timing', stage: 'total', status: 'cancelled', elapsed_ms: 20 },
    { event: 'workflow_stage_timing', stage: 'private text', status: 'passed', elapsed_ms: 50 },
  ].map((event) => JSON.stringify({ ...event, workflow_run_id: 'run', timestamp: '2026-12-07T00:00:00Z' })).join('\n');
  const timings = diagnoseWorkflowLog(events).timings;
  assert.deepEqual(timings, {
    input_preparation: { count: 2, measured_ms: 12, missing: 1, failed: 1, cancelled: 0 },
    total: { count: 1, measured_ms: 20, missing: 0, failed: 0, cancelled: 1 },
  });
  assert.doesNotMatch(JSON.stringify(timings), /private text/u);
});

test('時間分布は測定値だけを使い全体時間の欠落と重複を区別する', () => {
  const serialize = (events) => events.map((event) => JSON.stringify({ ...event, workflow_run_id: 'run',
    timestamp: '2026-12-07T00:00:00Z' })).join('\n');
  const events = [{ event: 'workflow-run-started' }, ...[30, 10, null, 20].map((elapsed_ms) => ({
    event: 'workflow_stage_timing', stage: 'model_request', status: 'passed', elapsed_ms, private_text: 'secret',
  }))];
  const quality = diagnoseWorkflowLog(serialize(events)).timing_quality;
  assert.deepEqual(quality, { total_records: 0, total_status: 'missing',
    distributions: { model_request: { measured: 3, missing: 1, p50_ms: 20, p95_ms: 30 } },
    by_status: { model_request: { passed: { measured: 3, missing: 1, p50_ms: 20, p95_ms: 30 } } } });
  events.push(...[40, 41].map((elapsed_ms) => ({ event: 'workflow_stage_timing', stage: 'total', status: 'passed', elapsed_ms })));
  const duplicate = diagnoseWorkflowLog(serialize(events)).timing_quality;
  assert.equal(duplicate.total_status, 'duplicate');
  assert.equal(duplicate.total_records, 2);
  assert.doesNotMatch(JSON.stringify(duplicate), /secret/u);
});

test('時間分布は成功・失敗・取消・停止を混ぜずに比較できる', () => {
  const events = [
    { event: 'workflow-run-started' },
    ...[['passed', 10], ['passed', 20], ['failed', 1000], ['cancelled', null], ['paused', 5]]
      .map(([status, elapsed_ms]) => ({ event: 'workflow_stage_timing', stage: 'model_request', status, elapsed_ms })),
  ].map((event) => JSON.stringify({ ...event, workflow_run_id: 'run', timestamp: '2026-12-07T00:00:00Z' })).join('\n');
  assert.deepEqual(diagnoseWorkflowLog(events).timing_quality.by_status.model_request, {
    passed: { measured: 2, missing: 0, p50_ms: 10, p95_ms: 20 },
    failed: { measured: 1, missing: 0, p50_ms: 1000, p95_ms: 1000 },
    cancelled: { measured: 0, missing: 1, p50_ms: null, p95_ms: null },
    paused: { measured: 1, missing: 0, p50_ms: 5, p95_ms: 5 },
  });
});
