import test from 'node:test';
import { classifyModelStructure } from '../../src/domain/model-structure-classification.js';
import assert from 'node:assert/strict';
import { registerMediaModel, selectMediaModel, validateMediaModel, mediaModelMemoryRequirements } from '../../src/domain/media-model-catalog.js';

const context = { benchmark_id: 'image-test-v1', capability: 'image', environment_sha256: 'a'.repeat(64),
  settings_sha256: 'b'.repeat(64), evaluator_id: 'local-vision-v1' };
const measurement = (quality, duration_ms) => ({ ...context, quality, duration_ms, measured_at: '2026-12-31T00:00:00Z' });

const model = (id, quality, speed) => ({ id, backend: 'generator', capabilities: ['image'], platforms: ['win32'],
  version: '1', sha256: (id === 'fast' ? 'a' : 'b').repeat(64), bytes: 100, ram_bytes: 10, vram_bytes: 20,
  quality, speed, license: 'synthetic', locations: [] });
const request = { capability: 'image', platform: 'win32', backends: ['generator'], ram_bytes: 10, vram_bytes: 20 };

test('選択方式、明示指定、互換性と容量を区別する', () => {
  const models = [{ ...model('fast', 20, 95), measurements: [measurement(20, 10)] },
    { ...model('best', 95, 20), measurements: [measurement(95, 50)] }];
  const measured = { ...request, measurement_context: context };
  assert.equal(selectMediaModel(models, { ...measured, mode: 'fastest' }).model.id, 'fast');
  assert.equal(selectMediaModel(models, { ...measured, mode: 'highest' }).model.id, 'best');
  assert.equal(selectMediaModel(models, { ...request, mode: 'custom', modelId: 'best', vram_bytes: 19 }).reason, 'explicit_unavailable');
  assert.equal(selectMediaModel(models, { ...request, mode: 'balanced', platform: 'linux' }).reason, 'no_compatible_model');
  assert.throws(() => selectMediaModel(models, { ...request, mode: 'custom' }));
});

test('未測定値や異なる環境の測定を品質順位に使用しない', () => {
  const models = [{ ...model('fast', 100, 100), measurements: [measurement(100, 1)] }, model('best', 1, 1)];
  const result = selectMediaModel(models, { ...request, mode: 'highest',
    measurement_context: { ...context, environment_sha256: 'c'.repeat(64) } });
  assert.equal(result.reason, 'unmeasured_fallback');
  const unknown = { ...model('fast'), version: null, license: null, ram_bytes: null, vram_bytes: null };
  assert.doesNotThrow(() => validateMediaModel(unknown));
  assert.equal(mediaModelMemoryRequirements(unknown).memory_estimated, true);
  assert.ok(mediaModelMemoryRequirements(unknown).ram_bytes > 0);
  assert.throws(() => validateMediaModel({ ...unknown, measurements: [{ ...measurement(20, 10), duration_ms: -1 }] }));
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


test('静的なテンソル構造から用途候補を推定し曖昧な構造は保留する', async () => {
  const classify = classifyModelStructure;
  const kinds = input => classify(input).candidates.map(item => item.kind);
  assert.deepEqual(kinds({ format: 'gguf', tensorNames: ['token_embd.weight', 'blk.0.attn_q.weight'] }), ['main']);
  assert.deepEqual(kinds({ format: 'gguf', metadata: { 'general.architecture': 'bert' } }), ['embedding']);
  assert.deepEqual(kinds({ format: 'gguf', metadata: { 'general.architecture': 'whisper' } }), ['transcription']);
  assert.deepEqual(kinds({ format: 'gguf', metadata: { 'general.type': 'adapter' } }), ['lora']);
  for (const [names, expected] of [
    [['x.lora_A.weight', 'x.lora_B.weight'], 'lora'],
    [['input_hint_block.0.weight', 'zero_convs.0.weight'], 'controlnet'],
    [['model.diffusion_model.input_blocks.0.weight', 'model.diffusion_model.attn.weight'], 'image-diffusion'],
    [['model.diffusion_model.input_blocks.0.weight', 'model.diffusion_model.attn.weight',
      'cond_stage_model.transformer.weight', 'first_stage_model.encoder.weight'], 'image-checkpoint'],
    [['model.diffusion_model.input_blocks.0.weight', 'model.diffusion_model.temporal.weight'], 'video'],
    [['image_encoder.patch_embed.weight', 'mask_decoder.weight'], 'segmentation'],
    [['rrdb.0.weight', 'conv_up.weight'], 'upscale'],
    [['encoder.conv1.weight', 'decoder.self_attn.weight'], 'transcription'],
    [['encoder.weight', 'decoder.weight', 'quant_conv.weight'], 'vae'],
    [['generator.weight', 'ups.0.weight'], 'speech'],
    [['shared.weight', 'encoder.block.0.weight'], 'text-encoder'],
  ]) assert.deepEqual(kinds({ format: 'safetensors', tensorNames: names }), [expected]);
  assert.deepEqual(kinds({ format: 'safetensors', tensorNames: ['weight'] }), []);
  assert.deepEqual(kinds({ format: 'gguf', metadata: { 'general.architecture': 'llama', 'llama.pooling_type': 0 },
    tensorNames: ['token_embd.weight', 'blk.0.attn_q.weight'] }), ['main']);
});
