import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { compareWorkflowHypotheses } from './workflow-hypothesis-comparison.js';

// 固定した観測記録を再生し、検査数と結論の欠測を比較する。
export function evaluateHypothesisComparisonCases() {
  const source = 'a'.repeat(64);
  const history = [{ phase: 'Read', status: 'complete', workspace_reference_evidence: [{ reference_id: source }] }];
  const check = (hypothesis_id, outcome, source_id = source) => ({ hypothesis_id, outcome, source_id });
  const cases = [
    { checks: [check('A', 'support'), check('B', 'refute')], expected: ['supported', 'refuted'], budget: 2 },
    { checks: [check('A', 'support'), check('A', 'refute')], expected: ['contested', 'unconfirmed'], budget: 2 },
    { checks: [check('A', 'support'), check('A', 'refute')], expected: ['unconfirmed', 'unconfirmed'], budget: 1 },
    { checks: [check('A', 'support', 'b'.repeat(64))], expected: ['unconfirmed', 'unconfirmed'], budget: 1 },
  ];
  const start = performance.now();
  let baselineChecks = 0;
  let budgetedChecks = 0;
  let truncatedCases = 0;
  let incorrectConclusions = 0;
  for (const item of cases) {
    const result = compareWorkflowHypotheses({ hypotheses: ['A', 'B'], history, checks: item.checks, max_checks: item.budget });
    baselineChecks += item.checks.length;
    budgetedChecks += result.checks_examined;
    if (result.truncated) truncatedCases++;
    incorrectConclusions += result.hypotheses.filter((hypothesis, index) => hypothesis.status !== item.expected[index]).length;
  }
  return { case_count: cases.length, baseline_checks: baselineChecks, budgeted_checks: budgetedChecks,
    truncated_cases: truncatedCases, incorrect_conclusions: incorrectConclusions, elapsed_ms: performance.now() - start };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(`${JSON.stringify(evaluateHypothesisComparisonCases())}\n`);
}
