import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateKoboldCppConfig } from '../../src/application/koboldcpp-config-migration.js';

const defaults = {
  api_type: 'koboldcpp',
  project_name: 'Ataraxia',
  koboldcpp: { server: { host: '127.0.0.1', port: 5001 }, paths: { model_directory: 'models', model_file: '' }, startup_parameters: [] },
};

test('旧モデル設定をconfigへ移し、既定値・他の設定を保持して旧pathキーを除く', () => {
  const saved = { project_name: 'Personal', koboldcpp_settings_path: 'koboldcpp-settings.json' };
  const legacy = { server: { port: 6100 }, paths: { model_file: 'local.gguf' }, startup_parameters: [{ name: 'threads', value: 4 }] };
  const migrated = migrateKoboldCppConfig({ defaults, savedConfiguration: saved, legacySettings: legacy });
  assert.deepEqual(migrated.configuration, {
    api_type: 'koboldcpp', project_name: 'Personal',
    koboldcpp: { server: { host: '127.0.0.1', port: 6100 }, paths: { model_directory: 'models', model_file: 'local.gguf' },
      startup_parameters: [{ name: 'threads', value: 4 }] },
  });
  assert.equal(migrated.importedLegacySettings, true);
  assert.equal(migrated.removedLegacyPath, 'koboldcpp-settings.json');
});

test('config内の新設定は旧モデル設定より優先し、移行を繰り返さない', () => {
  const current = { koboldcpp: { server: { port: 6200 } } };
  const result = migrateKoboldCppConfig({ defaults, savedConfiguration: current,
    legacySettings: { server: { port: 6300 } } });
  assert.equal(result.configuration.koboldcpp.server.port, 6200);
  assert.equal(result.importedLegacySettings, false);
  assert.equal(result.needsPersist, false);
});

test('旧settingsがなくても既定configを返し、入力を破壊しない', () => {
  const saved = { project_name: 'Personal' };
  const result = migrateKoboldCppConfig({ defaults, savedConfiguration: saved });
  assert.equal(result.configuration.koboldcpp.server.port, 5001);
  assert.equal(result.needsPersist, false);
  assert.deepEqual(saved, { project_name: 'Personal' });
});

test('旧GUI・連携キーを保存形式から除き、新階層へ移行を永続化対象にする', () => {
  const saved = { gui_theme: 'dark', web_search: { enabled: true, endpoint: 'https://search.example.test', maximum_results: 2 },
    mcp_servers: [{ id: 'local' }] };
  const result = migrateKoboldCppConfig({ defaults, savedConfiguration: saved });
  assert.equal(result.needsPersist, true);
  assert.equal(result.configuration.gui.theme, 'dark');
  assert.equal(result.configuration.integrations.web_search.enabled, true);
  assert.deepEqual(result.configuration.integrations.mcp_servers, [{ id: 'local' }]);
  assert.equal(Object.hasOwn(result.configuration, 'gui_theme'), false);
  assert.equal(Object.hasOwn(result.configuration, 'web_search'), false);
  assert.equal(Object.hasOwn(result.configuration, 'mcp_servers'), false);
});

test('値が不正な旧pathキーもconfigから除去して永続化対象にする', () => {
  const result = migrateKoboldCppConfig({ defaults, savedConfiguration: { koboldcpp_settings_path: null } });
  assert.equal(Object.hasOwn(result.configuration, 'koboldcpp_settings_path'), false);
  assert.equal(result.needsPersist, true);
});
