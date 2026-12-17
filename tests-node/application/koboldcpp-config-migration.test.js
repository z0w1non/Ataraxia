import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateKoboldCppConfig } from '../../src/application/koboldcpp-config-migration.js';
import { createModelParameterPresetApplication } from '../../src/application/model-parameter-preset-application.js';
import { validateModelRequestParameters } from '../../src/domain/model-request-parameters.js';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';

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

test('旧KoboldCppの個人プリセットをconfigから分離して移行候補として返す', () => {
  const legacy = {
    server: { port: 6100 },
    request_parameters: { context_size: 8192, max_tokens: 1024, temperature: 0.3 },
    parameter_presets: [{ id: 'old-creative', name: 'Old Creative', origin: 'user',
      request_parameters: { context_size: 8192, max_tokens: 1024, temperature: 0.3 } }],
    active_parameter_preset_id: 'old-creative',
  };
  const result = migrateKoboldCppConfig({ defaults: { ...defaults,
    koboldcpp: { ...defaults.koboldcpp, request_parameters: { context_size: 8192, max_tokens: 2048, temperature: 1 } } },
  savedConfiguration: {}, legacySettings: legacy });
  assert.deepEqual(result.legacyModelParameterPresetData, {
    presets: legacy.parameter_presets,
    active_preset_id: 'old-creative',
  });
  assert.equal(Object.hasOwn(result.configuration.koboldcpp, 'parameter_presets'), false);
  assert.equal(Object.hasOwn(result.configuration.koboldcpp, 'active_parameter_preset_id'), false);
  assert.deepEqual(result.configuration.koboldcpp.request_parameters, legacy.request_parameters);
  assert.equal(result.needsPersist, true);
});

test('旧KoboldCpp importからuser storageへのプリセット移行を一続きで確認する', async () => {
  const legacyParameters = { context_size: 8192, max_tokens: 1024, temperature: 0.3 };
  const migratedConfig = migrateKoboldCppConfig({
    defaults: { ...defaults, koboldcpp: { ...defaults.koboldcpp, request_parameters: { context_size: 8192, max_tokens: 2048, temperature: 0.7 } } },
    savedConfiguration: {},
    legacySettings: {
      request_parameters: legacyParameters,
      parameter_presets: [{ id: 'old-creative', name: 'Old Creative', origin: 'user', request_parameters: legacyParameters }],
      active_parameter_preset_id: 'old-creative',
    },
  });
  const persisted = [];
  const application = createModelParameterPresetApplication({
    settings: migratedConfig.configuration.koboldcpp,
    builtIns: [{ id: 'builtin:default', name: 'Default', request_parameters: { context_size: 8192, temperature: 0.7 } }],
    userData: { schema_version: 1, active_preset_id: '', presets: [], overrides: [] },
    legacyPresetData: migratedConfig.legacyModelParameterPresetData,
    validateParameters: validateModelRequestParameters,
    saveUserData: async (data) => persisted.push(structuredClone(data)),
    saveSettings: async () => undefined,
    createId: () => 'unused', createReviewId: () => 'unused', hashText: hashUtf8Sha256,
  });
  await application.ready();
  assert.deepEqual(application.getCatalog().presets.find(({ id }) => id === 'old-creative'), {
    id: 'old-creative', name: 'Old Creative', request_parameters: legacyParameters, origin: 'user',
  });
  assert.equal(application.getCatalog().active_preset_id, 'old-creative');
  assert.deepEqual(persisted[0].presets, [{ id: 'old-creative', name: 'Old Creative', request_parameters: legacyParameters }]);
  assert.equal(Object.hasOwn(migratedConfig.configuration.koboldcpp, 'parameter_presets'), false);
  assert.equal(Object.hasOwn(migratedConfig.configuration.koboldcpp, 'active_parameter_preset_id'), false);
});

test('値が不正な旧pathキーもconfigから除去して永続化対象にする', () => {
  const result = migrateKoboldCppConfig({ defaults, savedConfiguration: { koboldcpp_settings_path: null } });
  assert.equal(Object.hasOwn(result.configuration, 'koboldcpp_settings_path'), false);
  assert.equal(result.needsPersist, true);
});
