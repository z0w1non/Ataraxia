import test from 'node:test';
import assert from 'node:assert/strict';
import { isModelRejectionCategory, modelRejectionCategory } from '../../src/domain/model-rejection-category.js';

test('モデル拒否は本文を含まない固定分類に変換する', () => {
  const cases = [
    ['answer', 'workflow_policy', { code: 'REPORTER_SECURITY_EVIDENCE' }, 'reporter_security_evidence'],
    ['charactor', 'workflow_policy', {}, 'reporter_validation'],
    ['reporter', 'model_response', { code: 'MODEL_RESPONSE_EMPTY' }, 'empty_response'],
    ['reporter', 'workflow_policy', { code: 'REPORTER_SECURITY_EVIDENCE' }, 'reporter_security_evidence'],
    ['reporter', 'workflow_policy', { code: 'REPORTER_VERIFICATION_SCOPE' }, 'reporter_verification_scope'],
    ['verifier', 'workflow_policy', { code: 'VERIFIER_CRITERION_EVIDENCE_MISSING' }, 'verifier_criterion_evidence_missing'],
    ['core', 'workflow_policy', {}, 'workflow_contract'],
    ['security_reviewer', 'role_summary', {}, 'security_evidence_contract'],
    ['researcher', 'output_schema', {}, 'structured_output_contract'],
    ['researcher', 'role_contract', {}, 'role_output_validation'],
  ];
  for (const [role, stage, error, expected] of cases) {
    assert.equal(modelRejectionCategory(role, stage, { ...error, message: 'private text' }), expected);
    assert.equal(isModelRejectionCategory(expected), true);
  }
  assert.equal(isModelRejectionCategory('private text'), false);
});
