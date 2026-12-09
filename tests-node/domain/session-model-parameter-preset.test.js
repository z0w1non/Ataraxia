import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySessionModelParameterPreset,
  readSessionModelParameterPreset,
  setSessionModelParameterPreset,
} from '../../src/domain/session-model-parameter-preset.js';

const validate = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)
      || !Number.isSafeInteger(value.context_size) || value.context_size < 1024
      || Object.values(value).some((item) => typeof item === 'number' && !Number.isFinite(item))) throw new TypeError('invalid parameters');
  return structuredClone(value);
};
const snapshot = { id: 'preset-old', name: 'Old library item', request_parameters: { context_size: 8192, max_tokens: 1024, temperature: 0.4 } };

test('reads and stores an immutable validated preset snapshot without changing shared settings', () => {
  const original = { artifact_type: 'session', id: 'session-a', title: 'Session' };
  const updated = setSessionModelParameterPreset(original, snapshot, { validateParameters: validate });
  assert.equal(original.active_parameter_preset_id, undefined);
  assert.deepEqual(readSessionModelParameterPreset(updated, { validateParameters: validate }), snapshot);
  assert.deepEqual(setSessionModelParameterPreset(updated, null, { validateParameters: validate }), original);
  assert.notEqual(updated.parameter_preset_snapshot.request_parameters, snapshot.request_parameters);
});

test('treats missing selection as default and rejects partial, mismatched, or invalid snapshots', () => {
  assert.equal(readSessionModelParameterPreset({ artifact_type: 'session' }, { validateParameters: validate }), null);
  assert.throws(() => readSessionModelParameterPreset({ active_parameter_preset_id: 'preset-old' }, { validateParameters: validate }), /snapshot/i);
  assert.throws(() => readSessionModelParameterPreset({ active_parameter_preset_id: 'another', parameter_preset_snapshot: snapshot }, { validateParameters: validate }), /match/i);
  assert.throws(() => readSessionModelParameterPreset({ active_parameter_preset_id: 'preset-old', parameter_preset_snapshot: { ...snapshot, request_parameters: { context_size: 2 } } }, { validateParameters: validate }), /parameters/i);
  assert.throws(() => setSessionModelParameterPreset({ artifact_type: 'not-session' }, snapshot, { validateParameters: validate }), /session/i);
});

test('applies a selected session snapshot to effective generation parameters and preserves shared defaults', () => {
  const shared = { override: { context_size: 4096, max_tokens: 2048, temperature: 0.8 }, protocol: 'koboldcpp' };
  const selected = applySessionModelParameterPreset(shared, snapshot, { validateParameters: validate });
  assert.deepEqual(selected.override, snapshot.request_parameters);
  assert.equal(shared.override.temperature, 0.8);
  assert.deepEqual(applySessionModelParameterPreset(shared, null, { validateParameters: validate }), shared);
});
