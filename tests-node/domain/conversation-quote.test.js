import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversationQuoteInsertion, resolveConversationQuoteSelection } from '../../src/domain/conversation-quote.js';

test('本文選択で入力欄の選択位置が変わっても同じ下書きの記録位置を使う', () => {
  const saved = { draftText: 'draft', selectionStart: 3, selectionLength: 2 };
  assert.deepEqual(resolveConversationQuoteSelection(saved, 'draft', 0, 0), saved);
  assert.deepEqual(resolveConversationQuoteSelection(saved, 'new', 1, 0),
    { draftText: 'new', selectionStart: 1, selectionLength: 0 });
  assert.deepEqual(resolveConversationQuoteSelection(undefined, 'draft', 2, 3),
    { draftText: 'draft', selectionStart: 2, selectionLength: 1 });
});

test('複数行選択をMarkdown引用へ変換しComposerの前後を保持する', () => {
  const draft = 'Keep this sentence.\nAnd keep this ending.';
  const result = createConversationQuoteInsertion({ excerpt: 'first\r\nsecond\rthird',
    draftText: draft, selectionStart: 5, selectionLength: 4 });
  const inserted = '\n\n> first\n> second\n> third\n\n';
  assert.deepEqual(result, { text: `Keep ${inserted} sentence.\nAnd keep this ending.`,
    inserted_text: inserted, caret_index: 5 + inserted.length });
});

test('空draft・行境界に合わせて余分な空行を作らず引用を挿入する', () => {
  assert.deepEqual(createConversationQuoteInsertion({ excerpt: 'quoted', draftText: '', selectionStart: 0,
    selectionLength: 0 }), { text: '> quoted', inserted_text: '> quoted', caret_index: 8 });
  assert.deepEqual(createConversationQuoteInsertion({ excerpt: 'quoted', draftText: 'before\n', selectionStart: 7,
    selectionLength: 0 }), { text: 'before\n\n> quoted', inserted_text: '\n> quoted', caret_index: 16 });
});

test('空選択・1500文字超過・範囲外Composer選択を副作用前に拒否する', () => {
  for (const input of [
    { excerpt: '  \n', draftText: '', selectionStart: 0, selectionLength: 0 },
    { excerpt: 'x'.repeat(1501), draftText: '', selectionStart: 0, selectionLength: 0 },
    { excerpt: 'x', draftText: 'draft', selectionStart: 6, selectionLength: 0 },
    { excerpt: 'x', draftText: 'draft', selectionStart: 1, selectionLength: 5 },
  ]) assert.throws(() => createConversationQuoteInsertion(input));
});
