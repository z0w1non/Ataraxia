import test from 'node:test';
import assert from 'node:assert/strict';
import { getVerificationCriteria } from '../../src/domain/verification-criteria.js';

test('依頼文の表現から条件を推測せず原文を保持する', () => {
  for (const goal of ['Plan the move.', '移動の段取りを考えてください。', 'Please explain the plan.']) {
    assert.deepEqual(getVerificationCriteria([], { goal }), [{ id: 'request-criterion-1', description: goal }]);
  }
});
