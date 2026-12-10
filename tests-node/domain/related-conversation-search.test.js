import test from 'node:test';
import assert from 'node:assert/strict';
import { projectRelatedConversationEntries, rankRelatedConversationEntries } from '../../src/domain/related-conversation-search.js';

const entries = [
  { kind: 'user_query', body: 'How do I restore a snapshot?', timestamp: '2026-01-01T00:00:00Z' },
  { kind: 'imported_context', body: 'Restore snapshot instruction', timestamp: '2026-01-01T00:01:00Z' },
  { kind: 'assistant_report', body: 'Restore the workspace from its saved snapshot.', timestamp: '2026-01-01T00:02:00Z' },
  { kind: 'role_result', body: 'Restore snapshot instructions', timestamp: '2026-01-01T00:03:00Z' },
];

test('projects only visible user and reporter entries with bounded text and stable source indexes', () => {
  const result = projectRelatedConversationEntries(entries);
  assert.deepEqual(result.map(({ entry_index, kind }) => [entry_index, kind]), [[0, 'user_query'], [2, 'assistant_report']]);
  assert.equal(projectRelatedConversationEntries([{ kind: 'user_query', body: 'x'.repeat(5000) }])[0].body.length, 4096);
  assert.throws(() => projectRelatedConversationEntries(Array.from({ length: 129 }, () => ({ kind: 'user_query', body: 'x' }))), /limit/u);
  assert.throws(() => projectRelatedConversationEntries(Array.from({ length: 33 }, () => ({ kind: 'assistant_report', body: 'x'.repeat(4096) }))), /limit/u);
});

test('ranks by cosine similarity, filters low scores, and never mutates source entries', () => {
  const before = structuredClone(entries);
  const results = rankRelatedConversationEntries({ entries, query: ' Recover a saved workspace ',
    vectors: [[1, 0], [0.8, 0.2], [0.7, 0.7]] });
  assert.deepEqual(results.map(({ entry_index }) => entry_index), [0, 2]);
  assert.ok(results[0].similarity > results[1].similarity);
  assert.deepEqual(entries, before);
  assert.deepEqual(rankRelatedConversationEntries({ entries, query: 'x', vectors: [[0, 0], [1, 0], [0, 1]] }), []);
});

test('rejects malformed vectors, invalid query, result limits, and inconsistent dimensions', () => {
  assert.throws(() => rankRelatedConversationEntries({ entries, query: 'x', vectors: [[1], [1]] }), /count/u);
  assert.throws(() => rankRelatedConversationEntries({ entries, query: 'x', vectors: [[1, 0], [1], [1, 0]] }), /dimension/u);
  assert.throws(() => rankRelatedConversationEntries({ entries, query: 'x', vectors: [[1, 0], [Number.POSITIVE_INFINITY, 0], [1, 0]] }), /finite/u);
  assert.throws(() => rankRelatedConversationEntries({ entries, query: 'x'.repeat(4097), vectors: [] }), /query/u);
  assert.throws(() => rankRelatedConversationEntries({ entries, query: 'x', vectors: [], maximumResults: 11 }), /result count/u);
});
