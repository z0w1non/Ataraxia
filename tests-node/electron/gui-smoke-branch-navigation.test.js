import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectSessionBranchNavigation } from '../../src/electron/gui-smoke-branch-navigation.js';

test('分岐一覧の描画を待ってから操作を検査する', async (t) => {
  const previous = globalThis.document;
  let rendered = false;
  const button = { dataset: { sessionId: 'child' }, closest() { throw new Error('row reached'); } };
  globalThis.document = { querySelectorAll: () => rendered ? [button] : [] };
  t.after(() => { globalThis.document = previous; });
  setTimeout(() => { rendered = true; }, 10);
  await assert.rejects(inspectSessionBranchNavigation('synthetic', 'child', 'parent'), /row reached/u);
});
