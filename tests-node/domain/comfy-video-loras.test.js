import test from 'node:test';
import assert from 'node:assert/strict';
import { createComfyLtxWorkflow, validateLtxVideoRequest } from '../../src/domain/comfy-video-workflow.js';
import { createComfyWanVideoWorkflow } from '../../src/domain/comfy-wan-video-workflow.js';
import { createComfyLipSyncWorkflow } from '../../src/domain/comfy-lip-sync-workflow.js';

const request = { prompt: 'landscape', width: 512, height: 320, frames: 17, steps: 8, seed: 1, cfg: 1 };
const assets = { checkpoint: 'a'.repeat(64) + '.safetensors', textEncoder: 'b'.repeat(64) + '.safetensors',
  vae: 'c'.repeat(64) + '.safetensors', prefix: 'ataraxia-12345678-1234-4234-8234-123456789abc',
  imageName: 'ataraxia-input-12345678-1234-4234-8234-123456789abc.png',
  audioName: 'ataraxia-input-12345678-1234-4234-8234-123456789abc.wav' };

test('Wan、LTX、口唇同期は任意個の検証済みLoRAを指定順に接続する', () => {
  const loras = Array.from({ length: 30 }, (_, index) => ({
    id: 'lora-' + index, strength: (index % 5 - 2) / 2, filename: index.toString(16).padStart(64, '0') + '.safetensors'
  }));
  const input = { ...request, loras: loras.map(({ id, strength }) => ({ id, strength })) };
  assert.deepEqual(validateLtxVideoRequest(input).loras, input.loras);
  for (const [create, extra, sampler] of [
    [createComfyLtxWorkflow, {}, '10'],
    [createComfyWanVideoWorkflow, { modelId: 'wan22-ti2v-5b' }, '8'],
    [createComfyLipSyncWorkflow, {}, '19']
  ]) {
    const options = create === createComfyWanVideoWorkflow
      ? { checkpoint: assets.checkpoint, textEncoder: assets.textEncoder, vae: assets.vae, prefix: assets.prefix, loras }
      : { ...assets, loras };
    const graph = create({ ...input, ...extra }, options);
    let previous = ['1', 0];
    for (const [index, asset] of loras.entries()) {
      const id = String(100000 + index);
      assert.equal(graph[id].class_type, 'LoraLoaderModelOnly');
      assert.deepEqual(graph[id].inputs, { model: previous, lora_name: asset.filename, strength_model: asset.strength });
      previous = [id, 0];
    }
    assert.deepEqual(graph[sampler].inputs.model, previous);
    assert.throws(() => create({ ...input, ...extra }, { ...assets, loras: loras.slice(1) }));
  }
  assert.throws(() => validateLtxVideoRequest({ ...request, loras: [{ id: 'x', strength: 3 }] }));
});
