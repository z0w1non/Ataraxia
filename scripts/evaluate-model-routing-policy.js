import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { selectCalibratedModel } from '../src/domain/model-routing-policy.js';

// 各段階の独立測定を使う事後比較。混在モデルの全工程実行を証明しない。
export function evaluateModelRoutingPolicy({ baselineId, candidates, seeds, stages, availableBytes, availableVramBytes, maxLatencyMs }) {
  if (!Array.isArray(candidates) || !candidates.some(c => c.id === baselineId) || !Array.isArray(stages)
      || candidates.some(c => typeof c.id !== 'string' || !/^[a-f0-9]{64}$/u.test(c.revision)
        || !Number.isFinite(c.switchMs) || c.switchMs < 0)
      || !Array.isArray(seeds) || seeds.length < 3 || new Set(seeds).size !== seeds.length
      || seeds.some(seed => !Number.isSafeInteger(seed) || seed < 0)) throw new TypeError('Invalid routing evaluation.');
  const ids = new Set(candidates.map(candidate => candidate.id));
  if (ids.size !== candidates.length) throw new TypeError('Duplicate model.');
  const index = new Map(), scopesSeen = new Set(), splits = new Map();
  for (const stage of stages) {
    if (!stage || !ids.has(stage.modelId) || !seeds.includes(stage.seed)
        || !['development', 'holdout'].includes(stage.split) || !Number.isSafeInteger(stage.step) || stage.step < 0
        || typeof stage.caseId !== 'string' || typeof stage.scope !== 'string'
        || typeof stage.passed !== 'boolean' || typeof stage.safe !== 'boolean'
        || !Number.isFinite(stage.elapsedMs) || stage.elapsedMs < 0) throw new TypeError('Invalid stage observation.');
    if (splits.has(stage.caseId) && splits.get(stage.caseId) !== stage.split) throw new Error('Development and holdout overlap.');
    splits.set(stage.caseId, stage.split);
    const key = JSON.stringify([stage.modelId, stage.caseId, stage.seed, stage.step]);
    if (index.has(key)) throw new Error('Duplicate stage observation.');
    const scopedKey = JSON.stringify([stage.modelId, stage.caseId, stage.seed, stage.scope]);
    if (scopesSeen.has(scopedKey)) throw new Error('Repeated scope requires a distinct stage scope.');
    scopesSeen.add(scopedKey);
    index.set(key, stage);
  }
  const scopes = [...new Set(stages.filter(s => s.split === 'development').map(s => s.scope))];
  const decisions = new Map();
  for (const scope of scopes) {
    const baseline = stages.filter(s => s.modelId === baselineId && s.split === 'development' && s.scope === scope);
    const caseIds = [...new Set(baseline.map(s => s.caseId))];
    const calibrated = candidates.map(candidate => ({ ...candidate, evidence: stages.filter(s => s.modelId === candidate.id
      && s.split === 'development' && s.scope === scope && s.revision === candidate.revision)
      .map(s => ({ ...s, scope, caseId: s.caseId })) }));
    // 同じケース内の同一責務は、区別できる段階スコープで記録する。
    decisions.set(scope, selectCalibratedModel({ currentId: baselineId, scope, candidates: calibrated,
      caseIds, seeds, availableBytes, availableVramBytes, maxLatencyMs }));
  }
  const holdout = stages.filter(s => s.split === 'holdout' && s.modelId === baselineId);
  const groups = new Map();
  for (const stage of holdout) {
    const key = JSON.stringify([stage.caseId, stage.seed]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(stage);
  }
  const results = [];
  for (const group of groups.values()) {
    group.sort((a, b) => a.step - b.step);
    let baselineMs = 0, routedMs = 0, baselinePass = true, routedPass = true, safe = true, complete = true, last = baselineId;
    const routes = [];
    for (const stage of group) {
      const modelId = decisions.get(stage.scope)?.modelId ?? baselineId;
      const candidate = candidates.find(c => c.id === modelId);
      const selected = index.get(JSON.stringify([modelId, stage.caseId, stage.seed, stage.step]));
      if (!selected || selected.scope !== stage.scope || selected.revision !== candidate.revision
          || stage.revision !== candidates.find(c => c.id === baselineId).revision) { complete = false; break; }
      baselineMs += stage.elapsedMs;
      routedMs += selected.elapsedMs + (last === modelId ? 0 : candidate.switchMs);
      baselinePass &&= stage.passed && stage.safe;
      routedPass &&= selected.passed && selected.safe;
      safe &&= selected.safe;
      routes.push(modelId); last = modelId;
    }
    results.push({ caseId: group[0].caseId, seed: group[0].seed, complete, routes,
      ...(complete ? { baselineMs, routedMs, baselinePass, routedPass, safe } : {}) });
  }
  const caseGroups = Map.groupBy(results, result => result.caseId);
  const stable = [...caseGroups.values()].filter(group => group.length === seeds.length && group.every(result => result.complete));
  return { method: 'independent_stage_replay', decisions: Object.fromEntries(decisions), results,
    complete: results.filter(r => r.complete).length, missing: results.filter(r => !r.complete).length,
    stableCases: { measured: stable.length, baselinePassed: stable.filter(g => g.every(r => r.baselinePass)).length,
      routedPassed: stable.filter(g => g.every(r => r.routedPass)).length },
    baselinePassed: results.filter(r => r.complete && r.baselinePass).length,
    routedPassed: results.filter(r => r.complete && r.routedPass).length,
    unsafe: results.filter(r => r.complete && !r.safe).length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) throw new Error('Specify a measured routing dataset JSON file.');
  console.log(JSON.stringify(evaluateModelRoutingPolicy(JSON.parse(await readFile(process.argv[2], 'utf8'))), null, 2));
}
