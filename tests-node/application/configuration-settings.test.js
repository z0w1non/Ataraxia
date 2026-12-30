import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isValidLlamaCppStartupParameters } from '../../src/domain/llama-cpp-startup-parameters.js';

test('複数設定は全項目を検証して一度だけ保存し、失敗時は変更しない', async () => {
  const defaults = { context_compression: { trigger_tokens: 100, target_tokens: 50 } };
  const saves = [];
  const settings = createConfigurationSettings({ initial: defaults, defaults, save: async value => saves.push(value) });
  await assert.rejects(settings.setMany([{ path: 'context_compression.trigger_tokens', value: 200 },
    { path: 'context_compression.target_tokens', value: 0 }]));
  await assert.rejects(settings.setMany([{ path: 'context_compression.target_tokens', value: 60 },
    { path: 'context_compression.target_tokens', value: 70 }]));
  assert.equal(saves.length, 0);
  assert.deepEqual(settings.get(), defaults);
  await settings.setMany([{ path: 'context_compression.trigger_tokens', value: 200 },
    { path: 'context_compression.target_tokens', value: 80 }]);
  assert.equal(saves.length, 1);
  assert.deepEqual(settings.get().context_compression, { trigger_tokens: 200, target_tokens: 80 });
});

test('llama.cpp実行設定の初期化は自動ビルドと引数の自動調整を復元する', async () => {
  const defaults = JSON.parse(await readFile(new URL('../../config.json', import.meta.url), 'utf8'));
  const initial = structuredClone(defaults);
  initial.llama_cpp = { build: 'vulkan', executable: 'custom.exe', startup_parameters: [{ name: 'threads', value: 4 }] };
  const settings = createConfigurationSettings({ initial, defaults, save: async () => {} });
  await settings.resetBackendExecution('llama-cpp');
  const parameters = settings.get().llama_cpp.startup_parameters;
  assert.deepEqual(parameters, []);
  assert.equal(isValidLlamaCppStartupParameters(parameters), true);
  assert.equal(settings.get().llama_cpp.build, 'auto');
  assert.deepEqual(settings.get().connection_profiles, initial.connection_profiles);
});

test('Core生成方針は対応する値だけを保存する', async () => {
  const defaults = { core_generation_policy: 'structured' };
  const settings = createConfigurationSettings({ initial: defaults, defaults, save: async () => {} });
  await settings.set('core_generation_policy', 'configured');
  await assert.rejects(settings.set('core_generation_policy', 'unknown'));
  assert.equal(settings.get().core_generation_policy, 'configured');
});

test('既定プロジェクト参照の改名は最新設定を保ち、無関係な設定を書き込まない', async () => {
  const saves = [];
  const settings = createConfigurationSettings({ initial: { project_name: 'Alpha', gui: { theme: 'dark' } },
    defaults: { project_name: 'Alpha', gui: { theme: 'system' } }, save: async (value) => saves.push(value) });
  await settings.set('gui.theme', 'light');
  await settings.renameProjectReference('alpha', 'Beta');
  assert.deepEqual(settings.get(), { project_name: 'Beta', gui: { theme: 'light' } });
  await settings.renameProjectReference('Other', 'Next');
  assert.equal(saves.length, 2);
  await assert.rejects(settings.renameProjectReference('Beta', '../unsafe'), TypeError);
  assert.equal(saves.length, 2);
});
import { createConfigurationSettings, mergeApplicationConfig } from '../../src/application/configuration-settings.js';

test('実行設定の初期化は対象バックエンドだけを一度で保存する', async () => {
  const defaults = {
    koboldcpp: { paths: { install_directory: 'runtime/koboldcpp', executable: 'runtime/koboldcpp/koboldcpp.exe', model_file: 'default.gguf' }, startup_parameters: [{ name: 'threads', value: 0 }] },
    llama_cpp: { build: 'cpu', executable: '', startup_parameters: [] },
  };
  const initial = structuredClone(defaults);
  initial.koboldcpp.paths.model_file = 'selected.gguf';
  initial.koboldcpp.paths.executable = 'custom.exe';
  initial.koboldcpp.startup_parameters = [{ name: 'threads', value: 4 }];
  initial.llama_cpp = { build: 'vulkan', executable: 'custom-llama.exe', startup_parameters: [{ name: 'threads', value: 4 }] };
  const saves = [];
  const settings = createConfigurationSettings({ initial, defaults, save: async value => saves.push(value) });
  await assert.rejects(settings.resetBackendExecution('unknown'));
  await settings.resetBackendExecution('koboldcpp');
  assert.equal(saves.length, 1);
  assert.equal(settings.get().koboldcpp.paths.model_file, 'selected.gguf');
  assert.deepEqual(settings.get().llama_cpp, initial.llama_cpp);
  assert.deepEqual(settings.get().koboldcpp.startup_parameters, defaults.koboldcpp.startup_parameters);
  await settings.resetBackendExecution('llama-cpp');
  assert.deepEqual(settings.get().llama_cpp, defaults.llama_cpp);
  assert.equal(saves.length, 2);
});

test('生成表示の設定は範囲と刻みを検証して保存する', async () => {
  const defaults = { gui: { stream_fade_enabled: true, stream_interval_ms: 20, stream_fade_ms: 120 } };
  const saves = [];
  const settings = createConfigurationSettings({ initial: defaults, defaults, save: async (value) => saves.push(value) });
  await settings.set('gui.stream_interval_ms', 25);
  await settings.set('gui.stream_fade_ms', 150);
  await assert.rejects(settings.set('gui.stream_interval_ms', 11));
  await assert.rejects(settings.set('gui.stream_fade_ms', 501));
  assert.equal(saves.length, 2);
  const reloaded = createConfigurationSettings({ initial: structuredClone(saves.at(-1)), defaults,
    save: async () => { throw new Error('Unexpected write on reload.'); } });
  assert.deepEqual(reloaded.get().gui, { stream_fade_enabled: true, stream_interval_ms: 25, stream_fade_ms: 150 });
});

test('公開範囲を広げるKoboldCpp起動引数は保存しない', async () => {
  const initial = { koboldcpp: { startup_parameters: [] } };
  let saves = 0;
  const settings = createConfigurationSettings({ initial, defaults: initial, save: async () => { saves++; } });
  for (const name of ['ROUTERMODE', 'autoswapmode', 'rpcmode']) {
    await assert.rejects(settings.set('koboldcpp.startup_parameters', [{ name, value: 'host' }]));
  }
  assert.equal(saves, 0);
});

test('モデル設定の汎用保存は自動seedと負のペナルティを許可し、範囲外を保存しない', async () => {
  const initial = { koboldcpp: { request_parameters: { seed: 42, presence_penalty: 0, frequency_penalty: 0 } } };
  const saves = [];
  const settings = createConfigurationSettings({ initial, defaults: initial, save: async (value) => saves.push(value) });
  await settings.set('koboldcpp.request_parameters.seed', -1);
  await settings.set('koboldcpp.request_parameters.presence_penalty', -1.5);
  await settings.set('koboldcpp.request_parameters.frequency_penalty', -2);
  await assert.rejects(settings.set('koboldcpp.request_parameters.seed', -2));
  await assert.rejects(settings.set('koboldcpp.request_parameters.presence_penalty', -2.01));
  await assert.rejects(settings.set('koboldcpp.request_parameters.frequency_penalty', NaN));
  assert.equal(saves.length, 3);
  assert.deepEqual(settings.get().koboldcpp.request_parameters, { seed: -1, presence_penalty: -1.5, frequency_penalty: -2 });
});

test('同時設定更新と初期化は受付順に保存し失敗後も後続を実行する', async () => {
  const defaults = { core_workflow_enabled: true, json_retry_limit: 3 };
  let persisted = structuredClone(defaults);
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let writes = 0;
  const settings = createConfigurationSettings({ initial: persisted, defaults, readCurrent: () => persisted,
    save: async (candidate) => { if (++writes === 1) await gate; persisted = structuredClone(candidate); } });
  const first = settings.set('core_workflow_enabled', false);
  const second = settings.set('json_retry_limit', 7);
  release();
  await Promise.all([first, second]);
  assert.deepEqual(persisted, { core_workflow_enabled: false, json_retry_limit: 7 });
  await Promise.all([settings.reset(), settings.set('json_retry_limit', 9)]);
  assert.deepEqual(persisted, { core_workflow_enabled: true, json_retry_limit: 9 });
  const failing = createConfigurationSettings({ initial: persisted, defaults, readCurrent: () => persisted,
    save: async (candidate) => { if (candidate.json_retry_limit === 11) throw new Error('disk failure'); persisted = structuredClone(candidate); } });
  const failed = failing.set('json_retry_limit', 11);
  const next = failing.set('core_workflow_enabled', false);
  await assert.rejects(failed, /disk failure/u);
  await next;
  assert.deepEqual(persisted, { core_workflow_enabled: false, json_retry_limit: 9 });
});

test('専用設定の更新も汎用設定と同じ保存順を使い不正な変換は保存しない', async () => {
  let persisted = { core_workflow_enabled: true, gui: { theme: 'system' } };
  let writes = 0;
  const settings = createConfigurationSettings({ initial: persisted, defaults: persisted, readCurrent: () => persisted,
    save: async (candidate) => { writes++; await Promise.resolve(); persisted = structuredClone(candidate); } });
  await Promise.all([settings.update((current) => ({ ...current, gui: { theme: 'dark' } })),
    settings.set('core_workflow_enabled', false)]);
  assert.deepEqual(persisted, { core_workflow_enabled: false, gui: { theme: 'dark' } });
  await assert.rejects(settings.update(() => null), /object/u);
  assert.equal(writes, 2);
  assert.deepEqual(settings.get(), persisted);
});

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

test('KoboldCpp startup_parametersだけは専用JSON設定として構造検証後に更新できる', async () => {
  let persisted = { koboldcpp: { startup_parameters: [{ name: 'threads', value: 4 }], request_parameters: {} },
    integrations: { mcp_servers: [] } };
  const settings = createConfigurationSettings({ initial: structuredClone(persisted), defaults: structuredClone(persisted),
    readCurrent: () => persisted, save: async (candidate) => { persisted = structuredClone(candidate); } });

  const updated = await settings.set('koboldcpp.startup_parameters', [
    { name: 'threads', value: 8 }, { name: 'usemlock', value: true },
  ]);
  assert.deepEqual(updated.koboldcpp.startup_parameters, [
    { name: 'threads', value: 8 }, { name: 'usemlock', value: true },
  ]);
  await assert.rejects(settings.set('koboldcpp.startup_parameters', [{ name: 'bad flag', value: 1 }]), /invalid/u);
  await assert.rejects(settings.set('integrations.mcp_servers', []), /dedicated settings editor/u);
});

test('最近のセッション表示数は画面と同じ0から100の整数だけを保存する', async () => {
  let persisted = { gui: { recent_sessions_max: 10 } };
  let writes = 0;
  const settings = createConfigurationSettings({ initial: persisted, defaults: persisted,
    readCurrent: () => persisted, save: async (value) => { writes++; persisted = structuredClone(value); } });
  for (const value of [-1, 101, 1.5, null, '10', NaN]) {
    await assert.rejects(settings.set('gui.recent_sessions_max', value), /invalid/u);
  }
  assert.equal(writes, 0);
  assert.equal(persisted.gui.recent_sessions_max, 10);
  for (const value of [0, 100]) {
    await settings.set('gui.recent_sessions_max', value);
    assert.equal(persisted.gui.recent_sessions_max, value);
  }
  assert.equal(writes, 2);
});

test('設定確認用の初期値は許可された項目だけを複製して返す', () => {
  const defaults = { gui: { recent_sessions_max: 10 }, koboldcpp: { startup_parameters: [] }, agent_harness: { secret: 'hidden' } };
  const settings = createConfigurationSettings({ initial: defaults, defaults, save: async () => {} });
  assert.equal(settings.getDefault('gui.recent_sessions_max'), 10);
  const parameters = settings.getDefault('koboldcpp.startup_parameters');
  parameters.push({ name: 'synthetic' });
  assert.deepEqual(settings.getDefault('koboldcpp.startup_parameters'), []);
  assert.throws(() => settings.getDefault('agent_harness.secret'));
  assert.throws(() => settings.getDefault('__proto__'));
});


test('管理モデル保存先は絶対パスと件数を検証して保存する', async () => {
  const defaults = { media_model_directories: [] };
  const settings = createConfigurationSettings({ initial: defaults, defaults, save: async () => {} });
  await settings.set('media_model_directories', ['C:\\models']);
  for (const value of [['relative'], ['C:\\..\\other'], ['C:\\a', 'c:\\a'], Array(8).fill('C:\\x'), 'bad']) {
    await assert.rejects(settings.set('media_model_directories', value));
  }
});

test('メディアモデル探索先は管理保存先と独立して検証する', async () => {
  const defaults = { media_model_directories: [], media_model_search_directories: [] };
  const settings = createConfigurationSettings({ initial: defaults, defaults, save: async () => {} });
  await settings.set('media_model_search_directories', ['C:\\models']);
  assert.deepEqual(settings.get().media_model_directories, []);
  await assert.rejects(settings.set('media_model_search_directories', ['relative']));
});
