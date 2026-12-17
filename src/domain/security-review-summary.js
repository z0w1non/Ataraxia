const highSeverityLabels = /\b(?:critical|high)(?:[- ]risk)?\b|重大|深刻|高リスク|高いリスク/iu;
const highSeverityContradictions = /\b(?:no|not|without)\s+(?:(?:critical|high|major|significant|material)\s+)?(?:security\s+)?risks?\b|(?:重大|深刻|高)(?:な)?(?:セキュリティ)?(?:リスク|危険)(?:は|が)?[^。！？\r\n]{0,32}(?:ない|無し|ありません|ありませんでした|特定されません|認められません|見つかりません)/iu;

function severityPrefix(riskLevel, language) {
  const english = /^(?:en(?:glish)?)\b/iu.test(language.trim());
  if (english) return riskLevel === 'critical' ? 'Critical risk: ' : 'High risk: ';
  return riskLevel === 'critical' ? '重大リスク: ' : '高リスク: ';
}

export function normalizeSecurityReviewSummary(output, language = 'Japanese') {
  if (!output || typeof output !== 'object' || Array.isArray(output)) {
    throw new TypeError('Security review output must be an object.');
  }
  if (!['critical', 'high'].includes(output.risk_level)) return structuredClone(output);
  if (typeof output.role_text !== 'string' || !output.role_text.trim()
      || typeof output.result !== 'string' || !output.result.trim()) {
    throw new TypeError('High-risk security review summaries are missing.');
  }
  const summary = `${output.role_text}\n${output.result}`;
  if (highSeverityContradictions.test(summary)) {
    throw Object.assign(new TypeError('Security review summary contradicts its high or critical risk level.'), {
      code: 'SECURITY_REVIEW_SUMMARY_CONTRADICTION',
    });
  }
  const normalized = structuredClone(output);
  if (!highSeverityLabels.test(summary)) normalized.role_text = `${severityPrefix(output.risk_level, language)}${output.role_text}`;
  return normalized;
}
