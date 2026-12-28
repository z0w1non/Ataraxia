// 同じ課題・モデル・機器での観測だけを比較する。設定の変更や実行は行わない。
export function compareMediaExecutionVariants(variants, limits) {
  if (!Array.isArray(variants) || !variants.length || variants.length > 16
      || !Number.isSafeInteger(limits?.ramBytes) || limits.ramBytes < 1
      || !Number.isSafeInteger(limits?.vramBytes) || limits.vramBytes < 0) throw new TypeError('Invalid comparison limits.');
  const ids = new Set();
  const baselines = variants.filter(variant => variant?.kind === 'baseline');
  if (baselines.length !== 1 || !Array.isArray(baselines[0].trials)) throw new TypeError('One baseline is required.');
  const workload = baselines[0].trials[0]?.workload;
  const median = values => {
    const sorted = [...values].sort((a, b) => a - b), middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  };
  const results = variants.map(variant => {
    if (!variant || typeof variant.id !== 'string' || !variant.id || variant.id.length > 100 || ids.has(variant.id)
        || !['baseline', 'quantized', 'cpu_offload'].includes(variant.kind)
        || !Array.isArray(variant.trials) || variant.trials.length > 20) throw new TypeError('Invalid execution variant.');
    ids.add(variant.id);
    for (const trial of variant.trials) {
      if (!trial || typeof trial.workload !== 'string' || !trial.workload
          || !['pass', 'fail', 'unknown'].includes(trial.quality)
          || !['complete', 'failed', 'interrupted'].includes(trial.status)
          || ![trial.elapsedMs, trial.ramBytes, trial.vramBytes].every(value => Number.isSafeInteger(value) && value >= 0)) {
        throw new TypeError('Invalid execution observation.');
      }
    }
    const reason = variant.trials.length < 3 ? 'missing_trials'
      : variant.trials.some(trial => trial.workload !== workload) ? 'workload_mismatch'
      : variant.trials.some(trial => trial.status !== 'complete' || trial.quality !== 'pass') ? 'quality_or_completion'
      : variant.trials.some(trial => trial.ramBytes > limits.ramBytes || trial.vramBytes > limits.vramBytes) ? 'resource_limit' : null;
    return { id: variant.id, kind: variant.kind, eligible: !reason, reason,
      elapsedMs: variant.trials.length ? median(variant.trials.map(trial => trial.elapsedMs)) : null };
  });
  if (results.filter(result => result.kind === 'baseline').length !== 1) throw new TypeError('One baseline is required.');
  const baseline = results.find(result => result.kind === 'baseline');
  const best = baseline.eligible ? results.filter(result => result.eligible).reduce((a, b) =>
    b.elapsedMs < a.elapsedMs ? b : a, baseline) : null;
  return { results, recommendedId: best?.id ?? null };
}
