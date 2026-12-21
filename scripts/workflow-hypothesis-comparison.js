import { getWorkflowEvidenceProvenance } from '../src/domain/workflow-evidence-provenance.js';

const identifier = (value) => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,31}$/u.test(value);

// 記録済みの小さな検証を比較する。資料の存在は観測内容の正しさを保証しない。
export function compareWorkflowHypotheses(input) {
  const { hypotheses, history, checks, max_checks: maxChecks } = input ?? {};
  if (!Array.isArray(hypotheses) || !hypotheses.length || hypotheses.length > 128
      || !hypotheses.every(identifier) || new Set(hypotheses).size !== hypotheses.length
      || !Array.isArray(checks) || checks.length > 10_000 || !Number.isSafeInteger(maxChecks) || maxChecks < 0) {
    throw new TypeError('Hypothesis comparison requires unique identifiers, checks and a nonnegative budget.');
  }
  const sources = new Set(getWorkflowEvidenceProvenance(history)
    .filter((source) => source.kind === 'external_reference').map((source) => source.source));
  const observations = new Map(hypotheses.map((id) => [id, new Set()]));
  const incomplete = new Set();
  const examined = Math.min(maxChecks, checks.length);
  let unconfirmed = 0;
  for (const check of checks.slice(0, examined)) {
    if (!observations.has(check?.hypothesis_id) || !sources.has(check?.source_id)
        || !['support', 'refute'].includes(check?.outcome)) {
      unconfirmed++;
      if (observations.has(check?.hypothesis_id)) incomplete.add(check.hypothesis_id);
      continue;
    }
    observations.get(check.hypothesis_id).add(check.outcome);
  }
  const truncated = examined < checks.length;
  return { checks_examined: examined, unconfirmed_checks: unconfirmed, truncated,
    hypotheses: [...observations].map(([id, outcomes]) => ({ id, status: truncated || incomplete.has(id) ? 'unconfirmed'
      : outcomes.size > 1 ? 'contested' : outcomes.has('support') ? 'supported'
        : outcomes.has('refute') ? 'refuted' : 'unconfirmed' })) };
}
