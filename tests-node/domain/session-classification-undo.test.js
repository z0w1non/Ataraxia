import test from 'node:test';
import assert from 'node:assert/strict';
import { restoreSessionClassification } from '../../src/domain/session-classification-undo.js';

test('分類の復元は操作後の値を照合し、他の項目を保持する', () => {
  const current = { pinned: true, status: 'done', tags: ['new'], title: 'Synthetic' };
  assert.deepEqual(restoreSessionClassification(current, { field: 'pinned', expected: true, previous: false }),
    { ...current, pinned: false });
  assert.deepEqual(restoreSessionClassification(current, { field: 'tags', expected: ['new'], previous: ['old'] }),
    { ...current, tags: ['old'] });
  assert.deepEqual(current.tags, ['new']);
});

test('分類の復元は競合と対象外の項目を拒否する', () => {
  assert.throws(() => restoreSessionClassification({ status: 'done' }, { field: 'status', expected: 'todo', previous: '' }),
    { code: 'SESSION_CLASSIFICATION_STALE' });
  assert.throws(() => restoreSessionClassification({}, { field: 'title', expected: true, previous: false }));
  assert.throws(() => restoreSessionClassification({}, { field: 'priority', expected: 'invalid', previous: '' }));
});
