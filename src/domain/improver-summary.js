export function normalizeImproverPendingSummary(output, language = 'Japanese') {
  if (!Array.isArray(output?.changes) || !output.changes.length) return output;
  const english = /^(?:en|english|英語)$/iu.test(language);
  return { ...output,
    role_text: english ? 'Prepared the repair proposal. Changes were not applied.' : '修正案をまとめました。ファイル変更は未適用です。',
    result: english ? 'The proposed changes have not been applied to the workspace yet.' : '提案した変更は作業領域に適用されていません。' };
}
