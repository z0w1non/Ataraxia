import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkflowFailureReport } from '../../src/application/workflow-failure-report.js';

test('失敗コードを分類し本文や秘密を通知へ含めない', () => {
  for (const [code, category] of [
    ['MODEL_UNAVAILABLE', 'connection'], ['ETIMEDOUT', 'timeout'], ['MODEL_RESPONSE_TRUNCATED', 'output_limit'],
    ['MODEL_RESPONSE_INVALID_JSON', 'response_format'], ['ENOSPC', 'storage'],
    ['SNAPSHOT_DISK_SPACE_INSUFFICIENT', 'storage'], ['WORKFLOW_ALREADY_RUNNING', 'busy'],
    ['PROCESS_TERMINATION_UNCONFIRMED', 'recovery'], ['UNKNOWN_PRIVATE_TEXT', 'unknown'],
  ]) {
    const report = createWorkflowFailureReport(Object.assign(new Error('PRIVATE API KEY'), { code }));
    assert.equal(report.category, category);
    assert.doesNotMatch(JSON.stringify(report), /PRIVATE|API KEY/u);
  }
});

test('復旧失敗を優先し未確認時は安全な対処だけを示す', () => {
  const failure = new AggregateError([Object.assign(new Error('secret'), { code: 'MODEL_UNAVAILABLE' }),
    new Error('restore failed')], 'private');
  failure.workflowRecovery = 'failed';
  const report = createWorkflowFailureReport(failure);
  assert.equal(report.category, 'recovery');
  assert.equal(report.recovery, 'failed');
  assert.deepEqual(report.actions, ['recovery', 'logs']);
  assert.doesNotMatch(JSON.stringify(report), /secret|private|restore failed/u);
});
