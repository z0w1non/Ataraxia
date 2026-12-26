import test from 'node:test';
import assert from 'node:assert/strict';
import { getConversationContextMessages } from '../../src/domain/conversation-context.js';

test('selects visible historical turns, omits the current request, and suppresses excluded-only Reporter candidates', () => {
  const conversation = { entries: [
    { kind: 'user_query', body: 'Hidden request', timestamp: '2026-01-01T00:00:00Z', included_in_context: false,
      response_candidates: [{ response_text: 'Hidden answer' }] },
    { kind: 'assistant_report', body: 'Visible answer', timestamp: '2026-01-01T00:00:01Z' },
    { kind: 'user_query', body: 'Visible request', timestamp: '2026-01-01T00:00:02Z', response_candidates: [
      { response_text: 'Shared answer' },
    ] },
    { kind: 'user_query', body: 'Current request', timestamp: '2026-01-01T00:00:04Z' },
  ] };
  const state = { history: [
    { role: 'reporter', timestamp: '2026-01-01T00:00:00Z', result: { response_text: 'Hidden answer' } },
    { role: 'reporter', timestamp: '2026-01-01T00:00:03Z', result: { response_text: 'Shared answer' } },
  ] };
  assert.deepEqual(getConversationContextMessages(conversation, state), [
    { role: 'assistant', content: 'Visible answer' },
    { role: 'user', content: 'Visible request' },
    { role: 'assistant', content: 'Shared answer' },
  ]);
});

test('defaults missing visibility to included, validates visibility, and does not duplicate persisted Reporter answers', () => {
  const conversation = { entries: [
    { kind: 'user_query', body: 'Prior', timestamp: '2026-01-01T00:00:00Z' },
    { kind: 'assistant_report', body: 'Done', timestamp: '2026-01-01T00:00:01Z' },
    { kind: 'user_query', body: 'Now', timestamp: '2026-01-01T00:00:02Z' },
  ] };
  const state = { history: [{ role: 'reporter', result: { response_text: 'Done' } }] };
  assert.deepEqual(getConversationContextMessages(conversation, state), [
    { role: 'user', content: 'Prior' }, { role: 'assistant', content: 'Done' },
  ]);
  assert.throws(() => getConversationContextMessages({ entries: [
    { kind: 'user_query', body: 'Bad', included_in_context: 'false' },
  ] }, {}), /must be a boolean/);
});

test('an excluded saved assistant report cannot re-enter from Reporter state history', () => {
  const conversation = { entries: [
    { kind: 'user_query', body: 'Prior', timestamp: '2026-01-01T00:00:00Z' },
    { kind: 'assistant_report', body: 'Excluded report', included_in_context: false, timestamp: '2026-01-01T00:00:01Z' },
    { kind: 'user_query', body: 'Current', timestamp: '2026-01-01T00:00:02Z' },
  ] };
  const state = { history: [{ role: 'reporter', result: { response_text: 'Excluded report' } }] };
  assert.deepEqual(getConversationContextMessages(conversation, state), [{ role: 'user', content: 'Prior' }]);
});

test('uses the selected saved conversation and excludes reports belonging to hidden requests', () => {
  const conversation = { entries: [
    { kind: 'user_query', entry_id: 'a', body: 'Hidden request', included_in_context: false },
    { kind: 'assistant_report', parent_entry_id: 'a', body: 'Hidden answer' },
    { kind: 'user_query', entry_id: 'b', body: 'Visible request', active_candidate_id: 'new',
      response_candidates: [{ id: 'old', response_text: 'Old answer' }, { id: 'new', response_text: 'Selected answer' }] },
    { kind: 'assistant_report', parent_entry_id: 'b', body: 'Selected answer' },
    { kind: 'user_query', entry_id: 'c', body: 'Current request' },
  ] };
  const state = { history: [
    { role: 'reporter', result: { response_text: 'Old answer' } },
    { role: 'reporter', result: { response_text: 'Deleted or superseded answer' } },
    { role: 'reporter', result: { response_text: 'Selected answer' } },
  ] };
  assert.deepEqual(getConversationContextMessages(conversation, state), [
    { role: 'user', content: 'Visible request' },
    { role: 'assistant', content: 'Selected answer' },
  ]);
});
