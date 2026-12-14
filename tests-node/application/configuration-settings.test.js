import test from 'node:test';
import assert from 'node:assert/strict';
import { createConfigurationSettings, mergeApplicationConfig } from '../../src/application/configuration-settings.js';

test('保存済み設定が欠けていても初期値を補完し、利用者値は保持する', () => {
  assert.deepEqual(mergeApplicationConfig({ gui: { recent_sessions_max: 5 }, context_compression: { enabled: true, target_tokens: 512 } },
    { gui: { recent_sessions_max: 8 }, context_compression: { enabled: false } }),
  { gui: { recent_sessions_max: 8 }, context_compression: { enabled: false, target_tokens: 512 } });
});

test('旧configの画面設定と連携設定を新しい意味別階層へ移し、既存値を保つ', () => {
  const defaults = { gui: { theme: 'system', font_scale: 100, recent_sessions_max: 5 },
    integrations: { web_search: { enabled: false, endpoint: '', maximum_results: 5 }, mcp_servers: [], openapi_servers: [] } };
  const migrated = mergeApplicationConfig(defaults, { gui_theme: 'dark', gui_font_scale: 120,
    web_search: { enabled: true, endpoint: 'https://search.example.test', maximum_results: 3 },
    mcp_servers: [{ id: 'local' }] });
  assert.deepEqual(migrated.gui, { theme: 'dark', font_scale: 120, recent_sessions_max: 5 });
  assert.equal(migrated.integrations.web_search.enabled, true);
  assert.equal(migrated.integrations.web_search.maximum_results, 3);
  assert.deepEqual(migrated.integrations.mcp_servers, [{ id: 'local' }]);
  assert.equal(Object.hasOwn(migrated, 'gui_theme'), false);
  assert.equal(Object.hasOwn(migrated, 'web_search'), false);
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

test('専用設定画面で保存した値を汎用設定画面の再読込でも返す', async () => {
  let persisted = { gui: { theme: 'system' }, koboldcpp: { server: { port: 5001 } } };
  const defaults = { gui: { theme: 'system' }, koboldcpp: { server: { port: 5001 } }, core_workflow_enabled: true };
  const settings = createConfigurationSettings({ initial: structuredClone(persisted), defaults,
    readCurrent: () => persisted,
    save: async (candidate) => { persisted = structuredClone(candidate); } });

  persisted = { ...persisted, gui: { theme: 'dark' }, koboldcpp: { server: { port: 7070 } } };
  assert.equal(settings.get().gui.theme, 'dark');
  assert.equal(settings.get().koboldcpp.server.port, 7070);
  await settings.set('gui.theme', 'light');
  assert.equal(persisted.gui.theme, 'light');
  assert.equal(persisted.koboldcpp.server.port, 7070);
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
