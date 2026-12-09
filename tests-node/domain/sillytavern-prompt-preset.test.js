import test from 'node:test';
import assert from 'node:assert/strict';
import { convertSillyTavernPromptPreset } from '../../src/domain/sillytavern-prompt-preset.js';

const availableRoleIds = ['researcher', 'reporter'];

test('Prompt Manager presetから互換system promptだけを順序・enabled・role付きで変換する', () => {
  const preset = {
    prompts: [
      { identifier: 'main', name: 'Main', role: 'system', content: 'reserved' },
      { identifier: 'chatHistory', name: 'History', role: 'system', content: 'marker' },
      { identifier: 'task_rules', name: 'Task rules', role: 'system', content: 'Use evidence.' },
      { identifier: 'dated_rules', name: 'Dated rules', system_prompt: true, content: 'For {{project}} on {{date}}.' },
      { identifier: 'other_voice', name: 'Other voice', role: 'assistant', content: 'character prompt' },
      { identifier: 'unsupported', name: 'Unsupported', role: 'system', content: 'Use {{char}}.' },
      { identifier: 'disabled', name: 'Disabled', role: 'system', content: 'Do not activate automatically.' },
    ],
    prompt_order: [
      { character_id: 100000, order: [
        { identifier: 'main', enabled: true }, { identifier: 'chatHistory', enabled: true },
        { identifier: 'task_rules', enabled: true }, { identifier: 'dated_rules', enabled: true },
        { identifier: 'other_voice', enabled: true }, { identifier: 'unsupported', enabled: true },
        { identifier: 'disabled', enabled: false },
      ] },
      { character_id: 42, order: [{ identifier: 'task_rules', enabled: false }] },
    ],
  };
  const converted = convertSillyTavernPromptPreset({ content: JSON.stringify(preset), availableRoleIds });
  assert.deepEqual(converted.components, [
    { id: 'st-task_rules', name: 'Task rules', content: 'Use evidence.', order: 20, enabled: true, roles: availableRoleIds },
    { id: 'st-dated_rules', name: 'Dated rules', content: 'For {{project}} on {{date}}.', order: 30, enabled: true, roles: availableRoleIds },
    { id: 'st-disabled', name: 'Disabled', content: 'Do not activate automatically.', order: 60, enabled: false, roles: availableRoleIds },
  ]);
  assert.deepEqual(converted.ignored_entries, [
    'main (reserved SillyTavern prompt)', 'chatHistory (reserved SillyTavern prompt)',
    'other_voice (non-system role)', 'unsupported (unsupported SillyTavern macro)',
  ]);
});

test('曖昧・重複・不正参照のpresetは拒否し、入力上限を守る', () => {
  const base = { prompts: [], prompt_order: [] };
  assert.throws(() => convertSillyTavernPromptPreset({ content: JSON.stringify(base), availableRoleIds }), { code: 'PROMPT_PRESET_INVALID' });
  assert.throws(() => convertSillyTavernPromptPreset({ content: JSON.stringify({ ...base, prompts: [
    { identifier: 'same' }, { identifier: 'same' },
  ], prompt_order: [{ character_id: 100000, order: [] }] }), availableRoleIds }), { code: 'PROMPT_PRESET_INVALID' });
  assert.throws(() => convertSillyTavernPromptPreset({ content: JSON.stringify({
    prompts: [{ identifier: 'one' }], prompt_order: [
      { character_id: 1, order: [] }, { character_id: 2, order: [] },
    ],
  }), availableRoleIds }), { code: 'PROMPT_PRESET_INVALID' });
  assert.throws(() => convertSillyTavernPromptPreset({ content: JSON.stringify({
    prompts: [{ identifier: 'one' }], prompt_order: [{ character_id: 100000, order: [{ identifier: 'missing', enabled: true }] }],
  }), availableRoleIds }), { code: 'PROMPT_PRESET_INVALID' });
  assert.throws(() => convertSillyTavernPromptPreset({ content: '{}', availableRoleIds, maximumBytes: 1 }), { code: 'PROMPT_PRESET_SIZE_LIMIT' });
});

test('正規化後に衝突する部品IDを決定的に分離し、不正なrole集合を拒否する', () => {
  const content = JSON.stringify({
    prompts: [
      { identifier: 'a/b', name: 'First', role: 'system', content: 'First.' },
      { identifier: 'a\\b', name: 'Second', role: 'system', content: 'Second.' },
    ],
    prompt_order: [{ character_id: 100000, order: [
      { identifier: 'a/b', enabled: true }, { identifier: 'a\\b', enabled: true },
    ] }],
  });
  const result = convertSillyTavernPromptPreset({ content, availableRoleIds });
  assert.deepEqual(result.components.map(({ id }) => id), ['st-a-b', 'st-a-b-02']);
  for (const roleIds of [[], ['researcher', 'RESEARCHER'], ['core']]) {
    assert.throws(() => convertSillyTavernPromptPreset({ content, availableRoleIds: roleIds }), { code: 'PROMPT_PRESET_INVALID' });
  }
});
