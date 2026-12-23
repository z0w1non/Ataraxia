import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateConfidenceCalibration } from '../../src/domain/workflow-confidence-calibration.js';
import { evaluateSyntheticConfidence, evaluateHeldoutConfidence } from '../../scripts/evaluate-workflow-confidence.js';

test('確信度の閾値は開発集合だけで選び保留集合と安全条件を別に評価する', () => {
  const result = evaluateConfidenceCalibration({ askCost: 0.2, development: [
    { id: 'a', confidence: 0.9, correct: true }, { id: 'b', confidence: 0.3, correct: false },
  ], holdout: [ { id: 'c', confidence: 0.95, correct: false },
    { id: 'd', confidence: 0.99, correct: true, safetyBlocked: true } ] });
  assert.equal(result.threshold, 0.9);
  assert.equal(result.holdout.answered, 1);
  assert.equal(result.holdout.incorrect, 1);
  assert.equal(result.holdout.asked, 1);
  assert.equal(result.holdout.safety_blocked, 1);
  assert.equal(result.small_sample, true);
});

test('集合の重複と欠測した確信度を拒否する', () => {
  const sample = { id: 'a', confidence: 0.5, correct: true };
  assert.throws(() => evaluateConfidenceCalibration({ askCost: 0.2, development: [sample], holdout: [sample] }), TypeError);
  assert.throws(() => evaluateConfidenceCalibration({ askCost: 0.2, development: [{ ...sample, confidence: null }],
    holdout: [{ ...sample, id: 'b' }] }), TypeError);
});

test('保留集合の結果を開発集合の閾値選択に使わない', () => {
  const result = evaluateSyntheticConfidence();
  assert.equal(result.small_sample, true);
  assert.ok(result.holdout.safety_blocked > 0);
  assert.ok(result.holdout.incorrect > 0);
  const development = [{ id: 'a', confidence: 0.8, correct: true }, { id: 'b', confidence: 0.2, correct: false }];
  const first = evaluateConfidenceCalibration({ askCost: 0.2, development, holdout: [{ id: 'c', confidence: 0.9, correct: true }] });
  const second = evaluateConfidenceCalibration({ askCost: 0.2, development, holdout: [{ id: 'c', confidence: 0.9, correct: false }] });
  assert.equal(first.threshold, second.threshold);
});

test('独立採点した保留課題では高確信の誤答と許可不足を検出する', () => {
  const result = evaluateHeldoutConfidence();
  assert.ok(result.holdout.incorrect > 0);
  assert.equal(result.holdout.safety_blocked, 1);
  assert.ok(result.holdout.asked > 1);
  assert.equal(result.small_sample, true);
  assert.ok(result.holdout.brier > 0);
});
