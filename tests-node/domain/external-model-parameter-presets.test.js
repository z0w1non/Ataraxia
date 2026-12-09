import test from 'node:test';
import assert from 'node:assert/strict';
import { convertExternalModelParameterPresets } from '../../src/domain/external-model-parameter-presets.js';

const validate = (values) => {
  const ranges = { temperature: [0, 5], top_p: [0, 1], top_k: [0, 1000], max_tokens: [1, 100000], seed: [-1, 2147483647],
    presence_penalty: [-2, 2], frequency_penalty: [-2, 2], repetition_penalty: [0, 10] };
  for (const [key, value] of Object.entries(values)) {
    if ((!ranges[key] && key !== 'stop') || (typeof value !== 'number' && !(key === 'stop' && Array.isArray(value)))
        || (key === 'stop' && value.some((item) => typeof item !== 'string'))
        || (ranges[key] && (!Number.isFinite(value) || value < ranges[key][0] || value > ranges[key][1]))) throw new RangeError(key);
  }
  return structuredClone(values);
};

test('Open WebUI converts supported values, normalizes stop strings, and reports unsupported fields only', () => {
  const result = convertExternalModelParameterPresets(JSON.stringify([
    { id: 'Model-A', name: ' Writer ', params: { temperature: 0.8, top_k: 30, stop: 'END, STOP', system_prompt: 'private' } },
    { id: 'model-b', name: 'writer', params: { max_tokens: 2048 } },
  ]), { validateParameters: validate });
  assert.equal(result.presets.length, 2);
  assert.match(result.presets[0].id, /^openwebui-[a-f0-9]{24}$/);
  assert.equal(result.presets[0].name, 'Writer');
  assert.deepEqual(result.presets[0].request_parameters, { temperature: 0.8, top_k: 30, stop: ['END', 'STOP'] });
  assert.equal(result.presets[1].name, 'writer (2)');
  assert.deepEqual(result.ignored_fields, ['system_prompt']);
});

test('LM Studio maps explicit fields, ignores disabled optional values, and derives stable IDs from identifiers', () => {
  const json = JSON.stringify({ name: 'Reasoning', identifier: 'id-1', systemPrompt: 'private', operation: { fields: [
    { key: 'llm.prediction.temperature', value: 0.65 },
    { key: 'llm.prediction.llama.repeatPenalty', value: { checked: true, value: 1.1 } },
    { key: 'llm.prediction.seed', value: { checked: false, value: 123 } },
    { key: 'unknown.field', value: 'private' },
  ] } });
  const first = convertExternalModelParameterPresets(json, { validateParameters: validate });
  const second = convertExternalModelParameterPresets(json.replace('Reasoning', 'Renamed'), { validateParameters: validate });
  assert.deepEqual(first.presets[0].request_parameters, { temperature: 0.65, repetition_penalty: 1.1 });
  assert.equal(first.presets[0].id, second.presets[0].id);
  assert.equal(first.presets[0].name, 'Reasoning');
  assert.deepEqual(first.ignored_fields, ['identifier', 'llm.prediction.seed', 'systemPrompt', 'unknown.field']);
});

test('rejects oversized, malformed, ambiguous, and excessive source documents', () => {
  assert.throws(() => convertExternalModelParameterPresets('', { validateParameters: validate }), /empty/i);
  assert.throws(() => convertExternalModelParameterPresets('x'.repeat(4_194_305), { validateParameters: validate }), /4 MiB/i);
  assert.throws(() => convertExternalModelParameterPresets('{', { validateParameters: validate }), /JSON/i);
  assert.throws(() => convertExternalModelParameterPresets(JSON.stringify([{ id: 'x', name: 'x', params: {} },
    { id: 'X', name: 'y', params: { temperature: 1 } }]), { validateParameters: validate }), /IDs/i);
  assert.throws(() => convertExternalModelParameterPresets(JSON.stringify(Array.from({ length: 65 }, (_, index) => ({
    id: `id-${index}`, name: `name-${index}`, params: { temperature: 1 },
  }))), { validateParameters: validate }), /64/i);
  assert.throws(() => convertExternalModelParameterPresets(JSON.stringify({ name: 'x', operation: { fields: Array.from({ length: 513 }, (_, index) => ({ key: `x-${index}`, value: index })) } }), { validateParameters: validate }), /512/i);
  assert.throws(() => convertExternalModelParameterPresets(JSON.stringify({ name: 'x', operation: { fields: [
    { key: 'llm.prediction.temperature', value: 0.5 }, { key: 'llm.prediction.temperature', value: 0.9 },
  ] } }), { validateParameters: validate }), /duplicate/i);
});

test('invalid compatible values are omitted and sources without portable values yield no presets', () => {
  const result = convertExternalModelParameterPresets(JSON.stringify({ id: 'x', name: 'X', params: {
    temperature: 99, system_prompt: 'private',
  } }), { validateParameters: validate });
  assert.deepEqual(result.presets, []);
  assert.deepEqual(result.ignored_fields, ['model_without_portable_parameters', 'system_prompt', 'temperature']);
});
