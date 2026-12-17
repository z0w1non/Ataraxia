import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeModelParameterPresetCatalog, applyModelParameterPresetOperation,
  migrateLegacyModelParameterPresets } from '../../src/domain/model-parameter-presets.js';
import { validateModelRequestParameters } from '../../src/domain/model-request-parameters.js';

const builtIns = [
  { id: 'builtin:default', name: 'Default', name_en: 'Default', family: 'General', request_parameters: { context_size: 4096, temperature: 0.7, stop: [] } },
  { id: 'builtin:creative', name: 'Creative', name_en: 'Creative', family: 'General', request_parameters: { context_size: 4096, temperature: 1, stop: [] } },
];
const validate = (parameters) => {
  if (!Number.isInteger(parameters.context_size) || parameters.context_size < 1024) throw new RangeError('context_size');
  return structuredClone(parameters);
};
function setup() {
  const settings = { request_parameters: { context_size: 4096, temperature: 0.7, stop: [] }, active_parameter_preset_id: 'builtin:default' };
  const userData = { schema_version: 1, active_preset_id: 'builtin:default', presets: [], overrides: [] };
  return { settings, userData, initialized: initializeModelParameterPresetCatalog({ settings, builtIns, userData, validateParameters: validate }) };
}

test('initializes built-ins and preserves valid user overrides without changing the source catalog', () => {
  const { initialized } = setup();
  assert.equal(initialized.presets.length, 2);
  assert.equal(initialized.presets[0].origin, 'builtin');
  assert.equal(initialized.activePresetId, 'builtin:default');
  const source = structuredClone(builtIns);
  initializeModelParameterPresetCatalog({ settings: { request_parameters: source[0].request_parameters }, builtIns: source,
    userData: { schema_version: 1, active_preset_id: 'builtin:creative', presets: [], overrides: [{ id: 'builtin:creative', name: 'Creative local' }] }, validateParameters: validate });
  assert.equal(source[1].name, 'Creative');
});

test('loads a saved user preset with a one-token generation limit', () => {
  const userData = { schema_version: 1, active_preset_id: 'builtin:default',
    presets: [{ id: 'legacy-current', name: '以前の共有設定', request_parameters: { max_tokens: 1 } }], overrides: [] };
  const initialized = initializeModelParameterPresetCatalog({
    settings: { request_parameters: { context_size: 4096, max_tokens: 1 } },
    builtIns: [{ id: 'builtin:default', name: 'Default', request_parameters: { max_tokens: 2048 } }],
    userData, validateParameters: validateModelRequestParameters,
  });
  assert.equal(initialized.presets.find(({ id }) => id === 'legacy-current').request_parameters.max_tokens, 1);
  assert.equal(initialized.activePresetId, 'builtin:default');
});

test('migrates legacy shared parameters into a personal preset instead of replacing them with a built-in', () => {
  const settings = { request_parameters: { context_size: 8192, temperature: 0.42, stop: ['END'] } };
  const state = initializeModelParameterPresetCatalog({ settings, builtIns, validateParameters: validate });
  assert.equal(state.presets.at(-1).name, '以前の共有設定');
  assert.equal(state.activePresetId, state.presets.at(-1).id);
  assert.deepEqual(state.settings.request_parameters, settings.request_parameters);
});

test('旧KoboldCpp presetをユーザー保存catalogへ移し、有効IDと既存内容を保つ', () => {
  const currentUserData = { schema_version: 1, active_preset_id: 'existing-user', presets: [
    { id: 'existing-user', name: 'Existing', request_parameters: { temperature: 0.8 } },
  ], overrides: [] };
  const migrated = migrateLegacyModelParameterPresets({
    legacyPresetData: { active_preset_id: 'old-creative', presets: [
      { id: 'old-creative', name: 'Old Creative', origin: 'user', request_parameters: { context_size: 8192, temperature: 0.3 } },
      { id: 'builtin:default', name: 'Old Built-in', origin: 'builtin', request_parameters: { context_size: 4096, temperature: 0.6 } },
    ] },
    userData: currentUserData,
    builtIns,
    validateParameters: validateModelRequestParameters,
  });
  assert.equal(migrated.changed, true);
  assert.equal(migrated.userData.active_preset_id, 'existing-user', '既存の明示的なactive presetを優先する');
  assert.deepEqual(migrated.userData.presets, [
    { id: 'existing-user', name: 'Existing', request_parameters: { temperature: 0.8 } },
    { id: 'old-creative', name: 'Old Creative', request_parameters: { context_size: 8192, temperature: 0.3 } },
  ]);
  assert.deepEqual(migrated.userData.overrides, []);
  assert.deepEqual(currentUserData.presets, [
    { id: 'existing-user', name: 'Existing', request_parameters: { temperature: 0.8 } },
  ], 'migration does not mutate existing user data');
});

test('creates, renames, selects, saves, and deletes user presets while protecting built-ins', () => {
  const { initialized } = setup();
  let state = applyModelParameterPresetOperation(initialized, { type: 'create', id: 'user-a', name: 'Personal' }, { validateParameters: validate });
  assert.equal(state.activePresetId, 'user-a');
  state = applyModelParameterPresetOperation(state, { type: 'save-values', id: 'user-a', values: { temperature: 1.2 } }, { validateParameters: validate });
  assert.equal(state.settings.request_parameters.temperature, 1.2);
  state = applyModelParameterPresetOperation(state, { type: 'rename', id: 'user-a', name: 'Personal v2' }, { validateParameters: validate });
  state = applyModelParameterPresetOperation(state, { type: 'select', id: 'builtin:creative' }, { validateParameters: validate });
  assert.equal(state.settings.request_parameters.temperature, 1);
  assert.throws(() => applyModelParameterPresetOperation(state, { type: 'save-values', id: 'builtin:creative', values: { temperature: 1.1 } }, { validateParameters: validate }), /built-in/i);
  state = applyModelParameterPresetOperation(state, { type: 'delete', id: 'user-a' }, { validateParameters: validate });
  assert.equal(state.activePresetId, 'builtin:creative');
  assert.equal(state.settings.request_parameters.temperature, 1);
});

test('rejects duplicate names, builtin namespace collisions, and invalid parameter values without mutation', () => {
  const { initialized } = setup();
  assert.throws(() => applyModelParameterPresetOperation(initialized, { type: 'create', id: 'user-a', name: 'default' }, { validateParameters: validate }), /name/i);
  assert.throws(() => applyModelParameterPresetOperation(initialized, { type: 'create', id: 'builtin:bad', name: 'User' }, { validateParameters: validate }), /ID/i);
  assert.throws(() => applyModelParameterPresetOperation(initialized, { type: 'create', id: 'user-a', name: 'User', requestParameters: { context_size: 2 } }, { validateParameters: validate }), /context_size/);
  assert.equal(initialized.presets.length, 2);
});
