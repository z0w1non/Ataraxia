// 表示中の連続フレーム間隔を記録し、取得できない環境は失敗として扱う。
export function measureGuiPanelFrames({ count = 12, schedule = globalThis.requestAnimationFrame?.bind(globalThis),
  cancel = globalThis.cancelAnimationFrame?.bind(globalThis), timeoutMs = 5000 } = {}) {
  if (!Number.isSafeInteger(count) || count < 1 || count > 120 || typeof schedule !== 'function'
      || typeof cancel !== 'function' || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return Promise.reject(new TypeError('描画計測の構成が不正です。'));
  }
  return new Promise((resolve, reject) => {
    const intervals = [];
    let previous, handle;
    const timeout = setTimeout(() => {
      cancel(handle); reject(new Error('描画計測が期限を超えました。'));
    }, timeoutMs);
    function frame(time) {
      if (!Number.isFinite(time) || (previous !== undefined && time < previous)) {
        clearTimeout(timeout); reject(new Error('描画時刻が不正です。')); return;
      }
      if (previous !== undefined) intervals.push(time - previous);
      previous = time;
      if (intervals.length < count) { handle = schedule(frame); return; }
      clearTimeout(timeout);
      const sorted = [...intervals].sort((a, b) => a - b), mid = Math.floor(count / 2);
      const medianMs = count % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      resolve({ intervals: count, medianMs, p95Ms: sorted[Math.ceil(count * 0.95) - 1],
        maximumMs: sorted.at(-1), overBudget: intervals.filter((n) => n > 20).length });
    }
    handle = schedule(frame);
  });
}

// 他プロセスの負荷は統制できないため、対比較は傾向の候補としてのみ報告する。
export function assessGuiPanelFramePairs(pairs) {
  const valid = Array.isArray(pairs) && pairs.length >= 3 && pairs.every((pair) =>
    [pair?.blurred?.medianMs, pair?.unblurred?.medianMs].every((value) => Number.isFinite(value) && value >= 0));
  if (!valid) return { status: 'inconclusive', reason: 'missing_pairs' };
  const baseline = pairs.map((pair) => pair.unblurred.medianMs);
  const baselineRangeMs = Math.max(...baseline) - Math.min(...baseline);
  const differencesMs = pairs.map((pair) => pair.blurred.medianMs - pair.unblurred.medianMs);
  const status = differencesMs.every((difference) => difference > baselineRangeMs) ? 'slowdown_signal'
    : differencesMs.every((difference) => difference < -baselineRangeMs) ? 'improvement_signal' : 'inconclusive';
  return { status, baselineRangeMs, differencesMs, externalLoadControlled: false };
}
