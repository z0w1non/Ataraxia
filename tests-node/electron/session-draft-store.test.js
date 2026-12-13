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
