import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectDisplayedBodyTokens } from '../../src/electron/gui-smoke-message-token-count.js';
test('表示対象の本文と日時のトークン数を確認する', async () => {
  let scrolled = false;
  const owner = { dataset: { tokenCountSourceKind: 'final_answer' }, scrollIntoView() { scrolled = true; },
    querySelector() { return { textContent: '2026/12/28 1,024 tokens' }; } };
  const result = await inspectDisplayedBodyTokens({ closest: () => owner }, 'final_answer', {
    waitForDom: async (predicate) => predicate(),
  });
  assert.equal(scrolled, true);
  assert.deepEqual(result, { available: true, actionHasExpectedKind: true, resultShown: true });
});
