const reasons = {
  empty_response: '応答が空です',
  reporter_security_evidence: '安全性の根拠を確認できません',
  reporter_verification_scope: '検証範囲を確認できません',
  reporter_answer_placeholder: '回答に未記入の箇所があります',
  reporter_verified_result: '検証結果を確認できません',
  verifier_criterion_evidence_missing: '検証基準の根拠がありません',
  researcher_findings: '調査結果を確認できません',
  workflow_contract: 'ワークフローの定義に適合しません',
  security_evidence_contract: '安全性の根拠が定義に適合しません',
  structured_output_contract: '出力形式が定義に適合しません',
  reporter_validation: '回答の検証に失敗しました',
  role_output_validation: 'ロールの出力検証に失敗しました',
};

export function formatWorkflowReason(reason, translate) {
  return translate(Object.hasOwn(reasons, reason) ? reasons[reason] : '詳細を確認できません');
}

export function formatWorkflowDuration(elapsedMs) {
  if (!Number.isSafeInteger(elapsedMs) || elapsedMs < 0) return '';
  if (elapsedMs < 60_000) return elapsedMs + ' ms';
  let seconds = Math.floor(elapsedMs / 1000);
  const parts = [];
  for (const [unit, size] of [['d', 86400], ['h', 3600], ['m', 60], ['s', 1]]) {
    const value = Math.floor(seconds / size);
    seconds %= size;
    if (value || unit === 's') parts.push(value + unit);
  }
  return parts.join(' ');
}

export function formatWorkflowMetrics({ elapsedMs, retryCount, retryLimit }) {
  const time = formatWorkflowDuration(elapsedMs);
  const retries = Number.isSafeInteger(retryCount) && retryCount >= 0 ? String(retryCount) : '';
  const attempts = retryLimit === -1 ? '∞' : Number.isSafeInteger(retryLimit) && retryLimit >= 0 ? String(retryLimit + 1) : '';
  const counts = retries && attempts ? retries + ' / ' + attempts : retries;
  return [time, counts].filter(Boolean).join('  ');
}

export function workflowDisplayStart(progress, previous, now) {
  if (previous?.status === 'running' && previous.phase === progress.phase
      && Number.isFinite(previous.displayStartedAt)) return previous.displayStartedAt;
  const elapsed = Number.isSafeInteger(progress.elapsed_ms) && progress.elapsed_ms >= 0 ? progress.elapsed_ms : 0;
  return now - elapsed;
}
// 実行ロールが変わったときだけ開閉状態を切り替え、手動操作は保持する。
export function workflowRoleExpansion(progress, expanded, previousIndex) {
  const index = progress.at(-1)?.status === 'running' ? progress.length - 1 : previousIndex;
  return {
    index,
    expanded: index !== previousIndex && index !== undefined
      ? progress.map((_, position) => position === index)
      : expanded,
  };
}
