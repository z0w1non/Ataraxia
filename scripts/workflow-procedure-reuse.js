const identifier = (value) => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/u.test(value);
const digest = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
const fields = ['procedure_id', 'version', 'definition_sha256', 'environment_sha256', 'input_sha256', 'permissions'];

function validField(key, value) {
  if (key.endsWith('_sha256')) return digest(value);
  if (key === 'permissions') return Array.isArray(value) && value.length <= 128
    && value.every(identifier) && new Set(value).size === value.length;
  return identifier(value);
}

function sameField(key, left, right) {
  return key === 'permissions' ? JSON.stringify([...left].sort()) === JSON.stringify([...right].sort()) : left === right;
}

// タスク側の定義と実行側が取得した履歴を照合する。候補判定は操作の許可を発行しない。
export function evaluateWorkflowProcedureReuse(input) {
  const { procedure, current, evidence } = input ?? {};
  const reasons = [];
  for (const key of fields) {
    if (![procedure, current, evidence].every((item) => validField(key, item?.[key]))) {
      reasons.push(`${key}_missing_or_invalid`);
    } else if (!sameField(key, procedure[key], current[key]) || !sameField(key, procedure[key], evidence[key])) {
      reasons.push(`${key}_mismatch`);
    }
  }
  const history = Array.isArray(evidence?.history) ? evidence.history : [];
  const verifierIndex = history.findLastIndex((entry) => entry?.role === 'verifier');
  const verifier = history[verifierIndex];
  const provenance = getWorkflowEvidenceProvenance(history);
  if (!verifier || verifier.status !== 'complete' || verifier.result?.verified !== true
      || !identifier(evidence?.verification_stage) || verifier.phase !== evidence.verification_stage
      || !provenance.some((source) => source.kind === 'model_inference' && source.source === verifier.phase)
      || !Array.isArray(verifier.result.evidence) || !verifier.result.evidence.some((item) => typeof item === 'string' && item.trim())
      || history.slice(verifierIndex + 1).some((entry) => entry?.status !== 'complete' || entry?.role === 'executor')) {
    reasons.push('verification_missing');
  }
  return { eligible: reasons.length === 0, requires_revalidation: reasons.length !== 0,
    reason_codes: reasons, execution_authorized: false };
}
import { getWorkflowEvidenceProvenance } from '../src/domain/workflow-evidence-provenance.js';

