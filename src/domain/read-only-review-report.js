import { getExpectedCoreWorkflowRoles } from './core-workflow-intent.js';
import { isWorkflowWorkRoleId } from './workflow-model.js';

export function normalizeReadOnlyReviewReport(output, task, state, workspaceFiles, language = 'Japanese') {
  const goal = [task?.goal, ...(Array.isArray(task?.constraints) ? task.constraints : [])].filter(Boolean).join('\n');
  if (!goal || typeof output?.response_text !== 'string' || !Array.isArray(workspaceFiles)) return output;
  if (/\b(?:and|then)\s+(?:fix|edit|modify|change|update|implement|delete|write|create)\b|(?:修正|編集|変更|更新|実装|削除|作成)(?:してください|してほしい|するように|して)(?!いません)/iu.test(goal)) return output;
  const roles = ['reviewer', 'executor', 'security_reviewer', 'planner', 'impact_reviewer', 'improver', 'verifier', 'researcher'];
  const expected = getExpectedCoreWorkflowRoles(goal, roles);
  if (expected.length !== 1 || expected[0] !== 'reviewer') return output;
  const history = Array.isArray(state?.history) ? state.history : [];
  const current = history.slice(Math.max(0, history.findLastIndex((entry) => entry?.role === 'core')));
  if (current.some((entry) => entry?.role === 'executor' || entry?.files_changed?.length
      || entry?.file_operations?.length || entry?.commands_run?.length)) return output;
  const review = current.findLast((entry) => entry?.role === 'reviewer' && (!entry.status || entry.status === 'complete'))?.result;
  const findings = Array.isArray(review?.findings) ? review.findings.filter((value) => typeof value === 'string' && value.trim()) : [];
  if (review?.approved !== true || !findings.length) return output;
  const paths = workspaceFiles.filter((file) => file?.content_available === true && typeof file.path === 'string' && file.path.trim())
    .map((file) => file.path);
  const findingText = findings.join('\n');
  let cited = paths.filter((path) => findingText.toLowerCase().includes(path.toLowerCase()));
  if (!cited.length && paths.length === 1) cited = paths;
  if (!cited.length) return output;
  const english = /^(?:en|english|英語)$/iu.test(language);
  // 内部所見の言語が異なる場合は、Reporter が作成した利用者向けの回答を保持する。
  if (!english && !/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(findingText)
      && /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(output.response_text)) return output;
  let answer = findings.slice(0, 3).map((finding) => finding.trim()).join(english ? ' ' : '\n');
  if (!cited.some((path) => answer.toLowerCase().includes(path.toLowerCase()))) {
    const label = cited.join(', ');
    answer = english ? `Read-only review of ${label}: ${answer}` : `「${label}」の読み取り専用レビュー: ${answer}`;
  }
  if (english && !/without (?:editing|changes)|no (?:file )?changes|file was not edited|no edits were applied/iu.test(answer)) {
    answer += ' This was a read-only review; no file changes were applied.';
  } else if (!english && !/変更していません|変更はありません|編集していません|修正していません/u.test(answer)) {
    answer += ' 読み取り専用の確認のみで、ファイルは変更していません。';
  }
  return { ...output, response_text: answer };
}

export function normalizeReviewImprovementReport(output, task, state, workspaceFiles, language = 'Japanese') {
  if (typeof output?.response_text !== 'string' || !Array.isArray(workspaceFiles)) return output;
  const history = Array.isArray(state?.history) ? state.history : [];
  const current = history.slice(Math.max(0, history.findLastIndex((entry) => entry?.role === 'core')));
  const workRoles = current.filter((entry) => isWorkflowWorkRoleId(entry?.role))
    .map((entry) => entry.role);
  if (workRoles.length !== 2 || workRoles[0] !== 'reviewer' || workRoles[1] !== 'improver') return output;
  if (current.some((entry) => entry?.role === 'executor' || entry?.files_changed?.length
      || entry?.file_operations?.length || entry?.commands_run?.length)) return output;
  const completed = (role) => current.findLast((entry) => entry?.role === role && (!entry.status || entry.status === 'complete'))?.result;
  const findings = completed('reviewer')?.findings;
  const improver = completed('improver');
  const strings = (values) => Array.isArray(values) ? values.filter((value) => typeof value === 'string' && value.trim()).map((value) => value.trim()) : [];
  if (!strings(findings).length || !strings(improver?.changes).length || typeof improver?.next_plan !== 'string' || !improver.next_plan.trim()) return output;
  const paths = workspaceFiles.filter((file) => file?.content_available === true && typeof file.path === 'string' && file.path.trim()).map((file) => file.path);
  const english = /^(?:en|english|英語)$/iu.test(language);
  const section = (title, entries) => `${title}\n${entries.map((entry) => `- ${entry}`).join('\n')}`;
  const sections = [
    ...(paths.length ? [`${english ? 'Files' : '対象ファイル'}: ${paths.join(', ')}`] : []),
    section(english ? 'Review findings' : 'レビュー所見', strings(findings)),
    section(english ? 'Proposed changes' : '修正案', strings(improver.changes)),
    `${english ? 'Next steps' : '次の手順'}: ${improver.next_plan.trim()}`,
    english ? 'The proposal has not been applied; no files were changed.' : '提案は未適用です。ファイルは変更していません。',
  ];
  return { ...output, response_text: sections.join('\n\n') };
}
