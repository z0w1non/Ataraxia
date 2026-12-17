import { getRequiredArtifactContract } from './workspace-artifact-contract.js';
import { createReporterEvidenceFallback } from './reporter-evidence.js';

export function normalizeIncompleteReporter(output, task, state, language = 'Japanese') {
  const history = Array.isArray(state?.history) ? state.history : [];
  const current = history.slice(Math.max(0, history.findLastIndex((entry) => entry?.role === 'core')));
  const verifier = current.findLast((entry) => entry?.role === 'verifier' && entry.status === 'complete');
  if (verifier?.result?.verified !== false || !output || typeof output !== 'object') return output;
  const english = /^(?:en|english|英語)$/iu.test(language);
  const paths = getRequiredArtifactContract(task).paths;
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
