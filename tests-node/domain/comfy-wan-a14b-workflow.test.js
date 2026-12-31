import test from 'node:test';
import assert from 'node:assert/strict';
import { createComfyWanA14BWorkflow } from '../../src/domain/comfy-wan-a14b-workflow.js';
import { validateLtxVideoRequest } from '../../src/domain/comfy-video-workflow.js';

const file = char => char.repeat(64) + '.safetensors';
const request = { modelId: 'wan22-a14b', prompt: 'sample', negative: '', width: 512, height: 320,
  frames: 17, steps: 8, seed: 1, cfg: 3 };
const assets = { highModel: file('a'), lowModel: file('b'), textEncoder: file('c'), vae: file('d'),
  prefix: 'ataraxia-12345678-1234-4234-8234-123456789abc',
  referenceName: 'ataraxia-input-12345678-1234-4234-8234-123456789abc.png', splitStep: 4,
  pairs: [{ high: file('e'), low: file('f'), highStrength: 0.8, lowStrength: 1 }] };

test('A14B の生成条件は資産 ID と切替位置を検証して保持する', () => {
  const wanA14b = { mode: 'i2v', highId: 'high-model', lowId: 'low-model', encoderId: 'encoder', vaeId: 'vae', splitStep: 4,
    pairs: [{ highId: 'high-lora', lowId: 'low-lora', highStrength: 0.8, lowStrength: 1 }] };
  assert.deepEqual(validateLtxVideoRequest({ ...request, wanA14b }).wanA14b, wanA14b);
  assert.throws(() => validateLtxVideoRequest({ ...request, wanA14b: { ...wanA14b, lowId: wanA14b.highId } }));
  assert.throws(() => validateLtxVideoRequest({ ...request, wanA14b: { ...wanA14b, splitStep: 8 } }));
});

test('A14B は H/L の LoRA とサンプリング区間を分離する', () => {
  const graph = createComfyWanA14BWorkflow(request, assets);
  assert.equal(graph['9'].class_type, 'WanImageToVideo');
  assert.deepEqual(graph['100'].inputs, { model: ['1', 0], lora_name: file('e'), strength_model: 0.8 });
  assert.deepEqual(graph['101'].inputs, { model: ['2', 0], lora_name: file('f'), strength_model: 1 });
  assert.equal(graph['11'].inputs.end_at_step, graph['12'].inputs.start_at_step);
  assert.equal(graph['11'].inputs.return_with_leftover_noise, 'enable');
  assert.equal(graph['12'].inputs.add_noise, 'disable');
  assert.deepEqual(graph['12'].inputs.latent_image, ['11', 0]);
});

test('不足した H/L と不正な切替を拒否する', () => {
  for (const change of [{ lowModel: assets.highModel }, { splitStep: 8 }, { pairs: [{ high: file('e') }] },
    { referenceName: undefined }]) {
    assert.throws(() => createComfyWanA14BWorkflow(request, { ...assets, ...change }));
  }
  const graph = createComfyWanA14BWorkflow(request, { ...assets, mode: 't2v', referenceName: undefined, pairs: [] });
  assert.equal(graph['9'].class_type, 'EmptyHunyuanLatentVideo');
});
