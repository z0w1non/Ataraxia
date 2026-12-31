// 失敗も含めた遅延と、全シードで成立したケース数を集計する。
export function summarizeWorkflowMetrics(trials, seeds) {
  if (!Array.isArray(trials) || !Array.isArray(seeds) || !seeds.length || new Set(seeds).size !== seeds.length) {
    throw new TypeError('Trials and distinct seeds are required.');
  }
  const complete = row => !row.code && typeof row.answer === 'string' && Boolean(row.answer.trim());
  const latency = rows => {
    const values = rows.map(row => row.elapsed_ms);
    if (values.some(value => !Number.isFinite(value) || value < 0) || !values.length) return null;
    values.sort((a, b) => a - b);
    const percentile = fraction => values[Math.ceil(values.length * fraction) - 1];
    return { p50Ms: percentile(0.5), p95Ms: percentile(0.95), totalMs: values.reduce((a, b) => a + b, 0) };
  };
  const groups = Map.groupBy(trials, row => row.case_id);
  const stable = predicate => [...groups.values()].filter(group => group.length === seeds.length
    && new Set(group.map(row => row.seed)).size === seeds.length
    && seeds.every(seed => group.some(row => row.seed === seed)) && group.every(predicate)).length;
  return { answered: trials.filter(complete).length, stableAnsweredCases: stable(complete),
    stableDependencyAndAnswerCases: stable(row => complete(row) && row.dependency_exact === true && row.workspace_check !== false),
    latencyAll: latency(trials), latencyAnswered: latency(trials.filter(complete)) };
}

// 起動前後の空き容量は観測差分として扱い、ピーク使用量とはみなさない。
export function summarizeWorkflowResources(ledger) {
  const first = phase => ledger.find(row => row.phase === phase) ?? null;
  const start = first('model_start'), ready = first('model_ready'), secondary = first('secondary_ready');
  const gpuFree = resources => Array.isArray(resources?.gpu_mib_free_total)
    && Number.isFinite(resources.gpu_mib_free_total[0]?.[0]) ? resources.gpu_mib_free_total[0][0] : null;
  const difference = (before, after) => Number.isFinite(before) && Number.isFinite(after) ? before - after : null;
  const before = start?.resources, afterPrimary = ready?.resources, afterSecondary = secondary?.ready_resources;
  return { primaryGpuLayers: start?.gpu_layers ?? null, secondaryGpuLayers: secondary?.gpu_layers ?? null,
    primaryStartupMs: ready?.startup_ms ?? null, secondaryStartupMs: secondary?.startup_ms ?? null,
    gpuFreeDecreaseMiB: difference(gpuFree(before), gpuFree(afterSecondary ?? afterPrimary)),
    ramFreeDecreaseBytes: difference(before?.free_ram_bytes, (afterSecondary ?? afterPrimary)?.free_ram_bytes) };
}
