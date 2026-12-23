import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectSessionBranchNavigation } from '../../src/electron/gui-smoke-branch-navigation.js';

test('分岐一覧の描画を待ってから操作を検査する', async (t) => {
  const previous = globalThis.document;
  let rendered = false;
  const button = { dataset: { sessionId: 'child' }, closest() { throw new Error('row reached'); } };
  globalThis.document = { querySelectorAll: () => rendered ? [button] : [] };
  t.after(() => { globalThis.document = previous; });
  const wait = async (predicate, options) => {
    assert.equal(options.timeoutMs, 8000);
    assert.equal(predicate(), false);
    await Promise.resolve();
    rendered = true;
    assert.equal(predicate(), true);
    return true;
  };
  await assert.rejects(inspectSessionBranchNavigation('synthetic', 'child', 'parent', wait), /row reached/u);
});

test('分岐一覧が期限内に現れなければ状態名を報告する', async () => {
  await assert.rejects(inspectSessionBranchNavigation('synthetic', 'child', 'parent', async () => false),
    /branch Session rendered in project list/u);
});
