import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPersonalMemoryCatalog, findPersonalMemories, formatPersonalMemoryForComposer,
  parsePersonalMemoryCatalog, removePersonalMemory, setPersonalMemory,
} from '../../src/domain/personal-memory.js';

test('個人メモリのcatalogを検証・正規化し型、分類path、全語検索を決定的に絞る', () => {
  const catalog = createPersonalMemoryCatalog([
    { id: 'b', type: 'context', path: 'Work/Ataraxia', text: 'Keep local Node tests.' },
    { id: 'a', type: 'user', path: 'preferences', text: 'Use concise Japanese.' },
  ]);
  assert.deepEqual(findPersonalMemories(catalog, { query: 'LOCAL tests', path: 'work', type: 'context' }).map(({ id }) => id), ['b']);
  assert.deepEqual(findPersonalMemories(catalog, { query: 'concise absent' }), []);
  assert.equal(formatPersonalMemoryForComposer(catalog.entries[0]), '[Personal memory: context / Work/Ataraxia]\nKeep local Node tests.');
});

test('個人メモリのJSON、重複ID、path、Unicode、全サイズ上限を拒否し更新は無関係項目を保持する', () => {
  const catalog = createPersonalMemoryCatalog([{ id: 'first', type: 'user', path: '', text: 'First' }]);
  assert.equal(setPersonalMemory(catalog, { id: 'second', type: 'context', path: 'topic', text: 'Second' }).entries.length, 2);
  assert.equal(removePersonalMemory(catalog, 'first').entries.length, 0);
  for (const item of [
    { id: '../bad', type: 'user', path: '', text: 'x' },
    { id: 'bad-path', type: 'user', path: '../escape', text: 'x' },
    { id: 'bad-type', type: 'memory', path: '', text: 'x' },
    { id: 'bad-unicode', type: 'user', path: '', text: '\ud800' },
  ]) assert.throws(() => createPersonalMemoryCatalog([item]));
  assert.throws(() => createPersonalMemoryCatalog([
    { id: 'same', type: 'user', path: '', text: 'x' }, { id: 'SAME', type: 'context', path: '', text: 'y' },
  ]));
  assert.throws(() => createPersonalMemoryCatalog([{ id: 'large', type: 'context', path: '', text: 'x'.repeat(8193) }]));
  assert.throws(() => parsePersonalMemoryCatalog(' '.repeat(2_097_153)));
  assert.throws(() => findPersonalMemories(catalog, { query: 'q'.repeat(257) }));
});
