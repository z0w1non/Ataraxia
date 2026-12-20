import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectWebResearch } from '../../src/electron/gui-smoke-web-research.js';

test('Web検索は開き直すたびに設定読込と入力可能状態を待つ', () => {
  const source = inspectWebResearch.toString();
  assert.equal((source.match(/await waitForSearchReady\(\)/gu) ?? []).length, 3);
});
