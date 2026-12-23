import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionDraftStore } from '../../src/electron/session-draft-store.js';

test('Composer下書きをProjectとSessionごとに分離して切替後も復元できる', () => {
  const drafts = createSessionDraftStore();
  drafts.set('Research', 'session-a', 'draft for A');
  drafts.set('Research', 'session-b', 'draft for B');
  drafts.set('Writing', 'session-a', 'draft for another project');

  assert.equal(drafts.get('Research', 'session-a'), 'draft for A');
  assert.equal(drafts.get('Research', 'session-b'), 'draft for B');
  assert.equal(drafts.get('Writing', 'session-a'), 'draft for another project');
  assert.equal(drafts.get('Research', 'missing-session'), '');
});

test('空の下書きを消し、Project削除時はそのProjectの下書きだけ破棄する', () => {
  const drafts = createSessionDraftStore();
  drafts.set('Research', 'session-a', 'draft A');
  drafts.set('Research', 'session-b', 'draft B');
  drafts.set('Writing', 'session-a', 'draft C');
  drafts.set('Research', 'session-a', '');

  assert.equal(drafts.get('Research', 'session-a'), '');
  assert.equal(drafts.deleteProject('Research'), 1);
  assert.equal(drafts.get('Research', 'session-b'), '');
  assert.equal(drafts.get('Writing', 'session-a'), 'draft C');
});

test('Session削除時はそのSessionの未送信下書きだけ破棄する', () => {
  const drafts = createSessionDraftStore();
  drafts.set('Research', 'session-a', 'to discard');
  drafts.set('Research', 'session-b', 'keep');
  assert.equal(drafts.deleteSession('Research', 'session-a'), true);
  assert.equal(drafts.get('Research', 'session-a'), '');
  assert.equal(drafts.get('Research', 'session-b'), 'keep');
});

test('挿入した入力源は同じ下書きだけで解除でき、編集した範囲は保持する', () => {
  const store = createSessionDraftStore();
  store.set('A', 's', 'abc');
  store.recordSource('A', 's', 'abc', 'abc\nMEM', 'memory', 3, 7);
  const [source] = store.sources('A', 's');
  assert.equal(source.kind, 'memory');
  assert.deepEqual(store.sources('B', 's'), []);
  store.set('A', 's', 'Xabc\nMEM');
  assert.equal(store.removeSource('A', 's', source.id, 'Xabc\nMEM'), 'Xabc');
  assert.deepEqual(store.sources('A', 's'), []);
  store.recordSource('A', 's', 'Xabc', 'Xabc\nWEB', 'web', 4, 8);
  const [web] = store.sources('A', 's');
  store.set('A', 's', 'Xabc\nEDIT');
  assert.deepEqual(store.sources('A', 's'), []);
  assert.equal(store.removeSource('A', 's', web.id, 'Xabc\nEDIT'), null);
});

test('入力源の削除と下書き削除は他のセッションへ影響しない', () => {
  const store = createSessionDraftStore();
  store.recordSource('A', 's', '', 'one', 'memory', 0, 3);
  store.recordSource('A', 't', '', 'two', 'web', 0, 3);
  store.deleteSession('A', 's');
  assert.deepEqual(store.sources('A', 's'), []);
  assert.equal(store.sources('A', 't').length, 1);
  store.deleteProject('A');
  assert.deepEqual(store.sources('A', 't'), []);
});
