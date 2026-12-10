import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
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

function makeApp({ initial = settings, save = async () => undefined } = {}) {
  const saves = [];
  let id = 0;
  const application = createModelSettingsApplication({
    settings: structuredClone(initial),
    createId: () => `created-${++id}`,
    resolveCompletionConfig: (candidate) => createModelCompletionConfig({ json_retry_limit: 2 }, candidate),
    saveSettings: async (candidate) => { saves.push(structuredClone(candidate)); await save(candidate); },
  });
  return { application, saves };
}

test('selects a real regular GGUF through injected ports and preserves unrelated settings', async () => {
  const saves = []; const selectedPath = fileURLToPath(new URL('../../tests-node/fixtures/model.gguf', import.meta.url));
  const initial = { ...structuredClone(settings), paths: { model_directory: 'models', model_file: 'previous.gguf', executable: 'runtime/koboldcpp.exe' }, release_tag: 'v1' };
  const application = createModelSettingsApplication({
    settings: initial, createId: () => 'unused',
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

test('lists bounded regular model files from the configured directory through an injected port', async () => {
  const initial = { ...structuredClone(settings), paths: { model_directory: 'models', model_file: 'main.gguf' } };
  const app = createModelSettingsApplication({
    settings: initial, createId: () => 'unused',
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

test('selects a refreshed installed model by path and persists only after file inspection succeeds', async () => {
  const root = path.join(os.tmpdir(), 'model-library');
  const selectedPath = path.join(root, 'nested', 'model.gguf');
  const saves = [];
  const app = createModelSettingsApplication({
    settings: { ...structuredClone(settings), paths: { model_directory: root, model_file: '' } },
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

test('cancelled, nonregular, linked, and invalid model selections do not save settings', async () => {
  let saves = 0;
  const options = { settings: structuredClone(settings), createId: () => 'unused',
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
    settings: initial, createId: () => 'unused',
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
    createId: () => 'unused', resolveCompletionConfig: (candidate) => createModelCompletionConfig({}, candidate),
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
    createId: () => 'unused', resolveCompletionConfig: (candidate) => createModelCompletionConfig({}, candidate),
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
  assert.equal(comparedPaths.length, 2, 'inventory membership and shared-directory identity must use the injected comparison');
  assert.equal(saved.paths.model_directory.toLowerCase(), path.dirname(selectedPath).toLowerCase());
  assert.equal(saved.paths.model_file, 'MODEL.GGUF');
});

test('refuses moving the main model when configured companion files are absent from the new shared directory', async () => {
  let saved = 0;
  const previousDirectory = path.join(os.tmpdir(), 'Ataraxia previous models');
  const nextDirectory = path.join(os.tmpdir(), 'Ataraxia next models');
  const app = createModelSettingsApplication({
    settings: { ...structuredClone(settings), paths: { model_directory: previousDirectory,
      model_file: 'main.gguf', transcription_model_file: 'whisper.bin', embedding_model_file: '' } },
    createId: () => 'unused', resolveCompletionConfig: (candidate) => createModelCompletionConfig({}, candidate),
    resolveModelDirectory: (candidate) => path.resolve(candidate.paths.model_directory),
    saveSettings: async () => { saved += 1; }, chooseModelFile: async () => path.join(nextDirectory, 'next.gguf'),
    inspectModelFile: async (filePath) => ({ regularFile: !filePath.endsWith('whisper.bin'), symbolicLink: false }),
  });
  await assert.rejects(app.selectModelFile(), /companion model/u);
  assert.equal(saved, 0);
  assert.equal(app.getSettings().model_directory, previousDirectory);
});

test('tests only the selected profile through the injected diagnostic port without saving settings', async () => {
  const calls = [];
  const { application, saves } = makeApp();
  const diagnostic = structuredClone(application.getSettings().connection_profiles[1]);
  const app = createModelSettingsApplication({
    settings: structuredClone(settings), createId: () => 'unused',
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
    settings: structuredClone(settings), createId: () => 'unused',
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
    connection_profiles: [
      { id: 'local-a', name: 'Local A', host: '127.0.0.1', port: 5001, protocol: 'koboldcpp',
        generate_path: '/v1/chat/completions', model_id: 'model-a',
        token_count_path: '/api/extra/tokencount', token_count_request_format: 'messages',
        token_count_response_field: 'value', embedding_model_id: '', embedding_path: '/v1/embeddings',
        input_media_types: [] },
      { id: 'local-b', name: 'Local B', host: 'localhost', port: 5002, protocol: 'openai-chat-completions',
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

test('rejects non-loopback profile before save and preserves active config', async () => {
  const invalid = structuredClone(settings);
  invalid.connection_profiles[1].host = 'example.com';
  const saves = [];
  assert.throws(() => createModelSettingsApplication({
    settings: invalid, createId: () => 'unused',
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

test('rejects duplicate IDs, missing active profile and malformed model settings', async () => {
  const { application, saves } = makeApp();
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
    request_parameters: { max_tokens: 777 },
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
  await assert.rejects(application.updateProfile({
    ...before.connection_profiles[0], token_count_response_field: 'text',
  }), /tokenizer/i);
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
