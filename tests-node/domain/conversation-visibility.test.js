import test from 'node:test';
import assert from 'node:assert/strict';
import { setConversationEntryVisibility } from '../../src/domain/conversation-model.js';

const conversation = { schema_version: 1, artifact_type: 'conversation', entries: [
  { entry_id: '00000000-0000-4000-8000-000000000001', kind: 'user_query', body: 'Request', timestamp: '2026-01-01T00:00:00Z' },
  { entry_id: '00000000-0000-4000-8000-000000000002', kind: 'assistant_report', body: 'Answer', timestamp: '2026-01-01T00:00:01Z' },
] };

test('updates visibility only when the selected index, kind and body still identify the same conversation entry', () => {
  const excluded = setConversationEntryVisibility(conversation, 0, 'user_query', 'Request', false);
  assert.equal(excluded.entries[0].included_in_context, false);
  assert.equal(Object.hasOwn(conversation.entries[0], 'included_in_context'), false);
  assert.equal(setConversationEntryVisibility(excluded, 1, 'assistant_report', 'Answer', true).entries[1].included_in_context, true);
  assert.throws(() => setConversationEntryVisibility(conversation, 0, 'user_query', 'Stale body', false),
    { code: 'CONVERSATION_ENTRY_CHANGED' });
  assert.throws(() => setConversationEntryVisibility(conversation, 0, 'assistant_report', 'Request', false),
    { code: 'CONVERSATION_ENTRY_CHANGED' });
});

test('rejects unsafe index and nonboolean context visibility without changing the conversation', () => {
  assert.throws(() => setConversationEntryVisibility(conversation, -1, 'user_query', 'Request', false),
    /visibility update is invalid/);
  assert.throws(() => setConversationEntryVisibility(conversation, 0, 'user_query', 'Request', 'false'),
    /visibility update is invalid/);
});
