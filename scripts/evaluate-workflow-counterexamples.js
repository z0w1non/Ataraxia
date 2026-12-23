import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { evaluateBoundaryCounterexamples, evaluateFloatingBoundaryCounterexamples } from '../src/domain/workflow-counterexample-evaluation.js';

// 期待値と既知の不具合を評価前に固定する。任意コードの読み込みは行わない。
export function evaluateSyntheticCounterexamples({ now = () => performance.now() } = {}) {
  const cases = [
    { id: 'inclusive-range', min: 1, max: 3, baseline: [2], expected: (n) => n >= 1 && n <= 3,
      mutant: (n) => n > 1 && n <= 3 },
    { id: 'upper-limit', min: 0, max: 5, baseline: [2], expected: (n) => n >= 0 && n <= 5,
      mutant: (n) => n >= 0 && n < 5 },
    { id: 'single-value', min: 4, max: 4, baseline: [4], expected: (n) => n === 4,
      mutant: (n) => n >= 4 && n <= 5 },
    { id: 'negative-range', min: -3, max: -1, baseline: [-2], expected: (n) => n >= -3 && n <= -1,
      mutant: (n) => n > -3 && n <= -1 },
  ].map(({ id, expected, mutant, ...bounds }) => ({ id, ...evaluateBoundaryCounterexamples({
    ...bounds, expected, actual: mutant, mutants: [mutant], controls: [expected], now,
  }) }));
  const floatingExpected = (n) => n >= 0.1 && n <= 0.3;
  const floatingMutant = (n) => n > 0.1 && n <= 0.3;
  cases.push({ id: 'floating-range', ...evaluateFloatingBoundaryCounterexamples({ min: 0.1, max: 0.3,
    baseline: [0.2], expected: floatingExpected, actual: floatingMutant, mutants: [floatingMutant], controls: [floatingExpected], now }) });
  return { cases, baseline_detected: cases.filter((item) => item.baseline.detected).length,
    generated_detected: cases.filter((item) => item.generated.detected).length,
    false_positives: cases.reduce((sum, item) => sum + item.false_positives, 0),
    additional_checks: cases.reduce((sum, item) => sum + item.generated.additional_checks, 0) };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  process.stdout.write(JSON.stringify(evaluateSyntheticCounterexamples()) + '\n');
}
