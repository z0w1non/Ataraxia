import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { compareWorkflowHypotheses } from './workflow-hypothesis-comparison.js';

// 固定したソースの観測量と時間を比較する。実行時の因果関係は判定しない。
export const hypothesisSources = Object.freeze([
  'src/domain/workflow-clarification.js', 'src/domain/workflow-outcome-evaluation.js',
  'src/domain/workflow-evidence-provenance.js', 'src/domain/workflow-confidence-calibration.js',
]);
const cases = [
  { checks: [[0, 'decideWorkflowClarification'], [1, 'evaluateWorkflowOutcome'], [0, 'approval_required'], [1, 'disallowed_changes']] },
  { checks: [[2, 'getWorkflowEvidenceProvenance'], [3, 'evaluateConfidenceCalibration'], [2, 'external_reference'], [3, 'brier']] },
  { checks: [[0, 'runtime_grant'], [2, 'user_instruction'], [0, 'approval_required'], [2, 'model_inference']] },
];

export async function evaluateHypothesisSourceCost({ readSource, now = () => performance.now() } = {}) {
  if (typeof readSource !== 'function' || typeof now !== 'function') throw new TypeError('Source and clock ports are required.');
  const results = [];
  for (const [index, item] of cases.entries()) {
    const run = async (targeted) => {
      const start = now();
      const checks = [], references = [];
      let bytes = 0;
      const selected = targeted ? item.checks.slice(0, 2) : item.checks;
      for (const [position, [sourceIndex, needle]] of selected.entries()) {
        const text = await readSource(hypothesisSources[sourceIndex]);
        if (typeof text !== 'string') throw new TypeError('Source evidence must be text.');
        bytes += Buffer.byteLength(text, 'utf8');
        const id = createHash('sha256').update(text).digest('hex');
        references.push({ reference_id: id });
        checks.push({ hypothesis_id: position % 2 ? 'B' : 'A', outcome: text.includes(needle) ? 'support' : 'refute', source_id: id });
      }
      const result = compareWorkflowHypotheses({ hypotheses: ['A', 'B'], checks, max_checks: checks.length,
        history: [{ phase: 'Read', status: 'complete', workspace_reference_evidence: references }] });
      const elapsed = now() - start;
      return { bytes, reads: selected.length, elapsed_ms: Number.isFinite(elapsed) && elapsed >= 0 ? elapsed : null,
        statuses: result.hypotheses.map(({ status }) => status) };
    };
    let baseline, targeted;
    if (index % 2) { targeted = await run(true); baseline = await run(false); }
    else { baseline = await run(false); targeted = await run(true); }
    results.push({ baseline, targeted, equal: JSON.stringify(baseline.statuses) === JSON.stringify(targeted.statuses) });
  }
  return { cases: results, model_tokens: null, scope: 'static_source_checks' };
}
