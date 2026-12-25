import test from 'node:test';
import assert from 'node:assert/strict';
import { getConversationMenuAvailability as availability } from '../../src/electron/conversation-menu-availability.js';
import { canSaveSessionSelection } from '../../src/electron/session-selection-menu.js';

const query = (status) => ({ kind: 'user_query', entry_id: 'q', turn_status: status });
const report = (parent = 'q') => ({ kind: 'assistant_report', parent_entry_id: parent });
const inspect = (entries, index = 0, extra = {}) => availability({ kind: entries[index]?.kind,
  conversation: { entries }, index, selected: { id: 's' }, ...extra });

test('最新の失敗依頼だけが再試行候補になり、完了した対応回答だけが再生成候補になる', () => {
  for (const status of ['failed', 'stopped', 'interrupted']) {
    assert.equal(inspect([query(status)]).retry, true);
    assert.equal(inspect([query(status), query('completed')]).retry, false);
    assert.equal(inspect([query(status), report()]).regenerate, false);
  }
  assert.equal(inspect([query('completed'), report()]).regenerate, true);
  assert.equal(inspect([query(undefined), report(null)]).regenerate, true);
  assert.equal(inspect([query('completed'), report('other')]).regenerate, false);
  assert.equal(inspect([query('completed'), report(), query('completed')]).regenerate, false);
});

test('未選択と取り込み会話では編集を出さず、比較と候補は別の条件に従う', () => {
  assert.equal(inspect([query('failed')], 0, { selected: null }).edit, false);
  const imported = inspect([query('failed')], 0, { conversation: { entries: [query('failed')], import_metadata: {} } });
  assert.equal(imported.edit, false);
  assert.equal(imported.retry, false);
  const entry = { ...report(), imported: true, response_candidates: [] };
  assert.equal(inspect([entry], 0, { comparison: {} }).compare, true);
  assert.equal(inspect([entry], 0, { selected: null, comparison: {} }).compare, false);
  assert.equal(inspect([entry]).candidates, true);
  assert.equal(inspect([{ ...entry, imported: false }]).candidates, false);
  assert.equal(inspect([{ kind: 'system' }]).visibility, false);
});

test('セッション選択は読込済みの有効な候補で処理中でない場合だけ保存できる', () => {
  const state = { options: [{ value: '@inherit' }, { value: 'x', disabled: true }], value: '@inherit', loaded: true, busy: false };
  assert.equal(canSaveSessionSelection(state), true);
  for (const change of [{ loaded: false }, { busy: true }, { value: 'x' }, { value: 'missing' }, { value: '' }]) {
    assert.equal(canSaveSessionSelection({ ...state, ...change }), false);
  }
});
