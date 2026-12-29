import test from 'node:test';
import assert from 'node:assert/strict';
import { conversationRowIdentity } from '../../src/electron/conversation-row-identity.js';

test('会話行は再描画で同じ識別子を使い、別セッションと識別子のない行を分離する', () => {
  const session = { projectName: 'sample', id: 'session-one' };
  const row = { index: 2, entryId: 'entry-one' };
  assert.equal(conversationRowIdentity(session, row, 1), conversationRowIdentity(session, row, 2));
  assert.notEqual(conversationRowIdentity(session, row, 1),
    conversationRowIdentity({ ...session, id: 'session-two' }, row, 1));
  assert.notEqual(conversationRowIdentity(session, row, 1),
    conversationRowIdentity({ ...session, projectName: 'other' }, row, 1));
  assert.notEqual(conversationRowIdentity(session, { index: 2 }, 1), conversationRowIdentity(session, { index: 2 }, 2));
});
