import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { includeMissingBackendProfiles } from '../../src/domain/default-connection-profiles.js';
const defaultConnectionProfiles = JSON.parse(readFileSync(new URL('../../config.json', import.meta.url), 'utf8')).koboldcpp.connection_profiles;

test('配布既定値は先頭と選択中の接続をllama.cppに揃える', () => {
  const config = JSON.parse(readFileSync(new URL('../../config.json', import.meta.url), 'utf8'));
  assert.equal(config.koboldcpp.active_connection_profile_id, defaultConnectionProfiles[0].id);
  assert.equal(defaultConnectionProfiles[0].token_count_request_format, 'llama-cpp');
  assert.equal(config.api_type, 'llama-cpp');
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
    { id: 'local-a', name: 'Local A', host: '127.0.0.1', port: 5001,
      protocol: 'koboldcpp', generate_path: '/v1/chat/completions', model_id: 'model-a',
      token_count_path: '/api/extra/tokencount', token_count_request_format: 'messages',
      token_count_response_field: 'value' },
    { id: 'local-b', name: 'Local B', host: 'localhost', port: 5002,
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

test('旧接続は管理種別を移行し明示した外部接続と不整合を区別する', async () => {
  const initial = structuredClone(settings);
  initial.connection_profiles[1].token_count_request_format = 'llama-cpp';
  initial.connection_profiles[1].token_count_response_field = 'tokens';
  const { application } = makeApp({ initial });
  assert.deepEqual(application.getSettings().connection_profiles.map(profile => profile.local_backend), ['koboldcpp', 'llama-cpp']);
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

test('探索先追加時に旧相対パスの選択先を維持する', async () => {
  const first = path.join(os.tmpdir(), 'synthetic-first');
  const second = path.join(os.tmpdir(), 'synthetic-second');
  const app = createModelSettingsApplication({
    settings: { ...structuredClone(settings), paths: { model_directories: [first], model_file: 'main.gguf' } },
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
  const profile = { name: 'llama.cpp', host: '127.0.0.1', port: 8080, protocol: 'openai-chat-completions',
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

test('selects a real regular GGUF through injected ports and preserves unrelated settings', async () => {
  const saves = []; const selectedPath = fileURLToPath(new URL('../../tests-node/fixtures/model.gguf', import.meta.url));
  const initial = { ...structuredClone(settings), paths: { model_directory: 'models', model_file: 'previous.gguf', executable: 'runtime/koboldcpp.exe' }, release_tag: 'v1' };
  const application = createModelSettingsApplication({
    settings: initial, pathApi: path, createId: () => 'unused',
    resolveCompletionConfig: (candidate) => createModelCompletionConfig({}, candidate),
    saveSettings: async (candidate) => saves.push(structuredClone(candidate)),
    chooseModelFile: async () => selectedPath,
    inspectModelFile: async (filePath) => ({ regularFile: true, symbolicLink: false, path: filePath }),
  });
  const result = await application.selectModelFile();
  assert.equal(result.status, 'selected');
  assert.equal(saves.length, 1);
  assert.equal(saves[0].paths.model_file, 'model.gguf');
  assert.equal(saves[0].paths.model_directory, path.dirname(fileURLToPath(new URL('../../tests-node/fixtures/model.gguf', import.meta.url))));
  assert.equal(saves[0].paths.executable, 'runtime/koboldcpp.exe');
  assert.equal(saves[0].release_tag, 'v1');
  assert.equal(application.getSettings().model_file, 'model.gguf');
});

test('active connection profile changes are mirrored into the legacy server fallback in config.json', async () => {
  const saves = [];
  const initial = { ...structuredClone(settings), server: { host: '127.0.0.1', port: 5001,
    generate_path: '/v1/chat/completions', protocol: 'koboldcpp', model_id: 'old-default' } };
  const app = makeApp({ initial, save: async (candidate) => saves.push(structuredClone(candidate)) }).application;

  await app.updateSettings({ active_connection_profile_id: 'local-b', thinking_enabled: true,
    request_parameters: settings.request_parameters });
  assert.equal(saves[0].server.host, 'localhost');
  assert.equal(saves[0].server.port, 5002);
  assert.equal(saves[0].server.protocol, 'openai-chat-completions');
  assert.equal(saves[0].server.model_id, 'model-b');
  assert.equal(saves[0].server.token_count_path, '/tokenize');
  assert.equal(saves[0].server.token_count_response_field, 'count');

  await app.updateProfile({ id: 'local-b', port: 6002 });
  assert.equal(saves[1].server.port, 6002);
  assert.equal(saves[1].server.host, 'localhost');
  assert.equal(saves[1].server.generate_path, '/v1/chat/completions');
});

test('model selection never reads adjacent sidecar parameters over the shared request settings', async () => {
  const modelDirectory = path.join(os.tmpdir(), 'sidecar-contract-models');
  const modelFile = path.join(modelDirectory, 'model.gguf');
  const inspected = [];
  const app = createModelSettingsApplication({
    settings: { ...structuredClone(settings), paths: { model_directory: modelDirectory, model_file: '' } },
    pathApi: path, createId: () => 'unused',
    resolveCompletionConfig: (candidate) => createModelCompletionConfig({}, candidate),
    saveSettings: async () => undefined,
    chooseModelFile: async () => modelFile,
    inspectModelFile: async (filePath) => {
      inspected.push(filePath);
      return { regularFile: true, symbolicLink: false,
        sidecar: { request_parameters: { max_tokens: 1, temperature: 2 } } };
    },
  });
  assert.deepEqual(await app.selectModelFile('main'), {
    status: 'selected', kind: 'main', modelDirectory, modelFile: 'model.gguf',
  });
  assert.deepEqual(inspected, [modelFile], 'inspect only the selected model; do not resolve a neighboring JSON file');
  assert.deepEqual(app.getSettings().request_parameters, { max_tokens: 512, temperature: 0.4 });
  assert.deepEqual(app.getCompletionConfig().override, { max_tokens: 512, temperature: 0.4 });
});

test('lists bounded regular model files from the configured directory through an injected port', async () => {
  const initial = { ...structuredClone(settings), paths: { model_directory: 'models', model_file: 'main.gguf' } };
  const app = createModelSettingsApplication({
    settings: initial, pathApi: path, createId: () => 'unused',
    resolveCompletionConfig: (candidate) => createModelCompletionConfig({}, candidate),
    saveSettings: async () => assert.fail('inventory is read-only'),
    resolveModelDirectory: () => path.join(os.tmpdir(), 'models'),
    listModelFiles: async (directory, extensions) => {
      assert.equal(directory, path.join(os.tmpdir(), 'models'));
      assert.deepEqual(extensions, ['.gguf']);
      return [{ name: 'a.gguf', path: path.join(directory, 'a.gguf') }];
    },
  });
  assert.deepEqual(await app.listInstalledModelFiles(), [{ name: 'a.gguf', path: path.join(os.tmpdir(), 'models', 'a.gguf') }]);
});

test('model inventory follows injected POSIX grammar for backslashes in a filename', async () => {
  const modelName = 'model\\..\\literal.gguf';
  const modelDirectory = '/models';
  const app = createModelSettingsApplication({
    settings: { ...structuredClone(settings), paths: { model_directory: modelDirectory, model_file: 'main.gguf' } },
    pathApi: path.posix, createId: () => 'unused',
    resolveCompletionConfig: (candidate) => createModelCompletionConfig({}, candidate),
    saveSettings: async () => assert.fail('inventory is read-only'),
    resolveModelDirectory: () => modelDirectory,
    listModelFiles: async () => [{ name: modelName, path: path.posix.join(modelDirectory, modelName) }],
  });
  assert.deepEqual(await app.listInstalledModelFiles(), [{ name: modelName, path: path.posix.join(modelDirectory, modelName) }]);
});

test('selects a refreshed installed model by path and persists only after file inspection succeeds', async () => {
  const root = path.join(os.tmpdir(), 'model-library');
  const selectedPath = path.join(root, 'nested', 'model.gguf');
  const saves = [];
  const app = createModelSettingsApplication({
    settings: { ...structuredClone(settings), paths: { model_directory: root, model_file: '' } }, pathApi: path,
    createId: () => 'unused', resolveCompletionConfig: (candidate) => createModelCompletionConfig({}, candidate),
    resolveModelDirectory: () => root,
    listModelFiles: async () => [{ name: 'nested/model.gguf', path: selectedPath }],
    inspectModelFile: async (filePath) => ({ regularFile: filePath === selectedPath, symbolicLink: false }),
    saveSettings: async (candidate) => saves.push(structuredClone(candidate)),
  });
  assert.deepEqual(await app.selectInstalledModelFile('main', selectedPath), {
    status: 'selected', kind: 'main', modelDirectory: root, modelFile: 'nested/model.gguf',
  });
  assert.equal(saves.length, 1);
  assert.equal(saves[0].paths.model_file, 'nested/model.gguf');
  await assert.rejects(app.selectInstalledModelFile('main', path.join(root, '..', 'outside.gguf')));
  await assert.rejects(app.selectInstalledModelFile('main', ''));
  assert.equal(saves.length, 1);
  assert.deepEqual(await app.selectInstalledModelFile('embedding', ''), { status: 'cleared', kind: 'embedding' });
  assert.equal(saves[1].paths.embedding_model_file, '');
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
  let saves = 0;
  const options = { settings: structuredClone(settings), pathApi: path, createId: () => 'unused',
    resolveCompletionConfig: (candidate) => createModelCompletionConfig({}, candidate),
    saveSettings: async () => { saves += 1; } };
  const cancelled = createModelSettingsApplication({ ...options, chooseModelFile: async () => null, inspectModelFile: async () => assert.fail('cancel must not inspect') });
  assert.deepEqual(await cancelled.selectModelFile(), { status: 'cancelled' });
  const badFile = createModelSettingsApplication({ ...options, chooseModelFile: async () => path.join(os.tmpdir(), 'bad.gguf'), inspectModelFile: async () => ({ regularFile: false, symbolicLink: false }) });
  await assert.rejects(badFile.selectModelFile(), /regular file/u);
  const linked = createModelSettingsApplication({ ...options, chooseModelFile: async () => path.join(os.tmpdir(), 'linked.gguf'), inspectModelFile: async () => ({ regularFile: true, symbolicLink: true }) });
  await assert.rejects(linked.selectModelFile(), /symbolic link/u);
  const invalid = createModelSettingsApplication({ ...options, chooseModelFile: async () => path.join(os.tmpdir(), 'bad.bin'), inspectModelFile: async () => assert.fail('invalid extension must not inspect') });
  await assert.rejects(invalid.selectModelFile(), /extension/u);
  assert.equal(saves, 0);
});

test('selects transcription and embedding companion models in the shared model directory', async () => {
  const modelDirectory = path.join(os.tmpdir(), 'Ataraxia Shared Models');
  const initial = { ...structuredClone(settings), paths: { model_directory: modelDirectory,
    model_file: 'main.gguf', transcription_model_file: '', embedding_model_file: '' } };
  const saves = []; const selections = [path.join(modelDirectory, 'whisper.bin'), path.join(modelDirectory, 'embed.gguf')];
  const app = createModelSettingsApplication({
    settings: initial, pathApi: path, createId: () => 'unused',
    resolveCompletionConfig: (candidate) => createModelCompletionConfig({}, candidate),
    saveSettings: async (candidate) => saves.push(structuredClone(candidate)),
    chooseModelFile: async (_candidate, kind) => selections[kind === 'transcription' ? 0 : 1],
    inspectModelFile: async () => ({ regularFile: true, symbolicLink: false }),
  });
  assert.deepEqual(await app.selectModelFile('transcription'), {
    status: 'selected', kind: 'transcription', modelDirectory, modelFile: 'whisper.bin',
  });
  assert.deepEqual(await app.selectModelFile('embedding'), {
    status: 'selected', kind: 'embedding', modelDirectory, modelFile: 'embed.gguf',
  });
  assert.equal(saves.length, 2);
  assert.equal(saves[1].paths.model_directory, modelDirectory);
  assert.equal(saves[1].paths.model_file, 'main.gguf');
  assert.equal(saves[1].paths.transcription_model_file, 'whisper.bin');
  assert.equal(saves[1].paths.embedding_model_file, 'embed.gguf');
  assert.equal(app.getSettings().transcription_model_file, 'whisper.bin');
  assert.equal(app.getSettings().embedding_model_file, 'embed.gguf');
});

test('rejects companion models outside the shared directory before inspection or persistence', async () => {
  let inspected = 0; let saved = 0;
  const modelDirectory = path.join(os.tmpdir(), 'Ataraxia Shared Models');
  const app = createModelSettingsApplication({
    settings: { ...structuredClone(settings), paths: { model_directory: modelDirectory, model_file: 'main.gguf' } },
    pathApi: path, createId: () => 'unused', resolveCompletionConfig: (candidate) => createModelCompletionConfig({}, candidate),
    saveSettings: async () => { saved += 1; },
    chooseModelFile: async () => path.join(os.tmpdir(), 'other.gguf'),
    inspectModelFile: async () => { inspected += 1; return { regularFile: true, symbolicLink: false }; },
  });
  await assert.rejects(app.selectModelFile('embedding'), /shared model directory/u);
  assert.equal(inspected, 0);
  assert.equal(saved, 0);
});

test('uses the injected platform path comparison for installed model selection and shared-directory checks', async () => {
  const modelDirectory = path.join(os.tmpdir(), 'Ataraxia Platform Models');
  const comparedPaths = [];
  let saved;
  const app = createModelSettingsApplication({
    settings: { ...structuredClone(settings), paths: { model_directory: modelDirectory, model_file: 'previous.gguf' } },
    pathApi: path, createId: () => 'unused', resolveCompletionConfig: (candidate) => createModelCompletionConfig({}, candidate),
    resolveModelDirectory: () => modelDirectory,
    pathsEqual: (left, right) => {
      comparedPaths.push([left, right]);
      return left.toLowerCase() === right.toLowerCase();
    },
    listModelFiles: async (directory) => [{ name: 'model.gguf', path: path.join(directory, 'model.gguf') }],
    inspectModelFile: async () => ({ regularFile: true, symbolicLink: false }),
    saveSettings: async (candidate) => { saved = structuredClone(candidate); },
  });
  const selectedPath = path.join(modelDirectory.toUpperCase(), 'MODEL.GGUF');
  const result = await app.selectInstalledModelFile('main', selectedPath);
  assert.equal(result.status, 'selected');
  assert.equal(comparedPaths.length, 3, 'inventory membership and shared-directory identity must use the injected comparison');
  assert.equal(saved.paths.model_directory, modelDirectory, 'selection cannot change the configured directory');
  assert.equal(saved.paths.model_file, 'MODEL.GGUF');
});

test('refuses selecting a main model outside the shared directory before inspection or saving', async () => {
  let saved = 0;
  const previousDirectory = path.join(os.tmpdir(), 'Ataraxia previous models');
  const nextDirectory = path.join(os.tmpdir(), 'Ataraxia next models');
  const app = createModelSettingsApplication({
    settings: { ...structuredClone(settings), paths: { model_directory: previousDirectory,
      model_file: 'main.gguf', transcription_model_file: 'whisper.bin', embedding_model_file: '' } },
    pathApi: path,
    createId: () => 'unused', resolveCompletionConfig: (candidate) => createModelCompletionConfig({}, candidate),
    resolveModelDirectory: (candidate) => path.resolve(candidate.paths.model_directory),
    saveSettings: async () => { saved += 1; }, chooseModelFile: async () => path.join(nextDirectory, 'next.gguf'),
    inspectModelFile: async () => { throw new Error('unexpected inspection'); },
  });
  await assert.rejects(app.selectModelFile(), /model storage directory/u);
  assert.equal(saved, 0);
  assert.equal(app.getSettings().model_directory, previousDirectory);
});

test('uses the supplied models directory for inventory and selection despite a stale config directory', async () => {
  const directory = path.join(os.tmpdir(), 'synthetic-model-root');
  const model = path.join(directory, 'nested', 'model.gguf');
  let saved;
  const app = createModelSettingsApplication({
    settings: { ...structuredClone(settings), paths: { model_directory: 'old-models', model_file: '' } },
    pathApi: path, createId: () => 'unused', resolveCompletionConfig: (candidate) => createModelCompletionConfig({}, candidate),
    resolveModelDirectory: () => directory,
    listModelFiles: async (root) => {
      assert.equal(root, directory);
      return [{ name: 'nested/model.gguf', path: model }];
    },
    inspectModelFile: async () => ({ regularFile: true }),
    saveSettings: async (candidate) => { saved = candidate; },
  });
  assert.equal(app.getSettings().model_directory, directory);
  assert.deepEqual(await app.listInstalledModelFiles('main'), [{ name: 'nested/model.gguf', path: model }]);
  await app.selectInstalledModelFile('main', model);
  assert.equal(saved.paths.model_directory, 'old-models');
  assert.equal(saved.paths.model_file, 'nested/model.gguf');
});

test('tests only the selected profile through the injected diagnostic port without saving settings', async () => {
  const calls = [];
  const { application, saves } = makeApp();
  const diagnostic = structuredClone(application.getSettings().connection_profiles[1]);
  const app = createModelSettingsApplication({
    settings: structuredClone(settings), pathApi: path, createId: () => 'unused',
    defaultConnectionProfiles,
    resolveCompletionConfig: (candidate) => createModelCompletionConfig({}, candidate),
    saveSettings: async (candidate) => saves.push(candidate),
    diagnoseProfile: async (profile) => {
      calls.push(profile);
      return { success: true, protocol: profile.protocol, model_count: 2, model_available: true,
        model_id: profile.model_id, token_count: 3, embedding_model_id: '' };
    },
  });
  assert.deepEqual(await app.testConnection('local-b'), {
    success: true, protocol: 'openai-chat-completions', model_count: 2,
    model_available: true, model_id: 'model-b', token_count: 3, embedding_model_id: '',
  });
  assert.deepEqual(calls, [diagnostic]);
  assert.deepEqual(app.getSettings(), application.getSettings());
  assert.equal(saves.length, 0);
});

test('rejects unknown connection test profile and preserves settings when diagnosis fails', async () => {
  let calls = 0;
  const { application } = makeApp();
  const before = application.getSettings();
  const app = createModelSettingsApplication({
    settings: structuredClone(settings), pathApi: path, createId: () => 'unused',
    defaultConnectionProfiles,
    resolveCompletionConfig: (candidate) => createModelCompletionConfig({}, candidate),
    saveSettings: async () => assert.fail('connection tests must not save settings'),
    diagnoseProfile: async () => { calls += 1; throw new Error('synthetic model unavailable'); },
  });
  await assert.rejects(app.testConnection('missing'), /profile/i);
  await assert.rejects(app.testConnection('local-a'), /synthetic model unavailable/);
  assert.equal(calls, 1);
  assert.deepEqual(app.getSettings(), before);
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
    request_parameters: { max_tokens: 512, temperature: 0.4 }, model_directory: '', model_file: '',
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

test('legacy server settings receive profile defaults and survive a save as the normalized profile', async () => {
  const initial = {
    thinking_enabled: true,
    server: { host: '127.0.0.1', port: 5100, generate_path: '/v1/chat/completions' },
    paths: { model_directory: 'models', model_file: 'legacy.gguf' },
    request_parameters: { max_tokens: 256 },
  };
  const { application, saves } = makeApp({ initial });
  const profile = application.getSettings().connection_profiles[0];
  assert.deepEqual(profile, {
    id: 'legacy-default', name: '既定のローカル接続', host: '127.0.0.1', port: 5100,
    protocol: 'koboldcpp', local_backend: 'koboldcpp', generate_path: '/v1/chat/completions', model_id: '',
    token_count_path: '/api/extra/tokencount', token_count_request_format: 'messages',
    token_count_response_field: 'value', embedding_model_id: '', embedding_path: '/v1/embeddings',
    input_media_types: [],
  });
  await application.updateSettings({
    active_connection_profile_id: profile.id, thinking_enabled: true,
    request_parameters: { max_tokens: 256 },
  });
  const runtime = application.getCompletionConfig();
  assert.equal(runtime.api_server, 'http://127.0.0.1:5100');
  assert.equal(runtime.generate_path, '/v1/chat/completions');
  assert.equal(runtime.protocol, 'koboldcpp');
  assert.equal(runtime.model_id, '');
  assert.equal(runtime.token_count_path, '/api/extra/tokencount');
  assert.equal(runtime.token_count_request_format, 'messages');
  assert.equal(runtime.token_count_response_field, 'value');
  assert.deepEqual(saves[0].connection_profiles[0], profile);
  assert.equal(saves[0].active_connection_profile_id, 'legacy-default');
  assert.equal(saves[0].paths.model_file, 'legacy.gguf');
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
  const added = await application.createProfile({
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
  await assert.rejects(application.createProfile({
    name: 'Remote', host: 'model.example', port: 5000, protocol: 'koboldcpp',
    generate_path: '/v1/chat/completions',
  }), /loopback/i);
  await assert.rejects(application.createProfile({
    name: 'Bad media', host: 'localhost', port: 5004, protocol: 'koboldcpp',
    generate_path: '/v1/chat/completions', input_media_types: ['video'],
  }), /media/i);
  await assert.rejects(application.createProfile({
    name: 'Incompatible SDK', host: 'localhost', port: 5005, protocol: 'koboldcpp',
    generate_path: '/v1/chat/completions', token_count_request_format: 'lmstudio-sdk',
  }), /LM Studio tokenizer contract/i);
  await assert.rejects(application.createProfile({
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
  await assert.rejects(application.createProfile({
    name: 'New local', host: 'localhost', port: 5003, protocol: 'koboldcpp',
    generate_path: '/v1/chat/completions',
  }), /profile save failed/);
  assert.deepEqual(application.getSettings(), before);
});
