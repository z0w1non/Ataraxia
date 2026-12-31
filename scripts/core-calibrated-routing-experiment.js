import { modelRoutingScope, selectCalibratedModel } from '../src/domain/model-routing-policy.js';

// 起動済みの二つの評価用モデルだけを、開発集合の校正結果に従って選ぶ。
export function selectExperimentalRoute({ calibration, roleId, modes, baselineId, candidateId }) {
  const scope = modelRoutingScope(roleId, modes);
  const group = Array.isArray(calibration?.scopes) ? calibration.scopes.find(item => item?.scope === scope) : null;
  if (!scope || !group || calibration.baselineId !== baselineId || calibration.candidateId !== candidateId) {
    return { modelId: baselineId, reason: 'scope_unverified' };
  }
  const candidates = [
    { id: baselineId, revision: calibration.baselineRevision, evidence: group.baseline },
    { id: candidateId, revision: calibration.candidateRevision, evidence: group.candidate,
      ready: true, additionalBytes: 0, additionalVramBytes: 0, switchMs: 0 },
  ];
  return selectCalibratedModel({ currentId: baselineId, scope, candidates, caseIds: group.caseIds,
    seeds: calibration.seeds, availableBytes: 0, availableVramBytes: 0, maxLatencyMs: 150000 });
}
