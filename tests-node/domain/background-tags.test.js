import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBackgroundTags, chooseTaggedBackground, lastConfirmedBackgroundAnswer } from '../../src/domain/background-tags.js';

test('タグ照合は一致なしで現在値を保ち、同点では手動選択を優先する', () => {
  const images = [{ id: 'a' }, { id: 'b' }], tags = { a: ['海'], b: ['海', '青'] };
  assert.equal(chooseTaggedBackground(images, tags, '山', 'b'), 'b');
  assert.equal(chooseTaggedBackground(images, tags, '青い海', 'a'), 'b');
  assert.equal(chooseTaggedBackground(images, tags, '海', 'b'), 'b');
  assert.deepEqual(validateBackgroundTags([' 海 ', '青']), ['海', '青']);
  assert.throws(() => validateBackgroundTags(['Sea', 'sea']));
  assert.throws(() => validateBackgroundTags(['a,b']));
});

test('確定した最新回答だけを選び、候補変更を識別する', () => {
  const entries = [{ kind: 'user_query', entry_id: 'q', turn_status: 'completed', active_candidate_id: 'b',
    response_candidates: [{ id: 'b', response_text: '青い海' }] },
  { kind: 'assistant_report', parent_entry_id: 'q', entry_id: 'a', body: '旧回答' }];
  assert.deepEqual(lastConfirmedBackgroundAnswer(entries), { key: 'q:b', text: '青い海' });
  entries.push({ kind: 'user_query', entry_id: 'next', turn_status: 'running' });
  assert.equal(lastConfirmedBackgroundAnswer(entries), null);
});
