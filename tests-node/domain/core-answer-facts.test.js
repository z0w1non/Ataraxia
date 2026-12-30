import test from 'node:test';
import assert from 'node:assert/strict';
import { checkCoreAnswerFacts, coreAnswerQualityCases } from '../../scripts/core-answer-quality-cases.js';

test('数値評価は部分一致と矛盾した数値を合格にしない', () => {
  const allowed = [4.2, 0.675, 3.525];
  assert.equal(checkCoreAnswerFacts('4.2 - 0.675 = 3.525', ['3.525'], allowed), true);
  assert.equal(checkCoreAnswerFacts('4.2 - 0.675 = 3.625。3.525', ['3.525'], allowed), false);
  assert.equal(checkCoreAnswerFacts('13.525', ['3.525'], allowed), false);
  assert.equal(checkCoreAnswerFacts(null, ['3.525'], allowed), null);
  assert.equal(coreAnswerQualityCases('confirm').filter(item => item.allowedNumbers).length, 2);
});
