import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateBoundaryCounterexamples, evaluateFloatingBoundaryCounterexamples } from '../../src/domain/workflow-counterexample-evaluation.js';
import { evaluateSyntheticCounterexamples } from '../../scripts/evaluate-workflow-counterexamples.js';

test('境界反例は既知の不具合を検出し追加検査数と誤検出を分ける', () => {
  const result = evaluateBoundaryCounterexamples({ min: 1, max: 3, baseline: [2],
    expected: (n) => n >= 1 && n <= 3, actual: (n) => n > 1 && n <= 3,
    mutants: [(n) => n >= 1 && n < 3, (n) => n >= 1 && n <= 3] });
  assert.deepEqual(result.candidates, [0, 1, 2, 3, 4]);
  assert.equal(result.baseline.detected, false);
  assert.equal(result.generated.detected, true);
  assert.equal(result.generated.additional_checks, 4);
  assert.equal(result.mutants.detected, 1);
  assert.equal(result.mutants.total, 2);
  assert.equal(result.false_positives, 0);
});

test('基準実装の失敗と不正な境界を区別し評価を拒否する', () => {
  const options = { min: 1, max: 3, baseline: [2], expected: () => true, reference: () => false,
    actual: () => false, mutants: [] };
  assert.throws(() => evaluateBoundaryCounterexamples(options), /reference/i);
  assert.throws(() => evaluateBoundaryCounterexamples({ ...options, min: 4 }), TypeError);
});

test('正しいと分類した対照の誤検出を別に数える', () => {
  const expected = (n) => n >= 0 && n <= 2;
  const result = evaluateBoundaryCounterexamples({ min: 0, max: 2, baseline: [1], expected, actual: expected,
    mutants: [() => true], controls: [expected, (n) => n > 0 && n <= 2] });
  assert.equal(result.generated.detected, false);
  assert.equal(result.mutants.detected, 1);
  assert.equal(result.false_positives, 1);
});

test('固定した合成課題で検出差と追加検査数を集計する', () => {
  const result = evaluateSyntheticCounterexamples();
  assert.equal(result.cases.length, 5);
  assert.ok(result.generated_detected > result.baseline_detected);
  assert.equal(result.false_positives, 0);
  assert.ok(result.additional_checks > 0);
  assert.ok(result.cases.every(({ timing }) => Number.isFinite(timing.baseline_ms) && Number.isFinite(timing.generated_ms)));
});

test('小数境界は隣接する表現可能値を検査し正常対照を誤検出しない', () => {
  const expected = (n) => n >= 0.1 && n <= 0.3;
  const result = evaluateFloatingBoundaryCounterexamples({ min: 0.1, max: 0.3, baseline: [0.2], expected,
    actual: (n) => n > 0.1 && n <= 0.3, mutants: [(n) => n >= 0.1 && n < 0.3], controls: [expected] });
  assert.equal(result.candidates.length, 5);
  assert.ok(result.candidates[0] < 0.1 && result.candidates.at(-1) > 0.3);
  assert.equal(result.baseline.detected, false);
  assert.equal(result.generated.detected, true);
  assert.equal(result.mutants.detected, 1);
  assert.equal(result.false_positives, 0);
  assert.throws(() => evaluateFloatingBoundaryCounterexamples({ min: 0, max: Infinity, baseline: [],
    expected, actual: expected, mutants: [] }), TypeError);
});

test('小数境界は負数と符号付きゼロを区別する', () => {
  const expected = (n) => Object.is(n, -0);
  const result = evaluateFloatingBoundaryCounterexamples({ min: -Number.MIN_VALUE, max: -Number.MIN_VALUE,
    baseline: [0, -0], expected, actual: () => false, mutants: [() => false], controls: [expected] });
  assert.ok(result.candidates.some((n) => Object.is(n, -0)));
  assert.ok(result.candidates.some((n) => Object.is(n, 0)));
  assert.equal(result.baseline.detected, true);
  assert.equal(result.false_positives, 0);
});

test('反例評価は検査時間の欠測と追加検査費用を区別する', () => {
  const options = { min: 1, max: 3, baseline: [2], expected: (n) => n >= 1 && n <= 3,
    actual: (n) => n > 1 && n <= 3, mutants: [] };
  let time = 0;
  const measured = evaluateBoundaryCounterexamples({ ...options, now: () => ++time });
  assert.deepEqual(measured.timing, { generation_ms: 1, baseline_ms: 1, generated_ms: 1 });
  assert.deepEqual(evaluateBoundaryCounterexamples(options).timing, { generation_ms: null, baseline_ms: null, generated_ms: null });
  assert.deepEqual(evaluateBoundaryCounterexamples({ ...options, now: () => --time }).timing,
    { generation_ms: null, baseline_ms: null, generated_ms: null });
});
