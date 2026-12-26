import test from 'node:test';
import assert from 'node:assert/strict';
import { registerMediaModel, selectMediaModel } from '../../src/domain/media-model-catalog.js';

const model = (id, quality, speed) => ({ id, backend: 'generator', capabilities: ['image'], platforms: ['win32'],
  version: '1', sha256: (id === 'fast' ? 'a' : 'b').repeat(64), bytes: 100, ram_bytes: 10, vram_bytes: 20,
  quality, speed, license: 'synthetic', locations: [] });
const request = { capability: 'image', platform: 'win32', backends: ['generator'], ram_bytes: 10, vram_bytes: 20 };

test('選択方式、明示指定、互換性と容量を区別する', () => {
  const models = [model('fast', 20, 95), model('best', 95, 20)];
  assert.equal(selectMediaModel(models, { ...request, mode: 'fastest' }).model.id, 'fast');
  assert.equal(selectMediaModel(models, { ...request, mode: 'highest' }).model.id, 'best');
  assert.equal(selectMediaModel(models, { ...request, mode: 'custom', modelId: 'best', vram_bytes: 19 }).reason, 'explicit_unavailable');
  assert.equal(selectMediaModel(models, { ...request, mode: 'balanced', platform: 'linux' }).reason, 'no_compatible_model');
  assert.throws(() => selectMediaModel(models, { ...request, mode: 'custom' }));
});

test('同一ハッシュの保存先を統合し、競合する識別子を拒否する', () => {
  const first = { ...model('fast', 20, 95), locations: [{ ref: '/one', owned: false }] };
  const copy = { ...first, id: 'copy', locations: [{ ref: '/two', owned: false }] };
  const result = registerMediaModel([first], copy);
  assert.equal(result.duplicate, true); assert.equal(result.id, 'fast');
  assert.equal(result.models[0].locations.length, 2);
  assert.throws(() => registerMediaModel([first], { ...first, sha256: 'c'.repeat(64) }));
  assert.throws(() => registerMediaModel([first], { ...copy, backend: 'other' }));
});
