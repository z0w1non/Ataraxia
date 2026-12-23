// 明示された整数境界から検査点を作り、隔離された純粋関数で比較する。
export function evaluateBoundaryCounterexamples({ min, max, baseline, expected, reference = expected, actual, mutants, controls = [], now } = {}) {
  const safe = Number.isSafeInteger;
  if (!safe(min) || !safe(max) || min > max || !safe(min - 1) || !safe(max + 1)
      || !Array.isArray(baseline) || !baseline.every(safe) || baseline.length > 256
      || ![expected, reference, actual].every((fn) => typeof fn === 'function')
      || !Array.isArray(mutants) || mutants.length > 128 || !mutants.every((fn) => typeof fn === 'function')
      || !Array.isArray(controls) || controls.length > 128 || !controls.every((fn) => typeof fn === 'function')
      || (now !== undefined && typeof now !== 'function')) {
    throw new TypeError('Invalid boundary evaluation.');
  }
  const generationStart = readEvaluationClock(now);
  const initial = [...new Set(baseline)];
  const candidates = [...new Set([min - 1, min, max, max + 1, ...initial])].sort((a, b) => a - b);
  const generationMs = elapsedEvaluationTime(generationStart, readEvaluationClock(now));
  return evaluateCandidates({ candidates, initial, expected, reference, actual, mutants, controls, now, generationMs });
}

// IEEE 754の隣接値を使い、固定の小数幅では検出できない境界を検査する。
function adjacentFloat(value, upward) {
  if (value === 0) return upward ? Number.MIN_VALUE : -Number.MIN_VALUE;
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, value);
  const bits = view.getBigUint64(0);
  view.setBigUint64(0, bits + ((value > 0) === upward ? 1n : -1n));
  return view.getFloat64(0);
}

export function evaluateFloatingBoundaryCounterexamples({ min, max, baseline, expected, reference = expected,
  actual, mutants, controls = [], now } = {}) {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min > max
      || !Array.isArray(baseline) || baseline.length > 256 || !baseline.every(Number.isFinite)
      || ![expected, reference, actual].every((fn) => typeof fn === 'function')
      || !Array.isArray(mutants) || mutants.length > 128 || !mutants.every((fn) => typeof fn === 'function')
      || !Array.isArray(controls) || controls.length > 128 || !controls.every((fn) => typeof fn === 'function')
      || (now !== undefined && typeof now !== 'function')) {
    throw new TypeError('Invalid floating boundary evaluation.');
  }
  const generationStart = readEvaluationClock(now);
  const neighbors = [adjacentFloat(min, false), min, max, adjacentFloat(max, true)];
  if (!neighbors.every(Number.isFinite)) throw new TypeError('Floating boundary exceeds finite range.');
  const unique = (values) => values.filter((value, index) => values.findIndex((other) => Object.is(value, other)) === index);
  const initial = unique(baseline);
  const candidates = unique([...neighbors, ...initial]).sort((a, b) => a - b);
  const generationMs = elapsedEvaluationTime(generationStart, readEvaluationClock(now));
  return evaluateCandidates({ candidates, initial, expected, reference, actual, mutants, controls, now, generationMs });
}

function readEvaluationClock(now) { try { return now?.(); } catch { return null; } }
function elapsedEvaluationTime(start, end) {
  return Number.isFinite(start) && Number.isFinite(end) && end >= start ? end - start : null;
}

function evaluateCandidates({ candidates, initial, expected, reference, actual, mutants, controls, now, generationMs }) {
  const key = (value) => Object.is(value, -0) ? '-0' : value;
  const answers = new Map(candidates.map((value) => [key(value), expected(value)]));
  for (const value of candidates) {
    if (!Object.is(reference(value), answers.get(key(value)))) throw new Error('Reference disagrees with expected outcome.');
  }
  const detects = (implementation, values) => values.map((value) =>
    !Object.is(implementation(value), answers.get(key(value)))).some(Boolean);
  const baselineStart = readEvaluationClock(now);
  const baselineDetected = detects(actual, initial);
  const baselineMs = elapsedEvaluationTime(baselineStart, readEvaluationClock(now));
  const generatedStart = readEvaluationClock(now);
  const generatedDetected = detects(actual, candidates);
  const generatedMs = elapsedEvaluationTime(generatedStart, readEvaluationClock(now));
  const additional = candidates.filter((value) => !initial.some((item) => Object.is(item, value)));
  return { candidates, baseline: { detected: baselineDetected, checks: initial.length },
    generated: { detected: generatedDetected, checks: candidates.length, additional_checks: additional.length },
    timing: { generation_ms: generationMs, baseline_ms: baselineMs, generated_ms: generatedMs },
    mutants: { total: mutants.length, detected: mutants.filter((mutant) => detects(mutant, candidates)).length },
    controls: { total: controls.length },
    false_positives: controls.filter((control) => detects(control, candidates)).length };
}
