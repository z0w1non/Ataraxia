import test from 'node:test';
import assert from 'node:assert/strict';
import { appendReporterAnswer, continuationSuffix, getReporterAppendTarget } from '../../src/application/reporter-append-application.js';
import { setConversationAnswer } from '../../src/domain/conversation-model.js';

function fixture() {
  return { schema_version: 1, artifact_type: 'conversation', entries: [
    { kind: 'user_query', entry_id: '00000000-0000-0000-0000-000000000001', body: 'Synthetic request', timestamp: '2026-12-28T00:00:00.000Z',
      turn_status: 'completed', active_candidate_id: 'c', response_candidates: [{ id: 'c', response_text: 'Code\n```js\n' }] },
    { kind: 'assistant_report', entry_id: '00000000-0000-0000-0000-000000000002', parent_entry_id: '00000000-0000-0000-0000-000000000001', body: 'Code\n```js\n', timestamp: '2026-12-28T00:00:01.000Z' },
  ] };
}

test('継続は同じ候補に追記し、取消と競合では保存しない', async () => {
  const original = fixture();
  assert.equal(getReporterAppendTarget(original).candidateId, 'c');
  let stored = original;
  const app = { getConversation: async () => stored, commitReporterAppend: async (_p, _s, target, body) => {
    stored = setConversationAnswer(stored, target.index, target.body, body, target.candidateId, target.answerId);
    return stored;
  } };
  const result = await appendReporterAnswer({ conversationApplication: app, projectName: 'p', sessionId: 's',
    generate: async () => 'const x = 1;\n```' });
  assert.equal(result.conversation.entries.length, 2);
  assert.equal(result.conversation.entries[0].response_candidates.length, 1);
  assert.equal(result.conversation.entries[1].body, 'Code\n```js\nconst x = 1;\n```');
  assert.throws(() => setConversationAnswer(stored, 1, stored.entries[1].body, 'changed', 'other', '00000000-0000-0000-0000-000000000002'),
    { code: 'CONVERSATION_ENTRY_CHANGED' });
  const controller = new AbortController();
  await assert.rejects(appendReporterAnswer({ conversationApplication: app, projectName: 'p', sessionId: 's',
    signal: controller.signal, generate: async () => { controller.abort(); return 'no'; } }));
  assert.equal(stored, result.conversation);
});

test('重複する本文と重複する末尾を除去し改行を保持する', () => {
  const base = 'An existing long ending';
  assert.equal(continuationSuffix(base, base + '\nnext'), '\nnext');
  assert.equal(continuationSuffix(base, 'An existing long ending\nnext'), '\nnext');
  assert.equal(continuationSuffix(base, '\n  next'), '\n  next');
});

test('継続した本文には新しい復帰点を対応付け、失敗時は旧復帰点を残さない', async () => {
  const original = fixture();
  Object.assign(original.entries[0].response_candidates[0], { manifest: 'old', snapshot_revision: 1 });
  let stored = original;
  const app = {
    getConversation: async () => stored,
    commitReporterAppend: async (_p, _s, target, body) => {
      stored = setConversationAnswer(stored, target.index, target.body, body, target.candidateId, target.answerId);
      return stored;
    },
    setCandidateSnapshot: async (_p, _s, _request, _candidate, manifest, revision) => {
      Object.assign(stored.entries[0].response_candidates[0], { manifest, snapshot_revision: revision });
      return stored;
    },
  };
  await appendReporterAnswer({ conversationApplication: app, projectName: 'p', sessionId: 's',
    generate: async () => 'next', captureSnapshot: async input => {
      assert.equal(input.requestIndex, 0);
      assert.equal(input.responseTextOverride, 'Code\n```js\nnext');
      assert.equal(stored.entries[0].response_candidates[0].manifest, undefined);
      return { manifest_name: 'new', snapshot_revision: 2 };
    } });
  assert.equal(stored.entries[0].response_candidates[0].manifest, 'new');
  await appendReporterAnswer({ conversationApplication: app, projectName: 'p', sessionId: 's',
    generate: async () => 'more', captureSnapshot: async () => { throw new Error('synthetic failure'); } });
  assert.equal(stored.entries[0].response_candidates[0].manifest, undefined);
});
