import test from 'node:test';
import assert from 'node:assert/strict';
import { getSessionPreview } from '../../src/domain/session-preview.js';

const conversation = (entries) => ({ schema_version: 1, artifact_type: 'conversation', entries });

test('プレビューは最新2件の依頼と選択中candidateを上限960文字で返す', () => {
  const result = getSessionPreview(conversation([
    { kind: 'user_query', body: 'old', response_candidates: [{ id: 'old-answer', response_text: 'old response' }], active_candidate_id: 'old-answer' },
    { kind: 'user_query', body: 'new', response_candidates: [{ id: 'chosen', response_text: 'chosen response' }, { id: 'other', response_text: 'other response' }], active_candidate_id: 'chosen' },
  ]));
  assert.deepEqual(result, { items: [
    { kind: 'user', text: 'old' }, { kind: 'assistant', text: 'old response' },
    { kind: 'user', text: 'new' }, { kind: 'assistant', text: 'chosen response' },
  ], turn_count: 2, character_count: 33 });
});

test('空または不一致の選択candidateは可視Reporter回答へfallbackする', () => {
  const result = getSessionPreview(conversation([
    { kind: 'user_query', body: 'ask', response_candidates: [{ id: 'candidate', response_text: '' }], active_candidate_id: 'missing' },
    { kind: 'role_result', body: 'private role output' },
    { kind: 'assistant_report', body: 'visible answer', included_in_context: true },
  ]));
  assert.deepEqual(result.items, [{ kind: 'user', text: 'ask' }, { kind: 'assistant', text: 'visible answer' }]);
});

test('本文を平坦化し制御文字を除外して総文字数上限で省略記号を付ける', () => {
  const result = getSessionPreview(conversation([
    { kind: 'user_query', body: `  A\nB\u0000${'x'.repeat(20)}` },
  ]), { maximumTurns: 1, maximumCharacters: 8 });
  assert.deepEqual(result, { items: [{ kind: 'user', text: 'A B xxx…' }], turn_count: 1, character_count: 8 });
});

test('不正会話と範囲外上限を拒否する', () => {
  assert.throws(() => getSessionPreview({ artifact_type: 'task', entries: [] }), /invalid/u);
  assert.throws(() => getSessionPreview(conversation([]), { maximumTurns: 6 }), /invalid/u);
  assert.throws(() => getSessionPreview(conversation(Array(10001).fill({ kind: 'user_query', body: 'x' }))), /invalid/u);
});
