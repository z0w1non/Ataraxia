import { assertUserVisibleLanguage } from './user-visible-language.js';

// Coreが選んだ工程や質問の意味を変えず、空または表示言語が異なる要約だけを補う。
export function normalizeCoreWorkflowSummary(output, language) {
  if (!output || typeof output.result !== 'string' || typeof output.role_text !== 'string') return output;
  const result = output.result.trim(), roleText = output.role_text.trim();
  const mismatched = value => {
    try { assertUserVisibleLanguage({ role_text: value }, language, 'core'); return false; }
    catch (error) { if (error.code === 'ROLE_OUTPUT_LANGUAGE_MISMATCH') return true; throw error; }
  };
  if (result && roleText && !mismatched(roleText) && !mismatched(result)) return output;
  const roles = output.workflow?.roles;
  const questions = output.clarification_questions;
  const names = Array.isArray(roles) && roles.length && roles.every(role => typeof role?.display_name === 'string' && role.display_name.trim())
    ? roles.map(role => role.display_name.trim()).join(' → ') : '';
  const question = Array.isArray(questions) && questions.length && typeof questions[0]?.question === 'string'
    ? questions[0].question.trim() : '';
  const japanese = /^(?:ja|japanese|日本語)$/iu.test(language ?? '');
  const english = /^(?:en|english|英語)$/iu.test(language ?? '');
  const ids = Array.isArray(roles) && roles.every(role => typeof role?.role === 'string' && role.role.trim())
    ? roles.map(role => role.role).join(' → ') : '';
  const structural = Array.isArray(roles) && (japanese || english)
    ? questions?.length ? (japanese ? '必要な情報を確認します。' : 'Clarify the missing information.')
      : ids ? (japanese ? '作業工程を設計しました。' : 'The work sequence is designed.') + ' ' + ids
        : (japanese ? '最終回答へ進みます。' : 'Proceed to the final answer.')
    : '';
  const summary = [result, roleText].find(value => value && !mismatched(value)) || structural || names || question;
  return summary ? { ...output, result: result && !mismatched(result) ? result : summary,
    role_text: roleText && !mismatched(roleText) ? roleText : summary } : output;
}
