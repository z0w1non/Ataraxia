import test from 'node:test';
import assert from 'node:assert/strict';
import { coreRoleplayFormatCases } from '../../scripts/core-roleplay-format-cases.js';
import { coreRoleplayOrderCases, expectedRoleplayOrder } from '../../scripts/core-roleplay-order-cases.js';
import { projectCommonPromptConditions } from '../../src/domain/common-prompt-conditions.js';
import { checkRoleplayFormat, assessRoleplayStages } from '../../scripts/score-roleplay-format.js';

test('順序評価は開始、終了、厳密な並びと自由な順序を独立して含む', () => {
  const cases = coreRoleplayOrderCases();
  assert.equal(cases.length, 8);
  assert.equal(new Set(cases.map(item => item.key)).size, cases.length);
  assert.deepEqual(cases.map((_, index) => expectedRoleplayOrder(index).mode),
    ['first', 'first', 'last', 'last', 'exact', 'exact', 'grouped', 'free']);
  assert.ok(cases.every(item => item.conversationMessages.length && item.config.project_common_prompt));
});

test('役柄書式の対ケースは共通条件と履歴を独立して保持する', () => {
  const cases = coreRoleplayFormatCases();
  assert.equal(cases.length, 10);
  assert.equal(new Set(cases.map(item => item.key)).size, cases.length);
  assert.equal(cases[0].goal, cases[1].goal);
  assert.deepEqual(cases[0].conversationMessages, cases[1].conversationMessages);
  assert.notEqual(cases[0].config.project_common_prompt, cases[1].config.project_common_prompt);
  for (const item of cases) {
    const projected = projectCommonPromptConditions({ project: item.config.project_common_prompt,
      session: item.config.session_common_prompt });
    assert.equal(projected.rejected.length, 0);
    assert.ok(projected.conditions.length);
    assert.ok(item.config.roleplay.character && item.config.roleplay.persona);
    assert.ok(item.conversationMessages.length);
  }
});

test('書式採点は台詞と地の文の区切りを検査する', () => {
  const format = { dialogue: ['「', '」'], narration: 'star' };
  assert.equal(checkRoleplayFormat('*桟橋を示す*「こちらです」', format), true);
  assert.equal(checkRoleplayFormat('桟橋を示す「こちらです」', format), false);
  assert.equal(checkRoleplayFormat('*桟橋を示す*「こちらです', format), false);
  assert.equal(checkRoleplayFormat('「こちらです」', format), false);
  assert.equal(checkRoleplayFormat('こちらです', { dialogue: null, narration: 'none' }), true);
});

test('書式解釈の失敗と生成後の失敗を分けて集計する', () => {
  const expected = { dialogue: ['「', '」'], narration: 'star' };
  const format = { dialogue_template: '「{text}」', narration_template: '*{text}*',
    dialogue_policy: 'required', narration_policy: 'required' };
  assert.deepEqual(assessRoleplayStages({ answer: '*示す*「こちら」', style_trace: [{ role: 'format', format }] }, expected),
    { plan: 'match', answer: 'match' });
  assert.deepEqual(assessRoleplayStages({ answer: 'こちら', style_trace: [{ role: 'format', format }] }, expected),
    { plan: 'match', answer: 'mismatch' });
  assert.deepEqual(assessRoleplayStages({ answer: null, style_trace: [] }, expected),
    { plan: 'unavailable', answer: 'missing' });
  assert.deepEqual(assessRoleplayStages({ answer: 'こちら', style_trace: [{ role: 'format', format: {
    ...format, dialogue_template: '{text}',
  } }] }, expected), { plan: 'mismatch', answer: 'mismatch' });
});
