import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { compareWorkflowHypotheses } from './workflow-hypothesis-comparison.js';

// 固定した観測記録を再生し、検査数と結論の欠測を比較する。
export function evaluateHypothesisComparisonCases({ now = () => performance.now() } = {}) {
  if (typeof now !== 'function') throw new TypeError('A timing clock is required.');
  const source = 'a'.repeat(64);
  const history = [{ phase: 'Read', status: 'complete', workspace_reference_evidence: [{ reference_id: source }] }];
  const check = (hypothesis_id, outcome, source_id = source) => ({ hypothesis_id, outcome, source_id });
  const cases = [
    { checks: [check('A', 'support'), check('B', 'refute')], expected: ['supported', 'refuted'], full: ['supported', 'refuted'], budget: 2 },
    { checks: [check('A', 'support'), check('A', 'refute')], expected: ['contested', 'unconfirmed'], full: ['contested', 'unconfirmed'], budget: 2 },
    { checks: [check('A', 'support'), check('A', 'refute')], expected: ['unconfirmed', 'unconfirmed'], full: ['contested', 'unconfirmed'], budget: 1 },
    { checks: [check('A', 'support', 'b'.repeat(64))], expected: ['unconfirmed', 'unconfirmed'], full: ['unconfirmed', 'unconfirmed'], budget: 1 },
  ];
  let baselineChecks = 0;
  let budgetedChecks = 0;
  let truncatedCases = 0;
  let incorrectConclusions = 0;
  let baselineIncorrect = 0;
  const paired = { equal: 0, changed: 0 };
  const timing = { baseline_ms: 0, budgeted_ms: 0 };
  for (const [index, item] of cases.entries()) {
    const run = (max_checks, metric) => {
      const start = now();
      const result = compareWorkflowHypotheses({ hypotheses: ['A', 'B'], history, checks: item.checks, max_checks });
      const end = now();
      const elapsed = Number.isFinite(start) && Number.isFinite(end) ? end - start : null;
      timing[metric] = timing[metric] === null || elapsed === null || elapsed < 0 ? null : timing[metric] + elapsed;
      return result;
    };
    let full, result;
    if (index % 2) { result = run(item.budget, 'budgeted_ms'); full = run(item.checks.length, 'baseline_ms'); }
    else { full = run(item.checks.length, 'baseline_ms'); result = run(item.budget, 'budgeted_ms'); }
    baselineChecks += full.checks_examined;
    budgetedChecks += result.checks_examined;
    if (result.truncated) truncatedCases++;
    incorrectConclusions += result.hypotheses.filter((hypothesis, index) => hypothesis.status !== item.expected[index]).length;
    baselineIncorrect += full.hypotheses.filter((hypothesis, index) => hypothesis.status !== item.full[index]).length;
    if (full.hypotheses.every((hypothesis, index) => hypothesis.status === result.hypotheses[index].status)) paired.equal++;
    else paired.changed++;
  }
  return { case_count: cases.length, baseline_checks: baselineChecks, budgeted_checks: budgetedChecks,
    truncated_cases: truncatedCases, incorrect_conclusions: incorrectConclusions,
    baseline_incorrect_conclusions: baselineIncorrect, paired, timing, measured_model_tokens: null };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(`${JSON.stringify(evaluateHypothesisComparisonCases())}\n`);
}
