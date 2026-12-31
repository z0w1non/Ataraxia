// 校正済みの同一ケース・シードの結果だけを比較する。接続や起動は行わない。
const validId = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/u.test(value);
const validNumber = value => Number.isFinite(value) && value >= 0;

export function modelRoutingScope(roleId, modes = []) {
  if (typeof roleId !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/u.test(roleId)
      || !Array.isArray(modes) || modes.some(mode => !['work', 'conversation', 'roleplay'].includes(mode))) return null;
  return roleId + '.' + (modes.length ? [...new Set(modes)].sort().join('_') : 'unclassified');
}

function evidenceFor(candidate, scope, cases, seeds) {
  if (typeof candidate.revision !== 'string' || !/^[a-f0-9]{64}$/u.test(candidate.revision)
      || !Array.isArray(candidate.evidence)) return null;
  const rows = candidate.evidence.filter(row => row?.scope === scope && row.split === 'development'
    && row.revision === candidate.revision);
  const indexed = new Map();
  for (const row of rows) {
    if (!validId(row.caseId) || !Number.isSafeInteger(row.seed) || row.seed < 0
        || typeof row.passed !== 'boolean' || typeof row.safe !== 'boolean'
        || !validNumber(row.elapsedMs)) return null;
    const key = JSON.stringify([row.caseId, row.seed]);
    if (indexed.has(key)) return null;
    indexed.set(key, row);
  }
  const samples = cases.map(caseId => seeds.map(seed => indexed.get(JSON.stringify([caseId, seed]))));
  if (samples.some(group => group.some(row => !row))) return null;
  const flat = samples.flat();
  const times = flat.map(row => row.elapsedMs).sort((a, b) => a - b);
  return { safe: flat.every(row => row.safe), stable: samples.filter(group => group.every(row => row.passed)).length,
    passed: flat.filter(row => row.passed).length, p95Ms: times[Math.ceil(times.length * 0.95) - 1] };
}

// 観測不足、資源不明、基準との比較不能時は現在の選択を維持する。
export function selectCalibratedModel({ currentId, scope, candidates, caseIds, seeds, availableBytes, availableVramBytes, maxLatencyMs } = {}) {
  const fallback = reason => ({ modelId: currentId, reason });
  if (!validId(currentId) || !validId(scope) || !Array.isArray(candidates)
      || !Array.isArray(caseIds) || caseIds.length < 2 || !caseIds.every(validId)
      || new Set(caseIds).size !== caseIds.length || !Array.isArray(seeds) || seeds.length < 3
      || seeds.some(seed => !Number.isSafeInteger(seed) || seed < 0) || new Set(seeds).size !== seeds.length
      || !validNumber(availableBytes) || !validNumber(availableVramBytes) || !validNumber(maxLatencyMs) || maxLatencyMs === 0
      || candidates.some(candidate => !validId(candidate?.id))
      || new Set(candidates.map(candidate => candidate.id)).size !== candidates.length) return fallback('invalid');
  const baseline = candidates.find(candidate => candidate.id === currentId);
  const reference = baseline && evidenceFor(baseline, scope, caseIds, seeds);
  if (!reference?.safe) return fallback('baseline_unverified');
  let best = { id: currentId, ...reference, totalMs: reference.p95Ms };
  for (const candidate of candidates) {
    if (candidate.id === currentId || candidate.ready !== true || !validNumber(candidate.additionalBytes)
        || candidate.additionalBytes > availableBytes || !validNumber(candidate.additionalVramBytes)
        || candidate.additionalVramBytes > availableVramBytes || !validNumber(candidate.switchMs)) continue;
    const evidence = evidenceFor(candidate, scope, caseIds, seeds);
    if (!evidence?.safe) continue;
    const totalMs = evidence.p95Ms + candidate.switchMs;
    if (totalMs > maxLatencyMs || evidence.stable < reference.stable || evidence.passed < reference.passed) continue;
    const improves = evidence.stable > reference.stable || evidence.passed > reference.passed
      || (evidence.stable === reference.stable && evidence.passed === reference.passed && totalMs < reference.p95Ms);
    if (!improves) continue;
    const better = evidence.stable > best.stable || (evidence.stable === best.stable
      && (evidence.passed > best.passed || (evidence.passed === best.passed
        && (totalMs < best.totalMs || (totalMs === best.totalMs && candidate.id < best.id)))));
    if (better) best = { id: candidate.id, ...evidence, totalMs };
  }
  return best.id === currentId ? fallback('no_verified_gain')
    : { modelId: best.id, reason: 'verified_gain', evidence: { stable: best.stable, passed: best.passed, p95WithSwitchMs: best.totalMs } };
}
