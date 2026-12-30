import test from 'node:test';
import assert from 'node:assert/strict';
import { projectConversationActions } from '../../src/electron/conversation-action-model.js';

const request = { entry_id: 'q', kind: 'user_query', turn_status: 'completed', active_candidate_id: 'a',
  response_candidates: [{ id: 'a', response_text: '回答', is_favorite: true, manifest: 'base', snapshot_revision: 1 }, { id: 'b' }] };
const answer = { kind: 'assistant_report', parent_entry_id: 'q', body: '\u0060\u0060\u0060js\ncode\n\u0060\u0060\u0060' };
const project = (entry, index, extra = {}) => projectConversationActions({
  entry, index, entries: [request, answer], latestRequestIndex: 0, latestAnswerIndex: 1,
  lastMessageIndex: 1, translate: String, formatUi: (parts, ...values) => parts[0] + values.join(''), ...extra,
});

test('回答操作は選択中候補と表示本文に対応し、実行中は再生成を無効にする', () => {
  const actions = project(answer, 1, { workflowActive: true, narratingEntryIndex: 1 });
  const group = actions.find(action => action.kind === 'group');
  assert.deepEqual(group.buttons.map(button => button.icon), ['star-filled', 'dialog-question', 'dialog-input']);
  assert.equal(actions.find(action => action.data?.regenerateAnswer).disabled, true);
  assert.equal(actions.filter(action => action.icon === 'copy').length, 1);
  assert.equal(actions.find(action => action.icon === 'volume')?.data.narrationActive, undefined);
  assert.equal(actions.find(action => action.icon === 'stop').pressed, true);
});

test('依頼操作は文脈状態と分岐先を保持する', () => {
  const actions = project({ ...request, included_in_context: false }, 0);
  assert.equal(actions.find(action => action.icon === 'eye-off').pressed, false);
  assert.equal(actions.find(action => action.icon === 'branch').data.branchEntryIndex, '0');
  assert.deepEqual(actions.filter(action => action.data?.conversationEntryAction).map(action => action.data.conversationEntryAction), ['edit', 'delete']);
});

test('依頼と回答の操作は基本操作から文脈切替、削除の順に並ぶ', () => {
  const requestActions = project(request, 0);
  assert.deepEqual(requestActions.map(action => action.icon), ['edit-last', 'branch', 'dialog-text', 'eye', 'trash']);
  const answerActions = project(answer, 1, { narratingEntryIndex: 1 });
  assert.deepEqual(answerActions.map(action => action.kind === 'group' ? 'group' : action.icon),
    ['copy', 'edit-last', 'stop', 'dialog-text', 'group', 'compare-text', 'refresh', 'eye', 'trash']);
  const withoutCode = project({ ...answer, body: '通常の回答' }, 1, { workflowActive: true });
  assert.equal(withoutCode[0].icon, 'edit-last');
  assert.deepEqual(withoutCode.slice(-2).map(action => action.icon), ['eye', 'trash']);
});
