// 回答品質の再検査には、実行基盤が定める独立したシード範囲を許可する。
export function isAllowedEvaluationSeed(request, baseSeed, retryLimit) {
  const seed = request?.seed;
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 2_147_483_647
      || !Number.isSafeInteger(baseSeed) || baseSeed < 0 || baseSeed > 2_147_483_647) return false;
  const delta = (seed - baseSeed + 2_147_483_648) % 2_147_483_648;
  const qualityRole = ['answer_quality_review_response', 'answer_quality_repair_response']
    .includes(request.response_format?.json_schema?.name);
  const offsets = qualityRole ? [0, 1009, 2018] : [0];
  return offsets.some(offset => delta >= offset && (retryLimit === -1 || delta - offset <= retryLimit));
}
