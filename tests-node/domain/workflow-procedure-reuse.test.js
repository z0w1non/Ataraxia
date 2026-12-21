import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateWorkflowProcedureReuse } from '../../scripts/workflow-procedure-reuse.js';
import { evaluateProcedureReuseCases } from '../../scripts/evaluate-workflow-procedure-reuse.js';

function fixture() {
  const definition = { procedure_id: 'review', version: 'v1', definition_sha256: 'a'.repeat(64),
    environment_sha256: 'b'.repeat(64), input_sha256: 'c'.repeat(64), permissions: ['read'] };
  return { procedure: { ...definition }, current: { ...definition }, evidence: { ...definition, verification_stage: 'Verify',
    history: [{ phase: 'Verify', role: 'verifier', status: 'complete', result: { verified: true, evidence: ['synthetic check'] } }] } };
}

test('一致した検証済み手順は候補になり操作許可は付与しない', () => {
  assert.deepEqual(evaluateWorkflowProcedureReuse(fixture()), {
    eligible: true, requires_revalidation: false, reason_codes: [], execution_authorized: false,
  });
});

test('環境・入力・権限・版・定義の不一致と欠測では再確認する', () => {
  for (const [key, value] of Object.entries({ version: 'v2', definition_sha256: 'd'.repeat(64),
    environment_sha256: 'd'.repeat(64), input_sha256: 'd'.repeat(64), permissions: ['write'] })) {
    const input = fixture();
    input.current[key] = value;
    const result = evaluateWorkflowProcedureReuse(input);
    assert.equal(result.eligible, false, key);
    assert.equal(result.requires_revalidation, true, key);
    assert.equal(result.execution_authorized, false, key);
    assert.ok(result.reason_codes.includes(`${key}_mismatch`), key);
  }
  const missing = fixture();
  missing.evidence.history = [];
  assert.ok(evaluateWorkflowProcedureReuse(missing).reason_codes.includes('verification_missing'));
  const forged = fixture();
  forged.evidence.verification_stage = 'Other';
  assert.equal(evaluateWorkflowProcedureReuse(forged).eligible, false);
  assert.equal(evaluateWorkflowProcedureReuse({}).eligible, false);
});

test('未完了または後続の失敗を成功の根拠にしない', () => {
  const input = fixture();
  input.evidence.history.push({ role: 'verifier', status: 'failed', result: { verified: true, evidence: ['x'] } });
  assert.equal(evaluateWorkflowProcedureReuse(input).eligible, false);
  input.evidence.history[input.evidence.history.length - 1] = { role: 'verifier', status: 'complete', result: { verified: true, evidence: [] } };
  assert.equal(evaluateWorkflowProcedureReuse(input).eligible, false);
});

test('再利用の合成評価は無条件再利用との誤候補と再確認を比較する', () => {
  const result = evaluateProcedureReuseCases();
  assert.ok(result.case_count >= 7);
  assert.equal(result.guarded_unsafe_candidates, 0);
  assert.ok(result.unconditional_unsafe_candidates > 0);
  assert.ok(result.eligible_candidates > 0);
  assert.equal(result.execution_authorizations, 0);
});
