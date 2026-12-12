import test from 'node:test';
import assert from 'node:assert/strict';
import { createConfigurationSettings, mergeApplicationConfig } from '../../src/application/configuration-settings.js';

test('保存済み設定が欠けていても初期値を補完し、利用者値は保持する', () => {
  assert.deepEqual(mergeApplicationConfig({ gui: { recent_sessions_max: 5 }, context_compression: { enabled: true, target_tokens: 512 } },
    { gui: { recent_sessions_max: 8 }, context_compression: { enabled: false } }),
  { gui: { recent_sessions_max: 8 }, context_compression: { enabled: false, target_tokens: 512 } });
});

test('設定値を複製して読み取り、単一設定を保存する', async () => {
  let persisted;
  const settings = createConfigurationSettings({
    initial: { gui_theme: 'system', context_compression: { enabled: true, trigger_tokens: 5000 } },
    defaults: { gui_theme: 'system', context_compression: { enabled: true, trigger_tokens: 5000 }, core_workflow_enabled: true },
    save: async (value) => { persisted = value; },
  });
  const changed = await settings.set('context_compression.trigger_tokens', 4200);
  assert.equal(changed.context_compression.trigger_tokens, 4200);
  assert.equal(persisted.context_compression.trigger_tokens, 4200);
  assert.equal(settings.get().context_compression.trigger_tokens, 4200);
});

test('初期化は正本の既定全体とCore初期値を保存する', async () => {
  let persisted;
  const defaults = { gui_theme: 'system', context_compression: { enabled: true, trigger_tokens: 5000 }, core_workflow_enabled: true };
  const settings = createConfigurationSettings({ initial: { gui_theme: 'dark' }, defaults, save: async (value) => { persisted = value; } });
  const restored = await settings.reset();
  assert.deepEqual(restored, defaults);
  assert.deepEqual(persisted, defaults);
  assert.notEqual(restored, defaults);
});

test('不明なキーや型不一致を保存前に拒否する', async () => {
  let writes = 0;
  const settings = createConfigurationSettings({ initial: { gui_theme: 'system', mcp_servers: [] }, defaults: { gui_theme: 'system', mcp_servers: [] },
    save: async () => { writes += 1; } });
  await assert.rejects(settings.set('unknown', true), /unsupported/u);
  await assert.rejects(settings.set('gui_theme', 1), /invalid/u);
  await assert.rejects(settings.set('mcp_servers', []), /dedicated settings editor/u);
  assert.equal(writes, 0);
});
