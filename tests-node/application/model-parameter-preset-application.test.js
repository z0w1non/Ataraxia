import test from 'node:test';
import assert from 'node:assert/strict';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';
import { createModelParameterPresetApplication } from '../../src/application/model-parameter-preset-application.js';

const builtIns = [{ id: 'builtin:default', name: 'Default', request_parameters: { context_size: 4096, temperature: 0.7 } }];
function setup(update = {}) {
  const calls = []; let settings = { request_parameters: { context_size: 4096, temperature: 0.7 } };
  let userData = { schema_version: 1, active_preset_id: 'builtin:default', presets: [], overrides: [] };
  const app = createModelParameterPresetApplication({ settings, builtIns, userData,
    validateParameters(value) { if (Object.hasOwn(value, 'context_size') && (!Number.isInteger(value.context_size) || value.context_size < 1024)) throw new RangeError('parameters'); return structuredClone(value); },
    hashText: hashUtf8Sha256,
    saveUserData: async (value) => { calls.push(['user', structuredClone(value)]); userData = value; },
    saveSettings: async (value) => { calls.push(['settings', structuredClone(value)]); settings = value; },
    createId: () => 'user-new', createReviewId: () => 'review-1', ...update });
  return { app, calls, read: () => ({ settings, userData }) };
}

test('ライブラリの生成プリセットは個人分だけを確認後に追加し、選択中の設定を変えない', async () => {
  const { app, calls, read } = setup();
  const preset = { id: 'personal-1', name: 'Personal', origin: 'user', request_parameters: { temperature: 0.3 } };
  const preview = app.prepareLibraryImport([ { ...builtIns[0], origin: 'builtin' }, preset, preset ]);
  assert.equal(preview.status, 'review');
  assert.equal(preview.builtin_skipped_count, 1);
  assert.equal(preview.skipped_count, 1);
  assert.deepEqual(calls, []);
  const result = await app.saveReviewedImport(preview.review_id, preview.presets);
  assert.equal(result.imported_count, 1);
  assert.equal(result.catalog.active_preset_id, 'builtin:default');
  assert.deepEqual(calls.map(([kind]) => kind), ['user']);
  assert.equal(read().settings.request_parameters.temperature, 0.7);
  assert.equal(app.prepareLibraryImport([preset]).status, 'empty');
});

test('不正なライブラリプリセットは確認や保存を開始しない', () => {
  const { app, calls } = setup();
  for (const entry of [null, { origin: 'unknown' }, { origin: 'user', id: 'builtin:bad', name: 'Bad', request_parameters: { temperature: 1 } },
    { origin: 'user', id: 'x', name: 'Bad', request_parameters: { context_size: 1 } }]) {
    assert.throws(() => app.prepareLibraryImport([entry]));
  }
  assert.deepEqual(calls, []);
});

test('requires the SHA-256 port when constructing the application', () => {
  assert.throws(() => setup({ hashText: undefined }), /SHA-256 port/i);
});

test('selects and persists a preset to user data and shared settings before publishing it', async () => {
  const { app, calls, read } = setup();
  await app.create('Personal');
  assert.deepEqual(calls.slice(0, 2).map(([type]) => type), ['user', 'settings']);
  assert.equal(app.getCatalog().active_preset_id, 'user-new');
  assert.equal(read().userData.active_preset_id, 'user-new');
  assert.equal(Object.hasOwn(read().settings, 'active_parameter_preset_id'), false);
  await app.saveValues('user-new', { temperature: 1.2 });
  assert.equal(app.getCatalog().request_parameters.temperature, 1.2);
  await app.rename('user-new', 'Renamed');
  assert.equal(app.getCatalog().presets[1].name, 'Renamed');
  await app.delete('user-new');
  assert.equal(app.getCatalog().active_preset_id, 'builtin:default');
});

test('legacy preset migration is durably saved before the application becomes ready', async () => {
  let persisted;
  const { app } = setup({
    userData: { schema_version: 1, active_preset_id: '', presets: [], overrides: [] },
    legacyPresetData: { active_preset_id: 'old-creative', presets: [
      { id: 'old-creative', name: 'Old Creative', origin: 'user',
        request_parameters: { context_size: 8192, temperature: 0.3 } },
    ] },
    saveUserData: async (value) => { persisted = structuredClone(value); },
  });
  await app.ready();
  assert.equal(persisted.active_preset_id, 'old-creative');
  assert.deepEqual(persisted.presets, [{ id: 'old-creative', name: 'Old Creative',
    request_parameters: { context_size: 8192, temperature: 0.3 } }]);
  assert.equal(app.getCatalog().active_preset_id, 'old-creative');
  assert.equal(app.getCatalog().request_parameters.temperature, 0.3);
});

test('compensates user-data write when shared settings persistence fails and keeps in-memory state unchanged', async () => {
  let failures = 0; const { app, calls } = setup({ saveSettings: async (value) => {
    if (failures++ === 0) throw new Error('settings disk full');
    calls.push(['settings', value]);
  } });
  await assert.rejects(app.create('Temporary'), /disk full/);
  assert.equal(app.getCatalog().active_preset_id, 'builtin:default');
  assert.deepEqual(calls.map(([type]) => type), ['user', 'user']);
});

test('does not mutate or persist invalid names, values, or built-in edits', async () => {
  const { app, calls } = setup();
  await assert.rejects(app.create('default'), /name/i);
  await assert.rejects(app.saveValues('builtin:default', { temperature: 1 }), /built-in/i);
  await app.create('Valid'); calls.length = 0;
  await assert.rejects(app.saveValues('user-new', { context_size: 2 }), /parameters/i);
  assert.equal(calls.length, 0);
});

test('previews external model presets without writes, then saves reviewed items without changing active settings', async () => {
  const { app, calls, read } = setup();
  const preview = app.prepareImport(JSON.stringify({ id: 'source-1', name: 'Portable', params: { temperature: 0.9, system_prompt: 'ignored' } }));
  assert.equal(preview.status, 'review');
  assert.deepEqual(preview.ignored_fields, ['system_prompt']);
  assert.equal(calls.length, 0);
  const outcome = await app.saveReviewedImport(preview.review_id, preview.presets);
  assert.equal(outcome.status, 'saved');
  assert.equal(outcome.imported_count, 1);
  assert.equal(app.getCatalog().active_preset_id, 'builtin:default');
  assert.equal(read().settings.request_parameters.temperature, 0.7);
  assert.deepEqual(calls.map(([kind]) => kind), ['user']);
});

test('cancelled, stale, or forged external preset reviews do not persist data', async () => {
  const { app, calls } = setup();
  const preview = app.prepareImport(JSON.stringify({ id: 'source-1', name: 'Portable', params: { temperature: 0.9 } }));
  await assert.rejects(app.saveReviewedImport(preview.review_id, [{ ...preview.presets[0], id: 'forged' }]), /ID/i);
  assert.equal(calls.length, 0);
  assert.deepEqual(app.cancelImport(preview.review_id), { status: 'cancelled' });
  await assert.rejects(app.saveReviewedImport(preview.review_id, preview.presets), /expired/i);
  const stale = app.prepareImport(JSON.stringify({ id: 'source-2', name: 'Portable', params: { temperature: 0.8 } }));
  await app.create('Portable');
  await assert.rejects(app.saveReviewedImport(stale.review_id, stale.presets), /name/i);
});

test('skips imported ID collisions and reports an empty result without invoking review or save', async () => {
  const { app, calls } = setup();
  const source = JSON.stringify({ id: 'source-1', name: 'Portable', params: { temperature: 0.9 } });
  const first = app.prepareImport(source);
  await app.saveReviewedImport(first.review_id, first.presets);
  const duplicate = app.prepareImport(source);
  assert.deepEqual(duplicate, { status: 'empty', presets: [], skipped_count: 1, ignored_fields: [] });
  assert.equal(app.getCatalog().presets.filter((preset) => preset.name === 'Portable').length, 1);
  assert.equal(calls.filter(([kind]) => kind === 'user').length, 1);
});

test('previews name collisions with a deterministic available suffix', async () => {
  const { app } = setup();
  await app.create('Portable');
  const preview = app.prepareImport(JSON.stringify({ id: 'source-1', name: 'Portable', params: { temperature: 0.9 } }));
  assert.equal(preview.presets[0].name, 'Portable (2)');
  assert.equal(app.getCatalog().presets.some((preset) => preset.name === 'Portable (2)'), false);
});
