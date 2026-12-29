const outcomes = ['pass', 'improve', 'indeterminate', 'failed'];

// 空欄では依頼から上限を計算し、指定時は正の安全な整数だけを受け付ける。
export function resolveMediaQualityResourceLimit(value, automatic) {
  const limit = value ?? automatic;
  if (!Number.isSafeInteger(limit) || limit < 1) throw new TypeError('Invalid quality resource limit.');
  return limit;
}

export function validateMediaQualityPolicy(policy) {
  if (!policy || Object.keys(policy).some(key => !['maxAttempts', 'maxElapsedMs', 'maxResourceUnits'].includes(key))
      || !Number.isSafeInteger(policy.maxAttempts) || policy.maxAttempts < 1 || policy.maxAttempts > 10
      || !Number.isSafeInteger(policy.maxElapsedMs) || policy.maxElapsedMs < 1 || policy.maxElapsedMs > 3600000
      || !Number.isFinite(policy.maxResourceUnits) || policy.maxResourceUnits <= 0) throw new TypeError('Invalid quality budget.');
  return { ...policy };
}

// 技術検査と意味評価を独立して記録し、判定不能を合格に変換しない。
export function combineMediaQuality(technical, semantic) {
  const validate = result => {
    if (!result || !outcomes.includes(result.outcome) || typeof result.evidence !== 'string'
        || !result.evidence.trim() || result.evidence.length > 2000
        || (result.score != null && (!Number.isFinite(result.score) || result.score < 0 || result.score > 1))) {
      throw new TypeError('Invalid quality evidence.');
    }
    return { outcome: result.outcome, evidence: result.evidence, score: result.score ?? null };
  };
  const checks = { technical: validate(technical), semantic: validate(semantic) };
  const outcome = ['failed', 'indeterminate', 'improve', 'pass'].find(value =>
    Object.values(checks).some(check => check.outcome === value));
  return { outcome, checks };
}

export function selectBestMediaCandidate(candidates) {
  return candidates.filter(item => {
    const evaluation = item?.evaluation;
    if (!['pass', 'improve'].includes(evaluation?.outcome)) return false;
    try {
      return combineMediaQuality(evaluation.checks?.technical, evaluation.checks?.semantic).outcome === evaluation.outcome;
    } catch { return false; }
  })
    .reduce((best, item) => {
      const score = item.evaluation.checks.semantic.score ?? -1;
      const prior = best?.evaluation.checks.semantic.score ?? -1;
      return !best || (item.evaluation.outcome === 'pass' && best.evaluation.outcome !== 'pass')
        || (item.evaluation.outcome === best.evaluation.outcome && score > prior) ? item : best;
    }, null);
}
