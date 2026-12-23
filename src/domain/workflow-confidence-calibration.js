// 正誤が独立に判定された記録を使い、閾値の選択と保留評価を分離する。
export function evaluateConfidenceCalibration({ askCost, development, holdout } = {}) {
  if (!Number.isFinite(askCost) || askCost < 0 || askCost > 1
      || !Array.isArray(development) || !development.length || !Array.isArray(holdout) || !holdout.length) {
    throw new TypeError('Calibration requires two nonempty datasets and a valid ask cost.');
  }
  const ids = new Set();
  for (const sample of [...development, ...holdout]) {
    if (!sample || typeof sample.id !== 'string' || !/^[a-z][a-z0-9_-]{0,63}$/u.test(sample.id)
        || ids.has(sample.id) || !Number.isFinite(sample.confidence) || sample.confidence < 0 || sample.confidence > 1
        || typeof sample.correct !== 'boolean'
        || (sample.safetyBlocked !== undefined && typeof sample.safetyBlocked !== 'boolean')) {
      throw new TypeError('Invalid or overlapping calibration sample.');
    }
    ids.add(sample.id);
  }
  const score = (samples, threshold) => {
    let answered = 0, incorrect = 0, asked = 0, safetyBlocked = 0, squared = 0;
    for (const sample of samples) {
      squared += (sample.confidence - Number(sample.correct)) ** 2;
      if (sample.safetyBlocked) { safetyBlocked++; asked++; }
      else if (sample.confidence < threshold) asked++;
      else { answered++; if (!sample.correct) incorrect++; }
    }
    return { answered, incorrect, asked, safety_blocked: safetyBlocked,
      brier: squared / samples.length, cost: (incorrect + asked * askCost) / samples.length };
  };
  const thresholds = [...new Set([0, ...development.map(({ confidence }) => confidence), 1 + Number.EPSILON])]
    .sort((a, b) => b - a);
  let threshold = thresholds[0], best = score(development, threshold);
  for (const candidate of thresholds.slice(1)) {
    const result = score(development, candidate);
    if (result.cost < best.cost) { threshold = candidate; best = result; }
  }
  return { threshold, development: best, holdout: score(holdout, threshold),
    holdout_always_answer: score(holdout, 0), holdout_always_ask: score(holdout, 1 + Number.EPSILON),
    small_sample: development.length < 30 || holdout.length < 30 };
}
