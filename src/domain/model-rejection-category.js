import { isFinalAnswerRole } from './workflow-model.js';

const categories = new Set(['empty_response', 'reporter_security_evidence', 'reporter_verification_scope', 'reporter_answer_placeholder', 'reporter_verified_result', 'verifier_criterion_evidence_missing', 'researcher_findings',
  'workflow_contract', 'security_evidence_contract', 'structured_output_contract', 'reporter_validation', 'role_output_validation']);

export function isModelRejectionCategory(value) { return categories.has(value); }

export function modelRejectionCategory(role, stage, error) {
  if (error?.code === 'MODEL_RESPONSE_EMPTY') return 'empty_response';
  if (isFinalAnswerRole(role) && error?.code === 'REPORTER_SECURITY_EVIDENCE') return 'reporter_security_evidence';
  if (isFinalAnswerRole(role) && error?.code === 'REPORTER_VERIFICATION_SCOPE') return 'reporter_verification_scope';
  if (isFinalAnswerRole(role) && error?.code === 'REPORTER_ANSWER_PLACEHOLDER') return 'reporter_answer_placeholder';
  if (isFinalAnswerRole(role) && ['REPORTER_VERIFIED_RESULT_MISSING', 'REPORTER_TEST_DISCLOSURE'].includes(error?.code)) return 'reporter_verified_result';
  if (role === 'verifier' && error?.code === 'VERIFIER_CRITERION_EVIDENCE_MISSING') return 'verifier_criterion_evidence_missing';
  if (role === 'researcher' && /^RESEARCHER_/u.test(error?.code ?? '')) return 'researcher_findings';
  if (role === 'core' && stage === 'workflow_policy') return 'workflow_contract';
  if (role === 'security_reviewer' && stage === 'role_summary') return 'security_evidence_contract';
  if (['model_response', 'output_schema', 'normalized_output_schema'].includes(stage)) return 'structured_output_contract';
  return isFinalAnswerRole(role) ? 'reporter_validation' : 'role_output_validation';
}
