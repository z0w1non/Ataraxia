import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { addConversationReferenceContext, buildConversationReferenceSource, rankConversationReferences } from '../../src/domain/conversation-reference-index.js';

const hashText = (text) => createHash('sha256').update(text).digest('hex');
const conversation = { entries: [
  { kind: 'user_query', entry_id: 'a', body: 'alpha database' },
  { kind: 'assistant_report', parent_entry_id: 'a', entry_id: 'b', body: 'old answer' },
  { kind: 'user_query', entry_id: 'c', body: 'hidden secret', included_in_context: false },
] };

test('会話索引は表示対象の本文と選択中の回答候補だけを版に含める', () => {
  const current = structuredClone(conversation);
  current.entries[0].response_candidates = [{ id: 'candidate', response_text: 'new answer' }];
  current.entries[0].active_candidate_id = 'candidate';
  const source = buildConversationReferenceSource(current, hashText);
  assert.deepEqual(source.chunks.map(({ text }) => text), ['alpha database', 'new answer']);
  const hiddenChange = structuredClone(current);
  hiddenChange.entries[2].body = 'another secret';
  assert.equal(buildConversationReferenceSource(hiddenChange, hashText).fingerprint, source.fingerprint);
  current.entries[0].body = 'changed database';
  assert.notEqual(buildConversationReferenceSource(current, hashText).fingerprint, source.fingerprint);
});

test('会話検索は語句と任意の埋め込みで順位を付け、上限を守る', () => {
  const source = buildConversationReferenceSource(conversation, hashText);
  const chunks = source.chunks.map((chunk, index) => ({ ...chunk, vector: index ? [0, 1] : [1, 0] }));
  assert.equal(rankConversationReferences(chunks, 'database', { maximumResults: 1 })[0].entry_id, 'a');
  assert.equal(rankConversationReferences(chunks, 'unrelated', { queryVector: [0, 1], maximumResults: 1 })[0].entry_id, 'b');
  assert.deepEqual(rankConversationReferences(chunks, 'unrelated', { queryVector: [1], maximumResults: 1 }), []);
});

test('会話検索の根拠はデータとして予算内に追加し、既存文脈を保持する', () => {
  const evidence = [{ entry_index: 0, entry_id: 'a', kind: 'user_query', part: 0, text: '日本語の参考資料' }];
  assert.deepEqual(addConversationReferenceContext({ context: 'existing' }, evidence, 8), { context: 'existing' });
  const input = addConversationReferenceContext({ context: 'existing' }, evidence, 2048);
  assert.ok(input.context.startsWith('existing'));
  assert.match(input.context, /日本語の参考資料/u);
  assert.match(input.context, /参考データ/u);
});
