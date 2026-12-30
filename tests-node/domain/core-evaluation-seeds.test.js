import test from 'node:test';
import assert from 'node:assert/strict';
import { isAllowedEvaluationSeed } from '../../scripts/core-evaluation-seeds.js';

const request = (seed, name) => ({ seed, response_format: { json_schema: { name } } });
test('品質修復のシード範囲だけを許可し、周回と通常再試行を検証する', () => {
  assert.equal(isAllowedEvaluationSeed(request(126, 'core_response'), 123, 3), true);
  assert.equal(isAllowedEvaluationSeed(request(1135, 'answer_quality_review_response'), 123, 3), true);
  assert.equal(isAllowedEvaluationSeed(request(0, 'answer_quality_repair_response'), 2147481630, 3), true);
  assert.equal(isAllowedEvaluationSeed(request(1132, 'core_response'), 123, 3), false);
  assert.equal(isAllowedEvaluationSeed(request(500, 'answer_quality_review_response'), 123, 3), false);
  assert.equal(isAllowedEvaluationSeed(request(-1, 'core_response'), 123, 3), false);
});
