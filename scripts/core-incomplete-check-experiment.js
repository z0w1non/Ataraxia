import { normalizeIncompleteReporter } from '../src/domain/incomplete-reporter.js';
import { getRequiredArtifactContract } from '../src/domain/workspace-artifact-contract.js';
import { checkVerificationEvidence, getVerificationCriteria } from '../src/domain/verification-criteria.js';

// 入力自体の検証で不合格が判明した場合、判定結果を報告する余地を残す。
// 成果物や実行を伴う作業、証拠が欠ける検証では従来の未完了報告を維持する。
export function normalizeCheckReporter(output, task, state, language) {
  const history = Array.isArray(state?.history) ? state.history : [];
  const current = history.slice(Math.max(0, history.findLastIndex(entry => entry?.role === 'core')));
  const verifier = current.findLast(entry => entry?.role === 'verifier' && entry.status === 'complete');
  const stages = Array.isArray(task?.workflow?.stages) ? task.workflow.stages : [];
  const hasExecution = current.some(entry => entry?.role === 'executor')
    || stages.some(stage => stage?.role === 'executor');
  if (verifier?.result?.verified === false && output && typeof output === 'object'
      && !hasExecution && !getRequiredArtifactContract(task).paths.length) {
    const criteria = getVerificationCriteria(current, task);
    const evidence = verifier.result.evidence;
    if (criteria.length && Array.isArray(evidence) && !checkVerificationEvidence(criteria, evidence).length) return output;
  }
  return normalizeIncompleteReporter(output, task, state, language);
}
