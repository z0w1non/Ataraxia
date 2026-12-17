import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLiveWorkflowOptions } from '../support/live-workflow-options.js';
import { createDiagnosticCompletionPort } from '../support/live-workflow-diagnostic-fault.js';
import { selectLiveWorkflowEvidence } from '../support/live-workflow-evidence.js';

test('途中失敗の診断指定は単一case・単回実行のVerifierに限定する', () => {
  assert.equal(parseLiveWorkflowOptions(['--case', 'review-to-apply', '--diagnostic-fail-role', 'verifier']).diagnosticFailRole, 'verifier');
  for (const args of [
    ['--all', '--diagnostic-fail-role', 'verifier'],
    ['--case', 'x', '--diagnostic-fail-role', 'executor'],
    ['--case', 'x', '--diagnostic-fail-role', 'verifier', '--repetitions', '2'],
    ['--case', 'x', '--diagnostic-fail-role', 'verifier', '--warmups', '1'],
  ]) assert.throws(() => parseLiveWorkflowOptions(args));
});

test('診断障害は指定ロールのモデル呼出し前だけ発生し他の応答は透過する', async () => {
  const calls = [];
  const send = createDiagnosticCompletionPort(async (...args) => { calls.push(args); return 'response'; }, 'verifier');
  assert.equal(await send({}, { response_format: { json_schema: { name: 'core_response' } } }), 'response');
  await assert.rejects(send({}, { response_format: { json_schema: { name: 'verifier_response' } } }), { code: 'DIAGNOSTIC_INJECTED_FAILURE' });
  assert.equal(calls.length, 1);
  const normal = createDiagnosticCompletionPort(async () => 'normal');
  assert.equal(await normal({}, { response_format: { json_schema: { name: 'verifier_response' } } }), 'normal');
});

test('障害注入は復旧前の非同期証拠取得を待ち、一度だけ発生する', async () => {
  let captured = false;
  const send = createDiagnosticCompletionPort(async () => 'response', 'verifier', async () => {
    await Promise.resolve();
    captured = true;
  });
  const request = { response_format: { json_schema: { name: 'verifier_response' } } };
  await assert.rejects(send({}, request), { code: 'DIAGNOSTIC_INJECTED_FAILURE' });
  assert.equal(captured, true);
  assert.equal(await send({}, request), 'response');
});

test('失敗時のみ復旧前の状態を証拠に使用し保存元を変更しない', () => {
  const persisted = { state: { history: [] }, workspaceDirectory: 'workspace' };
  const before = { task: {}, state: { history: [{ role: 'executor', status: 'complete' }] } };
  const selected = selectLiveWorkflowEvidence(persisted, before, true);
  assert.equal(selected.state.history[0].role, 'executor');
  assert.equal(selected.workspaceDirectory, 'workspace');
  selected.state.history.length = 0;
  assert.equal(before.state.history.length, 1);
  assert.equal(selectLiveWorkflowEvidence(persisted, before, false), persisted);
  assert.equal(selectLiveWorkflowEvidence(persisted, null, true), persisted);
});
