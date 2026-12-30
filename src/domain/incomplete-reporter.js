import { getRequiredArtifactContract } from './workspace-artifact-contract.js';
import { createReporterEvidenceFallback } from './reporter-evidence.js';
import { getCurrentWorkspaceChanges, normalizeWorkspaceEvidencePath } from './workspace-change-evidence.js';

export function normalizeIncompleteReporter(output, task, state, language = 'Japanese') {
  if (!output || typeof output !== 'object') return output;
  const history = Array.isArray(state?.history) ? state.history : [];
  const current = history.slice(Math.max(0, history.findLastIndex((entry) => entry?.role === 'core')));
  const verifier = current.findLast((entry) => entry?.role === 'verifier' && entry.status === 'complete');
  const contract = getRequiredArtifactContract(task);
  const operations = getCurrentWorkspaceChanges(current).operations;
  const missing = contract.pathActions.filter(action => !operations.some(operation =>
    normalizeWorkspaceEvidencePath(operation.path) === normalizeWorkspaceEvidencePath(action.path) && operation.action === action.action));
  if (missing.length && verifier?.result?.verified !== false) {
    const english = /^(?:en|english|英語)$/iu.test(language);
    const paths = missing.map(({ path }) => english ? `"${path}"` : `「${path}」`).join(', ');
    let response = english ? `The requested file operations for ${paths} could not be confirmed from the recorded changes. Review the workspace before treating the work as complete.`
      : `${paths} の要求されたファイル操作を変更記録から確認できません。作業を完了済みとして扱う前に、作業領域を確認してください。`;
    if (current.some(entry => entry?.role === 'security_reviewer' && entry.status !== 'failed')) {
      const evidence = createReporterEvidenceFallback({ history: current.filter(entry => entry?.role !== 'verifier') }, language);
      if (evidence) response += `\n\n${evidence.response_text}`;
    }
    const summary = english ? 'The requested file operations could not be confirmed.' : '要求されたファイル操作は未確認です。';
    return { ...output, response_text: response, result: summary, role_text: summary };
  }
  if (verifier?.result?.verified !== false) return output;
  const english = /^(?:en|english|英語)$/iu.test(language);
  const paths = contract.paths;
  const subject = paths.length ? paths.map((path) => english ? `"${path}"` : `「${path}」`).join(', ')
    : english ? 'the requested verification criteria' : '要求された検証条件';
  let response = english
    ? `The requested work is incomplete. Required verification evidence for ${subject} could not be confirmed. Review its content and explicit requirements, then rerun verification. Do not treat the artifact as complete.`
    : `依頼された作業は未完了です。${subject}に必要な検証証拠を確認できませんでした。内容と明示条件を確認してから再検証してください。成果物を完了済みとして扱わないでください。`;
  if (current.some((entry) => entry?.role === 'security_reviewer' && entry.status !== 'failed')) {
    const evidence = createReporterEvidenceFallback(state, language);
    if (evidence) response += `\n\n${evidence.response_text}`;
  }
  return { ...output, response_text: response,
    role_text: english ? 'Reported the work as incomplete because verification failed.' : '検証できなかったため未完了として報告しました。',
    result: english ? 'The requested work could not be verified as complete.' : '要求された作業は検証未完了です。' };
}
