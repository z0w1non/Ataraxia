import test from 'node:test';
import assert from 'node:assert/strict';
import { retainSelectedWorkMode } from '../../scripts/core-mode-consistency-experiment.js';

test('明示された工程と用途の矛盾を作業モードの補完候補にする', () => {
  const original = { interpretation: { modes: ['conversation'] }, workflow: { roles: [{ role: 'reviewer' }] }, clarification_questions: [] };
  assert.deepEqual(retainSelectedWorkMode(original).interpretation.modes, ['conversation', 'work']);
  assert.deepEqual(original.interpretation.modes, ['conversation']);
  for (const value of [{ ...original, workflow: { roles: [] } }, { ...original, clarification_questions: [{}] },
    { ...original, interpretation: { modes: ['work'] } }, null]) assert.equal(retainSelectedWorkMode(value), value);
});
