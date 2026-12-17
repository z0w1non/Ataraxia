import { getRequiredArtifactContract } from './workspace-artifact-contract.js';

// ローカルで検査した構造と、独立には検査していない意味上の判断を区別する。
export function normalizeArtifactVerifierSummary(result, task, language = 'Japanese') {
  if (!result || typeof result.verified !== 'boolean') return result;
  const contract = getRequiredArtifactContract(task);
  if (!contract.paths.length) return result;
  const english = language === 'English';
  const paths = contract.paths.join(', ');
  let summary;
  if (!result.verified) {
    summary = english ? `The requested artifact checks could not be confirmed for ${paths}. Review the findings and verify again.`
      : `${paths} の要求された検査は確認できませんでした。指摘事項を確認し、再検証してください。`;
  } else {
    const checks = english ? ['requested file operations'] : ['要求されたファイル操作'];
    if (contract.headings.length) checks.push(english
      ? `${contract.requireOrder ? 'heading order' : 'headings'} (${contract.headings.join(', ')})`
      : `${contract.requireOrder ? '見出しの順序' : '見出し'}（${contract.headings.join('、')}）`);
    if (contract.maxLines) checks.push(english ? `maximum line count (${contract.maxLines})` : `最大行数（${contract.maxLines}）`);
    if (contract.bulletLabels.length || contract.bulletCount || contract.bulletsPerHeading)
      checks.push(english ? 'requested bullet structure' : '指定された箇条書き構造');
    summary = english
      ? `Verifier returned verified=true. Local checks for ${paths}: ${checks.join('; ')}. Semantic correctness and the factual validity of prior-role conclusions were not independently assessed.`
      : `Verifier は verified=true を返しました。${paths} のローカル検査範囲は ${checks.join('、')} です。意味上の正しさと先行ロールの結論の事実性は独立には検証していません。`;
  }
  return { ...result, result: summary, role_text: summary };
}
