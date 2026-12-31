import test from 'node:test';
import { resolveEmbeddingProfile } from '../../src/domain/default-connection-profiles.js';

test('使用中の接続だけから埋め込み設定を解決する', () => {
  const profiles = [
    { id: 'llama-default', local_backend: 'llama-cpp', embedding_model_id: '' },
    { id: 'local-default', local_backend: 'unconfigured', protocol: 'koboldcpp', embedding_model_id: 'synthetic.gguf' },
  ];
  assert.equal(resolveEmbeddingProfile(profiles, 'llama-default'), null);
  profiles[0].embedding_model_id = 'llama-embedding.gguf';
  assert.equal(resolveEmbeddingProfile(profiles, 'llama-default'), profiles[0]);
  assert.equal(profiles[0].local_backend, 'llama-cpp');
});
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { includeMissingBackendProfiles } from '../../src/domain/default-connection-profiles.js';
const defaultConnectionProfiles = JSON.parse(readFileSync(new URL('../../config.json', import.meta.url), 'utf8')).koboldcpp.connection_profiles;

test('配布既定値は両接続プリセットを用意し実行管理とモデルを未設定にする', () => {
  const config = JSON.parse(readFileSync(new URL('../../config.json', import.meta.url), 'utf8'));
  assert.equal(config.koboldcpp.active_connection_profile_id, defaultConnectionProfiles[0].id);
  assert.equal(defaultConnectionProfiles[0].token_count_request_format, 'llama-cpp');
  assert.ok(defaultConnectionProfiles.every(profile => profile.local_backend === 'unconfigured'));
  assert.equal(config.koboldcpp.paths.model_file, '');
});

test('不足するバックエンドの既定プロファイルだけを補い既存設定を保持する', () => {
  const custom = { ...structuredClone(defaultConnectionProfiles.find(profile => profile.id === 'local-default')), port: 5100 };
  const result = includeMissingBackendProfiles({ connection_profiles: [custom], active_connection_profile_id: custom.id }, defaultConnectionProfiles);
  assert.deepEqual(result.connection_profiles[0], custom);
  assert.equal(result.connection_profiles[1].token_count_request_format, 'llama-cpp');
  assert.equal(result.active_connection_profile_id, custom.id);
  assert.deepEqual(includeMissingBackendProfiles(result, defaultConnectionProfiles), result);
});
import os from 'node:os';
import path from 'node:path';

test('標準探索先は登録なしで選択でき、設定へ重複保存せず除外できない', async () => {
  const standard = path.join(os.tmpdir(), 'synthetic-standard');
  const extra = path.join(os.tmpdir(), 'synthetic-extra');
  const saves = [];
  const app = createModelSettingsApplication({
    settings: { ...structuredClone(settings), paths: { model_directories: [extra], transcription_model_directories: [], embedding_model_directories: [], model_file: '' } },
    pathApi: path, getStandardModelDirectory: () => standard, createId: () => 'unused',
    resolveCompletionConfig: candidate => createModelCompletionConfig({}, candidate),
    listModelFiles: async directory => [{ name: 'model.gguf', path: path.join(directory, 'model.gguf') }],
    inspectModelFile: async () => ({ regularFile: true }), saveSettings: async value => saves.push(value)
  });
  assert.deepEqual(app.getSettings().model_directories, [standard, extra]);
  await app.selectInstalledModelFile('main', path.join(standard, 'model.gguf'));
  assert.deepEqual(saves[0].paths.model_directories, [extra]);
  await assert.rejects(app.removeModelDirectory('main', standard));
  await app.removeModelDirectory('main', extra);
  assert.equal(app.getSettings().model_file, path.join(standard, 'model.gguf'));
});

test('manages independent model search directories without deleting files or crossing kinds', async () => {
  const main = path.join(os.tmpdir(), 'synthetic-main');
  const extra = path.join(os.tmpdir(), 'synthetic-extra');
  const embedding = path.join(os.tmpdir(), 'synthetic-embedding');
  const saves = [];
  const listed = [];
  const app = createModelSettingsApplication({
    settings: { ...structuredClone(settings), paths: { model_directories: [main],
      transcription_model_directories: [], embedding_model_directories: [embedding], model_file: '' } },
    pathApi: path, createId: () => 'unused', resolveCompletionConfig: (candidate) => createModelCompletionConfig({}, candidate),
    chooseModelDirectory: async () => extra,
    inspectModelDirectory: async () => ({ directory: true }),
    inspectModelFile: async () => ({ regularFile: true }),
    listModelFiles: async (directory) => { listed.push(directory); return [{ name: 'model.gguf', path: path.join(directory, 'model.gguf') }]; },
    saveSettings: async (candidate) => saves.push(candidate),
  });
  await app.addModelDirectory('main');
  assert.deepEqual(app.getSettings().model_directories, [main, extra]);
  assert.deepEqual(app.getSettings().embedding_model_directories, [embedding]);
  const inventory = await app.listInstalledModelFiles('main');
  assert.deepEqual(listed, [main, extra]);
  await app.selectInstalledModelFile('main', path.join(extra, 'model.gguf'));
  assert.equal(saves.at(-1).paths.model_file, path.join(extra, 'model.gguf'));
  await app.removeModelDirectory('main', extra);
  assert.deepEqual(app.getSettings().model_directories, [main]);
  assert.equal(app.getSettings().model_file, '');
  assert.deepEqual(app.getSettings().embedding_model_directories, [embedding]);
  assert.equal(inventory.length, 2);
  await assert.rejects(app.removeModelDirectory('embedding', main), /directory/u);
});
import { fileURLToPath } from 'node:url';
import { createModelSettingsApplication } from '../../src/application/model-settings-application.js';
import { createModelCompletionConfig } from '../../src/platform/model-completion-config.js';

const settings = {
  thinking_enabled: true,
  connection_profiles: [
    { id: 'local-a', local_backend: 'koboldcpp', name: 'Local A', host: '127.0.0.1', port: 5001,
      protocol: 'koboldcpp', generate_path: '/v1/chat/completions', model_id: 'model-a',
      token_count_path: '/api/extra/tokencount', token_count_request_format: 'messages',
      token_count_response_field: 'value' },
    { id: 'local-b', local_backend: 'external', name: 'Local B', host: 'localhost', port: 5002,
      protocol: 'openai-chat-completions', generate_path: '/v1/chat/completions', model_id: 'model-b',
      token_count_path: '/tokenize', token_count_request_format: 'messages', token_count_response_field: 'count' },
  ],
  active_connection_profile_id: 'local-a',
  request_parameters: { max_tokens: 512, temperature: 0.4 },
};

function makeApp({ initial = settings, save = async () => undefined, onEmbeddingProfileChanged, beforeBackendChange } = {}) {
  const saves = [];
  let id = 0;
  const application = createModelSettingsApplication({
    settings: structuredClone(initial),
    defaultConnectionProfiles,
    pathApi: path,
    createId: () => `created-${++id}`,
    onEmbeddingProfileChanged,
    beforeBackendChange,
    resolveCompletionConfig: (candidate) => createModelCompletionConfig({ json_retry_limit: 2 }, candidate),
    saveSettings: async (candidate) => { saves.push(structuredClone(candidate)); await save(candidate); },
  });
  return { application, saves };
}

test('未設定の接続は生成せず、明示選択と初期化で管理環境を切り替える', async () => {
  const initial = { ...structuredClone(settings), connection_profiles: structuredClone(defaultConnectionProfiles),
    active_connection_profile_id: 'llama-default' };
  const transitions = [];
  const { application } = makeApp({ initial, beforeBackendChange: async change => transitions.push(change) });
  assert.throws(() => application.getCompletionConfig(), { code: 'MODEL_CONNECTION_UNCONFIGURED' });
  await application.configureLocalBackend('koboldcpp', 'local-default');
  assert.equal(application.getActiveProfile().local_backend, 'koboldcpp');
  assert.equal(application.getCompletionConfig().protocol, 'koboldcpp');
  await assert.rejects(application.configureLocalBackend('llama-cpp', 'local-default'), /does not match/u);
  await application.resetProfiles();
  assert.throws(() => application.getCompletionConfig(), { code: 'MODEL_CONNECTION_UNCONFIGURED' });
  assert.deepEqual(transitions, [{ previous: null, next: 'koboldcpp' }, { previous: 'koboldcpp', next: null }]);
});

test('管理種別のない接続を拒否し、外部接続と不整合を区別する', async () => {
  const initial = structuredClone(settings);
  initial.connection_profiles[1].local_backend = 'llama-cpp'; initial.connection_profiles[1].host = '127.0.0.1';
  initial.connection_profiles[1].local_backend = 'llama-cpp'; initial.connection_profiles[1].host = '127.0.0.1';
  initial.connection_profiles[1].local_backend = 'llama-cpp';
  initial.connection_profiles[1].token_count_request_format = 'llama-cpp';
  initial.connection_profiles[1].token_count_response_field = 'tokens';
  delete initial.connection_profiles[1].local_backend;
  assert.throws(() => makeApp({ initial }).application.getSettings(), /backend/u);
  initial.connection_profiles[1].local_backend = 'external';
  assert.equal(makeApp({ initial }).application.getSettings().connection_profiles[1].local_backend, 'external');
  initial.connection_profiles[1].local_backend = 'koboldcpp';
  assert.throws(() => makeApp({ initial }), /local backend/u);
});

test('接続プロファイル群の初期化は追加・変更を除き既定の一覧と選択へ戻す', async () => {
  const initial = { ...structuredClone(settings), connection_profiles: structuredClone(defaultConnectionProfiles),
    active_connection_profile_id: defaultConnectionProfiles[1].id };
  initial.connection_profiles[1].port = 9000;
  initial.connection_profiles.push({ ...structuredClone(defaultConnectionProfiles[0]), id: 'custom-profile', name: 'Custom' });
  const { application, saves } = makeApp({ initial });
  await application.resetProfiles();
  assert.deepEqual(application.getSettings().connection_profiles, defaultConnectionProfiles);
  assert.equal(application.getSettings().active_connection_profile_id, defaultConnectionProfiles[0].id);
  assert.equal(application.getSettings().thinking_enabled, initial.thinking_enabled);
  assert.equal(saves.length, 1);
});

test('接続プロファイル群の初期化で停止または保存に失敗した場合は元の一覧を維持する', async () => {
  const initial = { ...structuredClone(settings), connection_profiles: structuredClone(defaultConnectionProfiles),
    active_connection_profile_id: defaultConnectionProfiles[1].id };
  initial.connection_profiles[1].port = 9000;
  initial.connection_profiles[1].local_backend = 'koboldcpp';
  const { application } = makeApp({ initial, beforeBackendChange: async () => { throw new Error('stop failed'); } });
  const before = application.getSettings();
  await assert.rejects(application.resetProfiles(), /stop failed/u);
  assert.deepEqual(application.getSettings(), before);
  const failedSave = makeApp({ initial, save: async () => { throw new Error('save failed'); } }).application;
  const beforeSave = failedSave.getSettings();
  await assert.rejects(failedSave.resetProfiles(), /save failed/u);
  assert.deepEqual(failedSave.getSettings(), beforeSave);
});

test('バックエンド変更は停止完了後に保存し、停止失敗時は選択を維持する', async () => {
  const initial = structuredClone(settings);
  initial.connection_profiles[1].local_backend = 'llama-cpp';
  initial.connection_profiles[1].host = '127.0.0.1';
  initial.connection_profiles[1].local_backend = 'llama-cpp';
  initial.connection_profiles[1].host = '127.0.0.1';
  initial.connection_profiles[1].token_count_request_format = 'llama-cpp';
  initial.connection_profiles[1].token_count_response_field = 'tokens';
  const events = [];
  let fail = true;
  const { application, saves } = makeApp({ initial,
    beforeBackendChange: async change => {
      events.push(change);
      if (fail) throw new Error('stop failed');
    },
    save: async () => { events.push('save'); },
  });
  await assert.rejects(application.selectConnectionProfile('local-b'), /stop failed/u);
  assert.equal(application.getSettings().active_connection_profile_id, 'local-a');
  assert.equal(saves.length, 0);
  fail = false;
  await application.selectConnectionProfile('local-b');
  assert.deepEqual(events, [
    { previous: 'koboldcpp', next: 'llama-cpp' },
    { previous: 'koboldcpp', next: 'llama-cpp' }, 'save',
  ]);
  await application.selectConnectionProfile('local-b');
  assert.equal(events.filter(event => event !== 'save').length, 2);
});

test('登録済み接続だけを選択し他の設定と生成条件を保持する', async () => {
  const { application, saves } = makeApp();
  await assert.rejects(application.selectConnectionProfile('missing'), /does not exist/u);
  assert.equal(saves.length, 0);
  await application.selectConnectionProfile('local-b');
  assert.equal(application.getSettings().active_connection_profile_id, 'local-b');
  assert.deepEqual(saves[0].request_parameters, settings.request_parameters);
  assert.deepEqual(saves[0].connection_profiles, settings.connection_profiles);
});

test('探索先追加時に絶対パスの選択先を維持する', async () => {
  const first = path.join(os.tmpdir(), 'synthetic-first');
  const second = path.join(os.tmpdir(), 'synthetic-second');
  const app = createModelSettingsApplication({
    settings: { ...structuredClone(settings), paths: { model_directories: [first], model_file: path.join(first, 'main.gguf') } },
    pathApi: path, createId: () => 'unused', resolveCompletionConfig: (candidate) => createModelCompletionConfig({}, candidate),
    chooseModelDirectory: async () => second, inspectModelDirectory: async () => ({ directory: true }),
    saveSettings: async () => {},
  });
  await app.addModelDirectory('main');
  assert.equal(app.getSettings().model_file, path.join(first, 'main.gguf'));
  assert.deepEqual(app.getSettings().model_directories, [first, second]);
});

test('llama.cpp profile is persisted only with its matching tokenizer contract', async () => {
  const { application, saves } = makeApp();
  const profile = { local_backend: 'llama-cpp', name: 'llama.cpp', host: '127.0.0.1', port: 8080, protocol: 'openai-chat-completions',
    model_id: 'local', generate_path: '/v1/chat/completions', token_count_path: '/tokenize',
    token_count_request_format: 'llama-cpp', token_count_response_field: 'tokens' };
  await assert.rejects(application.createProfile({ ...profile, token_count_path: '/wrong' }));
  assert.equal(saves.length, 0);
  const saved = await application.createProfile(profile);
  assert.equal(saved.connection_profiles.at(-1).token_count_request_format, 'llama-cpp');
  assert.equal(saves.length, 1);
});

test('埋め込み変更は保存と current 更新後だけ通知する', async () => {
  const events = [];
  let fail = false;
  const { application } = makeApp({ save: async () => { if (fail) throw new Error('save failed'); },
    onEmbeddingProfileChanged: (event) => events.push({ event, current: application.getSettings() }) });
  await application.updateProfile({ id: 'local-a', name: 'Renamed' });
  await application.updateProfile({ id: 'local-b', embedding_model_id: 'other' });
  assert.equal(events.length, 0);
  fail = true;
  await assert.rejects(application.updateProfile({ id: 'local-a', embedding_model_id: 'embed' }));
  assert.equal(events.length, 0);
  fail = false;
  await application.updateProfile({ id: 'local-a', embedding_model_id: 'embed' });
  assert.equal(events.length, 1);
  assert.equal(events[0].current.connection_profiles[0].embedding_model_id, 'embed');
  assert.equal(events[0].event.current.embedding_model_id, 'embed');
});

test('selects a regular GGUF in a configured directory without changing other settings', async () => {
  const selected = fileURLToPath(new URL('../fixtures/model.gguf', import.meta.url));
  const root = path.dirname(selected);
  const saves = [];
  const app = createModelSettingsApplication({
    settings: { ...structuredClone(settings), paths: { model_directories: [root], model_file: '' } },
    pathApi: path, createId: () => 'unused', resolveCompletionConfig: candidate => createModelCompletionConfig({}, candidate),
    saveSettings: async candidate => saves.push(candidate), chooseModelFile: async () => selected,
    inspectModelFile: async () => ({ regularFile: true }),
  });
  assert.deepEqual(await app.selectModelFile(), { status: 'selected', kind: 'main', modelFile: selected });
  assert.equal(saves[0].paths.model_file, selected);
  assert.deepEqual(saves[0].request_parameters, settings.request_parameters);
});

test('active connection profile changes do not write a server compatibility mirror', async () => {
  const { application, saves } = makeApp();
  await application.selectConnectionProfile('local-b');
  assert.equal(saves[0].active_connection_profile_id, 'local-b');
  assert.equal(Object.hasOwn(saves[0], 'server'), false);
  await application.updateProfile({ id: 'local-b', port: 6002 });
  assert.equal(saves[1].connection_profiles[1].port, 6002);
  assert.equal(Object.hasOwn(saves[1], 'server'), false);
});

test('model selection does not read adjacent sidecar parameters', async () => {
  const root = path.join(os.tmpdir(), 'sidecar-contract-models'), selected = path.join(root, 'model.gguf');
  const inspected = [];
  const app = createModelSettingsApplication({
    settings: { ...structuredClone(settings), paths: { model_directories: [root], model_file: '' } },
    pathApi: path, createId: () => 'unused', resolveCompletionConfig: candidate => createModelCompletionConfig({}, candidate),
    saveSettings: async () => {}, chooseModelFile: async () => selected,
    inspectModelFile: async file => { inspected.push(file); return { regularFile: true, sidecar: { request_parameters: { max_tokens: 1 } } }; },
  });
  await app.selectModelFile();
  assert.deepEqual(inspected, [selected]);
  assert.deepEqual(app.getSettings().request_parameters, settings.request_parameters);
});

test('lists and selects only files within configured directories', async () => {
  const root = path.join(os.tmpdir(), 'model-library'), selected = path.join(root, 'nested', 'model.gguf');
  const saves = [];
  const app = createModelSettingsApplication({
    settings: { ...structuredClone(settings), paths: { model_directories: [root], model_file: '', embedding_model_directories: [] } },
    pathApi: path, createId: () => 'unused', resolveCompletionConfig: candidate => createModelCompletionConfig({}, candidate),
    listModelFiles: async () => [{ name: 'nested/model.gguf', path: selected }],
    inspectModelFile: async () => ({ regularFile: true }), saveSettings: async candidate => saves.push(candidate),
  });
  assert.deepEqual(await app.listInstalledModelFiles(), [{ name: 'nested/model.gguf', path: selected, directory: root }]);
  assert.deepEqual(await app.selectInstalledModelFile('main', selected), { status: 'selected', kind: 'main', modelFile: selected });
  await assert.rejects(app.selectInstalledModelFile('main', path.join(root, '..', 'outside.gguf')));
  await assert.rejects(app.selectInstalledModelFile('main', ''));
  assert.equal(saves.length, 1);
  assert.deepEqual(await app.selectInstalledModelFile('embedding', ''), { status: 'cleared', kind: 'embedding' });
});

test('companion models require their own configured directories', async () => {
  const root = path.join(os.tmpdir(), 'companion-models'), speech = path.join(root, 'speech.bin');
  const saves = [];
  const app = createModelSettingsApplication({
    settings: { ...structuredClone(settings), paths: { transcription_model_directories: [root], embedding_model_directories: [] } },
    pathApi: path, createId: () => 'unused', resolveCompletionConfig: candidate => createModelCompletionConfig({}, candidate),
    chooseModelFile: async () => speech, inspectModelFile: async () => ({ regularFile: true }),
    saveSettings: async candidate => saves.push(candidate),
  });
  await app.selectModelFile('transcription');
  assert.equal(saves[0].paths.transcription_model_file, speech);
  await assert.rejects(app.selectModelFile('embedding'), /inside/u);
});

test('探索先が空でも未検出の補助モデルだけを解除でき、保存後の再読込でも空欄を維持する', async () => {
  const paths = {
    model_file: 'main.gguf', transcription_model_directories: [], embedding_model_directories: [],
    transcription_model_file: 'missing-whisper.bin', embedding_model_file: 'missing-embedding.gguf',
  };
  let saved = { ...structuredClone(settings), paths };
  const open = () => createModelSettingsApplication({
    settings: structuredClone(saved), pathApi: path, createId: () => 'unused',
    resolveCompletionConfig: candidate => createModelCompletionConfig({}, candidate),
    saveSettings: async candidate => { saved = structuredClone(candidate); },
  });
  await open().selectInstalledModelFile('transcription', '');
  assert.deepEqual(saved.paths, { ...paths, transcription_model_file: '' });
  assert.equal(open().getSettings().transcription_model_file, '');
  await open().selectInstalledModelFile('embedding', '');
  assert.deepEqual(saved.paths, { ...paths, transcription_model_file: '', embedding_model_file: '' });
  assert.equal(open().getSettings().embedding_model_file, '');
});

test('cancelled, nonregular, linked, and invalid model selections do not save settings', async () => {
  const root = os.tmpdir(), saves = [];
  const options = { settings: { ...structuredClone(settings), paths: { model_directories: [root] } }, pathApi: path,
    createId: () => 'unused', resolveCompletionConfig: candidate => createModelCompletionConfig({}, candidate),
    saveSettings: async candidate => saves.push(candidate) };
  const cancelled = createModelSettingsApplication({ ...options, chooseModelFile: async () => null, inspectModelFile: async () => assert.fail() });
  assert.deepEqual(await cancelled.selectModelFile(), { status: 'cancelled' });
  const bad = createModelSettingsApplication({ ...options, chooseModelFile: async () => path.join(root, 'bad.gguf'), inspectModelFile: async () => ({ regularFile: false }) });
  await assert.rejects(bad.selectModelFile(), /regular file/u);
  const linked = createModelSettingsApplication({ ...options, chooseModelFile: async () => path.join(root, 'linked.gguf'), inspectModelFile: async () => ({ regularFile: true, symbolicLink: true }) });
  await assert.rejects(linked.selectModelFile(), /regular file/u);
  const invalid = createModelSettingsApplication({ ...options, chooseModelFile: async () => path.join(root, 'bad.bin'), inspectModelFile: async () => assert.fail() });
  await assert.rejects(invalid.selectModelFile(), /extension/u);
  assert.equal(saves.length, 0);
});

test('exposes active profile, available profiles, parameters and thinking mode', () => {
  const { application } = makeApp();
  assert.deepEqual(application.getSettings(), {
    active_connection_profile_id: 'local-a',
    default_connection_profiles: defaultConnectionProfiles,
    connection_profiles: [
      { id: 'local-a', name: 'Local A', host: '127.0.0.1', port: 5001, protocol: 'koboldcpp', local_backend: 'koboldcpp',
        generate_path: '/v1/chat/completions', model_id: 'model-a',
        token_count_path: '/api/extra/tokencount', token_count_request_format: 'messages',
        token_count_response_field: 'value', embedding_model_id: '', embedding_path: '/v1/embeddings',
        input_media_types: [] },
      { id: 'local-b', name: 'Local B', host: 'localhost', port: 5002, protocol: 'openai-chat-completions', local_backend: 'external',
        generate_path: '/v1/chat/completions', model_id: 'model-b',
        token_count_path: '/tokenize', token_count_request_format: 'messages',
        token_count_response_field: 'count', embedding_model_id: '', embedding_path: '/v1/embeddings',
        input_media_types: [] },
    ],
    thinking_enabled: true,
    request_parameters: { max_tokens: 512, temperature: 0.4 }, model_file: '',
    transcription_model_file: '', embedding_model_file: '',
  });
});

test('validates every profile, atomically saves selection and thinking setting, then changes runtime config', async () => {
  const { application, saves } = makeApp();
  const result = await application.updateSettings({
    active_connection_profile_id: 'local-b',
    thinking_enabled: false,
    request_parameters: { max_tokens: 768, temperature: 0.2 },
  });
  assert.equal(result.active_connection_profile_id, 'local-b');
  assert.equal(application.getCompletionConfig().api_server, 'http://localhost:5002');
  assert.equal(application.getCompletionConfig().thinking_enabled, false);
  assert.deepEqual(application.getCompletionConfig().override, { max_tokens: 768, temperature: 0.2 });
  assert.equal(saves.length, 1);
  assert.equal(saves[0].connection_profiles.length, 2);
});

test('switching local profiles preserves the selected model and applies every endpoint capability', async () => {
  const initial = {
    ...structuredClone(settings),
    paths: { model_directory: 'models', model_file: 'first.gguf' },
    retained_setting: { source: 'user' },
  };
  initial.connection_profiles[1] = {
    ...initial.connection_profiles[1],
    embedding_model_id: 'nomic-ai/nomic-embed-text-v1.5',
    embedding_path: '/v1/embeddings', input_media_types: ['image', 'audio'],
  };
  const { application, saves } = makeApp({ initial });
  await application.updateSettings({
    active_connection_profile_id: 'local-b', thinking_enabled: true,
    request_parameters: { max_tokens: 512, temperature: 0.4 },
  });

  const config = application.getCompletionConfig();
  assert.equal(config.api_server, 'http://localhost:5002');
  assert.equal(config.protocol, 'openai-chat-completions');
  assert.equal(config.model_id, 'model-b');
  assert.equal(config.token_count_path, '/tokenize');
  assert.equal(config.token_count_request_format, 'messages');
  assert.equal(config.token_count_response_field, 'count');
  assert.deepEqual(application.getSettings().connection_profiles[1], { ...initial.connection_profiles[1], local_backend: 'external' });
  assert.equal(application.getSettings().model_file, 'first.gguf');
  assert.equal(saves[0].paths.model_file, 'first.gguf');
  assert.deepEqual(saves[0].retained_setting, { source: 'user' });

  await application.updateSettings({
    active_connection_profile_id: 'local-a', thinking_enabled: true,
    request_parameters: { max_tokens: 512, temperature: 0.4 },
  });
  assert.equal(application.getCompletionConfig().api_server, 'http://127.0.0.1:5001');
  assert.equal(saves.length, 2);
});

test('rejects legacy server settings without explicit connection profiles', () => {
  const initial = { thinking_enabled: true, server: { host: '127.0.0.1', port: 5100 }, request_parameters: { max_tokens: 256 } };
  assert.throws(() => makeApp({ initial }), /profiles/u);
});

test('rejects non-loopback profile before save and preserves active config', async () => {
  const invalid = structuredClone(settings);
  invalid.connection_profiles[1].host = 'example.com';
  const saves = [];
  assert.throws(() => createModelSettingsApplication({
    settings: invalid, pathApi: path, createId: () => 'unused',
    resolveCompletionConfig: (candidate) => createModelCompletionConfig({}, candidate),
    saveSettings: async () => saves.push(true),
  }), /loopback/i);
  assert.equal(saves.length, 0);
});

test('keeps active settings unchanged when durable save fails', async () => {
  const { application, saves } = makeApp({ save: async () => { throw new Error('synthetic save failure'); } });
  await assert.rejects(application.updateSettings({
    active_connection_profile_id: 'local-b', thinking_enabled: false,
    request_parameters: { max_tokens: 768 },
  }), /synthetic save failure/);
  assert.equal(application.getSettings().active_connection_profile_id, 'local-a');
  assert.equal(saves.length, 1);
});

test('全生成パラメータの保存失敗で部分更新せず次の保存を継続する', async () => {
  let firstWrite = true;
  const { application, saves } = makeApp({ save: async () => {
    if (firstWrite) { firstWrite = false; throw new Error('synthetic first write failure'); }
  } });
  const before = application.getSettings();
  const requestedParameters = {
    context_size: 8192, max_tokens: 2048, temperature: 0.75, top_p: 0.9, top_k: 40,
    presence_penalty: -0.2, frequency_penalty: 0.3, repetition_penalty: 1.15,
    seed: 42, stop: ['END', 'HALT'],
  };
  await assert.rejects(application.updateSettings({
    active_connection_profile_id: 'local-b', thinking_enabled: false,
    request_parameters: requestedParameters,
  }), /synthetic first write failure/u);
  assert.deepEqual(application.getSettings(), before, '失敗した設定候補を一部も現在値へ反映しない');
  assert.deepEqual(saves[0].request_parameters, requestedParameters, '全parameterを一つの検証済み候補として保存する');

  await application.updateSettings({
    active_connection_profile_id: before.active_connection_profile_id,
    thinking_enabled: before.thinking_enabled,
    request_parameters: before.request_parameters,
  });
  assert.equal(saves.length, 2, '先行失敗後も後続の保存操作を実行する');
  assert.deepEqual(application.getSettings(), before);
});

test('rejects duplicate IDs, missing active profile and malformed model settings', async () => {
  const { application, saves } = makeApp();
  const duplicate = structuredClone(settings);
  duplicate.connection_profiles[1].id = duplicate.connection_profiles[0].id;
  assert.throws(() => createModelSettingsApplication({
    settings: duplicate, pathApi: path, createId: () => 'unused',
    resolveCompletionConfig: (candidate) => createModelCompletionConfig({}, candidate),
    saveSettings: async () => saves.push(true),
  }), /unique/i);
  await assert.rejects(application.updateSettings({
    active_connection_profile_id: 'missing', thinking_enabled: true, request_parameters: {},
  }), /active profile/i);
  await assert.rejects(application.updateSettings({
    active_connection_profile_id: 'local-a', thinking_enabled: 'yes', request_parameters: {},
  }), /thinking/i);
  await assert.rejects(application.updateSettings({
    active_connection_profile_id: 'local-a', thinking_enabled: true,
    request_parameters: { temperature: 2.1 },
  }), /range/i);
  await assert.rejects(application.updateSettings({
    active_connection_profile_id: 'local-a', thinking_enabled: true,
    request_parameters: { max_tokens: 777.5 },
  }), /range/i);
  assert.equal(saves.length, 0);
});

test('adds and edits a complete profile only after validating its tokenizer and media contract', async () => {
  const { application, saves } = makeApp();
  const added = await application.createProfile({ local_backend: 'koboldcpp',
    name: 'New local',
    host: '127.0.0.2',
    port: 5003,
    protocol: 'koboldcpp',
    generate_path: '/v1/chat/completions',
    model_id: 'model-c',
    token_count_path: '/api/extra/tokencount',
    token_count_request_format: 'messages',
    token_count_response_field: 'value',
    embedding_model_id: 'embed-c',
    embedding_path: '/v1/embeddings',
    input_media_types: ['image'],
  });
  assert.equal(added.connection_profiles.at(-1).id, 'created-1');
  assert.deepEqual(added.connection_profiles.at(-1).input_media_types, ['image']);

  const edited = await application.updateProfile({
    ...added.connection_profiles.at(-1),
    name: 'Edited local',
    token_count_request_format: 'lmstudio-sdk',
    protocol: 'openai-chat-completions',
    local_backend: 'external',
  });
  assert.equal(edited.connection_profiles.at(-1).name, 'Edited local');
  assert.equal(edited.connection_profiles.at(-1).token_count_request_format, 'lmstudio-sdk');
  assert.equal(saves.length, 2);
});

test('rejects invalid profile mutations without saving and keeps prior profile values', async () => {
  const { application, saves } = makeApp();
  const before = application.getSettings();
  await assert.rejects(application.createProfile({ local_backend: 'koboldcpp',
    name: 'Remote', host: 'model.example', port: 5000, protocol: 'koboldcpp',
    generate_path: '/v1/chat/completions',
  }), /loopback/i);
  await assert.rejects(application.createProfile({ local_backend: 'koboldcpp',
    name: 'Bad media', host: 'localhost', port: 5004, protocol: 'koboldcpp',
    generate_path: '/v1/chat/completions', input_media_types: ['video'],
  }), /media/i);
  await assert.rejects(application.createProfile({ local_backend: 'koboldcpp',
    name: 'Incompatible SDK', host: 'localhost', port: 5005, protocol: 'koboldcpp',
    generate_path: '/v1/chat/completions', token_count_request_format: 'lmstudio-sdk',
  }), /LM Studio tokenizer contract/i);
  await assert.rejects(application.createProfile({ local_backend: 'external',
    name: 'SDK without model', host: 'localhost', port: 5006, protocol: 'openai-chat-completions',
    generate_path: '/v1/chat/completions', token_count_request_format: 'lmstudio-sdk',
  }), /LM Studio tokenizer contract/i);
  await assert.rejects(application.updateProfile({
    ...before.connection_profiles[0], token_count_response_field: 'text',
  }), /tokenizer/i);
  await assert.rejects(application.updateProfile({
    ...before.connection_profiles[0], model_id: 'not a valid/id',
  }), /model ID/i);
  await assert.rejects(application.updateProfile({
    ...before.connection_profiles[0], embedding_model_id: 'not a valid/id',
  }), /model ID/i);
  await assert.rejects(application.updateProfile({
    ...before.connection_profiles[0], token_count_request_format: 'unknown',
  }), /tokenizer/i);
  await assert.rejects(application.updateProfile({
    ...before.connection_profiles[0], token_count_path: '/v1/tokens?model=x',
  }), /tokenizer path/i);
  await assert.rejects(application.updateProfile({
    ...before.connection_profiles[0], protocol: 'guess',
  }), /protocol/i);
  assert.deepEqual(application.getSettings(), before);
  assert.equal(saves.length, 0);
});

test('deletes non-final profiles and deterministically selects the first remaining profile', async () => {
  const { application, saves } = makeApp();
  const result = await application.deleteProfile('local-a');
  assert.equal(result.active_connection_profile_id, 'local-b');
  assert.deepEqual(result.connection_profiles.map((profile) => profile.id), ['local-b']);
  await assert.rejects(application.deleteProfile('local-b'), /last.*profile/i);
  assert.equal(saves.length, 1);
});

test('does not publish profile state when profile persistence fails', async () => {
  const { application } = makeApp({ save: async () => { throw new Error('profile save failed'); } });
  const before = application.getSettings();
  await assert.rejects(application.createProfile({ local_backend: 'koboldcpp',
    name: 'New local', host: 'localhost', port: 5003, protocol: 'koboldcpp',
    generate_path: '/v1/chat/completions',
  }), /profile save failed/);
  assert.deepEqual(application.getSettings(), before);
});
