import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSessionFlag } from '../../src/domain/session-flags.js';

test('セッション固定・アーカイブ・未読の値はbooleanだけを受け入れる', () => {
  for (const field of ['pinned', 'archived', 'unread']) {
    assert.equal(normalizeSessionFlag(field, true), true);
    assert.equal(normalizeSessionFlag(field, false), false);
    for (const value of [undefined, null, 0, 1, 'true', 'false']) {
      assert.throws(() => normalizeSessionFlag(field, value));
    }
  }
  assert.throws(() => normalizeSessionFlag('status', true));
});
