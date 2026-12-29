import { assertUserVisibleLanguage } from './user-visible-language.js';

// 会話と役柄だけの依頼では作業ロールを実行しない。話者は回答ロールが扱う。
export function normalizeCoreWorkflowSelection(output) {
  const modes = output?.interpretation?.modes;
  if (!Array.isArray(modes) || !modes.length || modes.includes('work')
      || !modes.every(mode => ['conversation', 'roleplay'].includes(mode))
      || !Array.isArray(output.workflow?.roles) || !output.workflow.roles.length) return output;
  return { ...output, workflow: { ...output.workflow, roles: [] } };
}

// 宣言された依存順だけを修正する。重複や循環は既存の契約検証へ渡す。
export function normalizeCoreRoleOrder(output, availableRoles) {
  const roles = output?.workflow?.roles;
  if (!Array.isArray(roles) || !Array.isArray(availableRoles) || roles.length < 2) return output;
  const ids = roles.map(entry => entry?.role);
  if (ids.some(id => typeof id !== 'string') || new Set(ids).size !== ids.length) return output;
  const catalog = new Map(availableRoles.filter(role => role && typeof role.id === 'string').map(role => [role.id, role]));
  if (ids.some(id => !catalog.has(id))) return output;
  const dependencies = new Map();
  for (const id of ids) {
    const after = catalog.get(id).after_if_selected ?? [];
    if (!Array.isArray(after) || after.some(value => typeof value !== 'string' || value === id)) return output;
    dependencies.set(id, after.filter(value => ids.includes(value)));
  }
  const remaining = [...roles], ordered = [], completed = new Set();
  while (remaining.length) {
    const index = remaining.findIndex(entry => dependencies.get(entry.role).every(id => completed.has(id)));
    if (index < 0) return output;
    const [entry] = remaining.splice(index, 1);
    ordered.push(entry);
    completed.add(entry.role);
  }
  return ordered.every((entry, index) => entry === roles[index]) ? output
    : { ...output, workflow: { ...output.workflow, roles: ordered } };
}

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
