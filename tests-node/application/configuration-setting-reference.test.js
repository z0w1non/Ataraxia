import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createConfigurationSettingReferenceApplication } from '../../src/application/configuration-setting-reference.js';
import { MODEL_REQUEST_PARAMETER_RULES } from '../../src/domain/model-request-parameters.js';

function collectLeafPaths(value, prefix = '', output = []) {
  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (child && typeof child === 'object' && !Array.isArray(child)) collectLeafPaths(child, path, output);
    else output.push(path);
  }
  return output;
}

const catalog = [
  { path: 'gui.font_scale', label: '会話文字サイズ', purpose: '会話の文字を拡大・縮小します。', keywords: ['文字'],
    constraints: { minimum: 80, maximum: 140, step: 10 }, dependsOn: [], scope: ['global'], appliesAt: 'immediate', editable: true,
    referenceable: true },
  { path: 'koboldcpp.server.api_key', label: 'APIキー', purpose: '接続認証情報', keywords: ['認証'], constraints: {}, dependsOn: [],
    scope: ['global'], appliesAt: 'restart', editable: true, referenceable: false },
];

test('設定を検索できた場合だけ現在値と初期値を読む', async () => {
  let reads = 0;
  const app = createConfigurationSettingReferenceApplication({
    getCatalog: () => catalog,
    getCurrent: () => { reads++; return { gui: { font_scale: 120 }, koboldcpp: { server: { api_key: 'synthetic-secret' } } }; },
    getDefaults: () => { reads++; return { gui: { font_scale: 100 }, koboldcpp: { server: { api_key: 'default-secret' } } }; },
  });

  assert.deepEqual(await app.search('   '), []);
  assert.deepEqual(await app.search('未登録の名前'), []);
  assert.deepEqual(await app.search('APIキー'), []);
  assert.equal(reads, 0);
  const result = await app.search('文字');
  assert.equal(result[0].current, 120);
  assert.equal(result[0].default, 100);
  assert.equal(JSON.stringify(result).includes('secret'), false);
  assert.equal(reads, 2);
});

test('設定参照は入力・limit・カタログの不備を拒否する', async () => {
  const app = createConfigurationSettingReferenceApplication({ getCatalog: () => catalog,
    getCurrent: () => ({}), getDefaults: () => ({}) });
  await assert.rejects(app.search({ value: '文字' }), TypeError);
  await assert.rejects(app.search('x'.repeat(513)), TypeError);
  await assert.rejects(app.search('文字', 21), TypeError);
  const invalid = createConfigurationSettingReferenceApplication({ getCatalog: () => [{ ...catalog[0], path: '__proto__.x' }],
    getCurrent: () => ({}), getDefaults: () => ({}) });
  await assert.rejects(invalid.search('文字'), TypeError);
});

test('日本語・英語の参照定義は同じ安全な設定パスだけを公開する', async () => {
  const catalog = JSON.parse(await readFile(new URL('../../locales/configuration-setting-reference.json', import.meta.url), 'utf8'));
  const defaults = JSON.parse(await readFile(new URL('../../config.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(catalog).sort(), ['English', 'Japanese']);
  const paths = Object.fromEntries(Object.entries(catalog).map(([language, entries]) => [language, entries.map((entry) => entry.path).sort()]));
  assert.deepEqual(paths.English, paths.Japanese);
  assert.equal(new Set(paths.English).size, paths.English.length);
  const hasPath = (path) => path.split('.').reduce((value, part) => value && Object.hasOwn(value, part) ? value[part] : undefined, defaults) !== undefined;
  assert.ok(paths.English.every(hasPath));
  const guiPaths = Object.entries(defaults.gui).flatMap(([key, value]) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.keys(value).map(child => `gui.${key}.${child}`) : [`gui.${key}`]);
  assert.deepEqual(paths.Japanese.filter((path) => path.startsWith('gui.')).sort(), guiPaths.sort());
  const safeGeneralSettings = ['json_retry_limit', 'streaming_enabled', 'workflow_budget.enabled', 'workflow_budget.max_model_calls',
    'workflow_budget.max_generated_tokens', 'workflow_budget.max_elapsed_ms', 'context_compression.enabled',
    'context_compression.trigger_tokens', 'context_compression.target_tokens', 'llm_input_format', 'json_pretty', 'json_indent',
    'interface_language', 'core_workflow_enabled', 'integrations.web_search.enabled', 'integrations.web_search.maximum_results',
    'workflow_settings.max_workflow_roles'];
  assert.ok(safeGeneralSettings.every((path) => paths.Japanese.includes(path)), 'safe scalar application settings should be searchable');
  const safeModelSettings = ['context_size', 'max_tokens', 'temperature', 'top_p', 'top_k', 'presence_penalty',
    'frequency_penalty', 'repetition_penalty', 'seed'].map((name) => `koboldcpp.request_parameters.${name}`)
    .concat('koboldcpp.thinking_enabled');
  assert.ok(safeModelSettings.every((path) => paths.Japanese.includes(path)), 'bounded numeric model settings should be searchable');
  assert.equal(paths.Japanese.some((path) => ['context_compression.role', 'user_output_language', 'integrations.web_search.endpoint',
    'koboldcpp.request_parameters.stop', 'koboldcpp.server.model_id', 'koboldcpp.paths.model_file'].includes(path)), false,
  'free-form, endpoint, model identity, and prompt-like values stay outside search results');
  assert.equal(paths.English.some((path) => /(?:api[_-]?key|password|secret|startup_parameters)/iu.test(path)), false);
  assert.equal(paths.English.some((path) => path === 'koboldcpp.server.api_key' || path === 'koboldcpp.startup_parameters'), false);
  for (const [name, rule] of Object.entries(MODEL_REQUEST_PARAMETER_RULES)) {
    const entry = catalog.Japanese.find((candidate) => candidate.path === `koboldcpp.request_parameters.${name}`);
    assert.ok(entry, `model parameter ${name} should have a localized reference`);
    assert.deepEqual(entry.constraints, { minimum: rule.min, maximum: rule.max, step: rule.step },
      `reference constraints for ${name} should match the Domain contract`);
  }
  assert.deepEqual(catalog.Japanese.find((entry) => entry.path === 'integrations.web_search.maximum_results').constraints,
    { minimum: 1, maximum: 10, step: 1 }, 'Web search count must match its Application contract');
  for (const language of Object.keys(catalog)) {
    const jaConstraints = new Map(catalog.Japanese.map((entry) => [entry.path, JSON.stringify(entry.constraints)]));
    for (const entry of catalog[language]) assert.equal(JSON.stringify(entry.constraints), jaConstraints.get(entry.path),
      `constraints should match Japanese definition for ${entry.path}`);
  }
  const applicationConfigKeys = ['api_type', 'project_name', 'resources_root', 'resources_user', 'json_retry_limit', 'streaming_enabled',
    'workflow_budget', 'context_compression', 'llm_input_format', 'json_pretty', 'json_indent', 'interface_language', 'gui',
    'integrations', 'user_output_language', 'core_workflow_enabled', 'koboldcpp', 'llama_cpp', 'workflow_settings', 'media_resource_policy'];
  const excludedConfigPaths = [
    'api_type', 'project_name', 'resources_root', 'resources_user', 'context_compression.role',
    'integrations.web_search.endpoint', 'integrations.mcp_servers', 'integrations.openapi_servers', 'user_output_language',
    'koboldcpp.server.host', 'koboldcpp.server.port', 'koboldcpp.server.generate_path', 'koboldcpp.server.protocol',
    'koboldcpp.server.model_id', 'koboldcpp.server.token_count_path', 'koboldcpp.server.token_count_request_format',
    'koboldcpp.server.token_count_response_field', 'koboldcpp.server.embedding_model_id', 'koboldcpp.server.embedding_path',
    'koboldcpp.server.input_media_types', 'koboldcpp.paths.install_directory', 'koboldcpp.paths.model_directories',
    'koboldcpp.paths.transcription_model_directories', 'koboldcpp.paths.embedding_model_directories', 'koboldcpp.paths.model_file',
    'koboldcpp.paths.transcription_model_file', 'koboldcpp.paths.embedding_model_file', 'koboldcpp.paths.executable',
    'koboldcpp.startup_parameters', 'koboldcpp.release_tag', 'koboldcpp.sha256', 'koboldcpp.connection_profiles',
    'koboldcpp.active_connection_profile_id', 'koboldcpp.request_parameters.stop',
    'llama_cpp.executable', 'llama_cpp.startup_parameters',
  ];
  const applicationPaths = collectLeafPaths(Object.fromEntries(applicationConfigKeys.map((key) => [key, defaults[key]]))).sort();
  const classifiedPaths = [...paths.Japanese, ...excludedConfigPaths].sort();
  assert.deepEqual(classifiedPaths, applicationPaths,
    'every baseline application configuration leaf must be explicitly referenceable or explicitly excluded');
  for (const entries of Object.values(catalog)) {
    assert.ok(entries.every((entry) => typeof entry.referenceable === 'boolean' && entry.editable === true));
    const privateBackground = entry => ['gui.background_image', 'gui.background_folders'].includes(entry.path)
      || entry.path.startsWith('gui.background_view.');
    assert.ok(entries.filter(privateBackground)
      .every((entry) => entry.referenceable === false));
    assert.ok(entries.filter(entry => !privateBackground(entry))
      .every((entry) => entry.referenceable === true));
  }
});

test('任意文字列やendpointを含む全体設定の値は参照結果へ出さない', async () => {
  const definitions = JSON.parse(await readFile(new URL('../../locales/configuration-setting-reference.json', import.meta.url), 'utf8'));
  let reads = 0;
  const app = createConfigurationSettingReferenceApplication({ getCatalog: () => definitions.Japanese,
    getCurrent: () => { reads++; return { context_compression: { role: 'synthetic-private-role' }, integrations: { web_search: { endpoint: 'https://private.example.test/?key=synthetic-secret' } } }; },
    getDefaults: () => { reads++; return { context_compression: { role: 'default-private-role' }, integrations: { web_search: { endpoint: '' } } }; } });
  const result = await app.search('コンテキスト圧縮');
  assert.ok(result.some((entry) => entry.path === 'context_compression.enabled'));
  assert.equal(JSON.stringify(result).includes('synthetic-private'), false);
  assert.equal(JSON.stringify(result).includes('synthetic-secret'), false);
  assert.equal(reads, 2);
});

test('Web検索の安全な項目を参照してもendpointと認証情報を返さない', async () => {
  const definitions = JSON.parse(await readFile(new URL('../../locales/configuration-setting-reference.json', import.meta.url), 'utf8'));
  const app = createConfigurationSettingReferenceApplication({ getCatalog: () => definitions.Japanese,
    getCurrent: () => ({ integrations: { web_search: { enabled: true, maximum_results: 7,
      endpoint: 'https://private.example.test/search?api_key=synthetic-secret' } } }),
    getDefaults: () => ({ integrations: { web_search: { enabled: false, maximum_results: 5, endpoint: '' } } }) });
  const result = await app.search('Web検索');
  assert.deepEqual(result.map((entry) => entry.path).sort(), ['integrations.web_search.enabled', 'integrations.web_search.maximum_results']);
  assert.equal(result.find((entry) => entry.path.endsWith('.enabled')).current, true);
  assert.equal(result.find((entry) => entry.path.endsWith('.maximum_results')).current, 7);
  assert.equal(JSON.stringify(result).includes('private.example.test'), false);
  assert.equal(JSON.stringify(result).includes('synthetic-secret'), false);
});

test('非公開の設定パスは値を読まず参照結果にも含めない', async () => {
  const definitions = JSON.parse(await readFile(new URL('../../locales/configuration-setting-reference.json', import.meta.url), 'utf8'));
  let reads = 0;
  const app = createConfigurationSettingReferenceApplication({ getCatalog: () => definitions.Japanese,
    getCurrent: () => { reads++; return { gui: { background_image: 'C:/private/wallpaper.png' } }; },
    getDefaults: () => { reads++; return { gui: { background_image: '' } }; } });
  assert.deepEqual(await app.search('背景画像'), []);
  assert.equal(reads, 0);
});
