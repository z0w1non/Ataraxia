import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSessionGoalUserRequest } from '../../src/domain/session-goal-user-request.js';

test('recognizes explicit goal requests with natural wording and inline goals', () => {
  for (const text of ['このセッションの目標を決めてください\n計画を完了する',
    'このセッションの目標を「計画を完了する」に設定して',
    '「計画を完了する」を目標に設定してください']) {
    assert.deepEqual(parseSessionGoalUserRequest(text), { action: 'set', goalText: '計画を完了する' });
  }
  assert.deepEqual(parseSessionGoalUserRequest('目標達成モードをオンにしてください'), { action: 'enable', goalText: '' });
  assert.deepEqual(parseSessionGoalUserRequest('Please turn on goal mode'), { action: 'enable', goalText: '' });
  assert.deepEqual(parseSessionGoalUserRequest('Please set the goal to finish the plan'),
    { action: 'set', goalText: 'finish the plan' });
});

test('does not interpret quotations, negation, reported speech or examples as commands', () => {
  for (const text of ['「目標を設定して」と言われた', '目標を設定しないで', '目標達成モードを有効にしないで',
    '目標を設定して。という例', '例: 目標を設定して', '> 目標を設定して',
    'Do not enable goal mode', 'If I enable goal mode what happens?']) {
    assert.equal(parseSessionGoalUserRequest(text), null, text);
  }
});
