import test from 'node:test';
import assert from 'node:assert/strict';
import { createComfyLtxWorkflow, validateLtxVideoRequest } from '../../src/domain/comfy-video-workflow.js';
import { createComfyLipSyncWorkflow, trimLipSyncAudio } from '../../src/domain/comfy-lip-sync-workflow.js';
import { createComfyWanVideoWorkflow } from '../../src/domain/comfy-wan-video-workflow.js';

const request = { prompt: 'A quiet lake', negative: '', width: 512, height: 320, frames: 17, steps: 8, seed: 123, cfg: 3 };
const assets = { checkpoint: 'a'.repeat(64) + '.safetensors', textEncoder: 'b'.repeat(64) + '.safetensors',
  prefix: 'ataraxia-12345678-1234-4234-8234-123456789abc' };

test('Wan 2.2 は開始画像を任意に使い固定ノードと検証済み資産を接続する', () => {
  const wan = { ...request, modelId: 'wan22-ti2v-5b' };
  const files = { ...assets, vae: 'c'.repeat(64) + '.safetensors' };
  const graph = createComfyWanVideoWorkflow(wan, files);
  assert.equal(graph['1'].class_type, 'UNETLoader');
  assert.equal(graph['2'].inputs.type, 'wan');
  assert.equal(graph['5'].inputs.vae_name, files.vae);
  assert.equal(graph['6'].class_type, 'Wan22ImageToVideoLatent');
  assert.equal(graph['6'].inputs.start_image, undefined);
  assert.deepEqual(graph['7'].inputs.images, ['10', 0]);
  const image = createComfyWanVideoWorkflow(wan, { ...files, referenceName: 'ataraxia-input-12345678-1234-4234-8234-123456789abc.png' });
  assert.deepEqual(image['6'].inputs.start_image, ['12', 0]);
  assert.equal(validateLtxVideoRequest(wan).modelId, wan.modelId);
  for (const change of [{ modelId: 'unknown' }, { endImage: {} }, { transform: {} }, { lipSync: {} }]) {
    assert.throws(() => validateLtxVideoRequest({ ...wan, ...change }));
  }
  assert.throws(() => createComfyWanVideoWorkflow(wan, { ...files, vae: '../vae' }));
  assert.throws(() => createComfyWanVideoWorkflow(wan, { ...files, endReferenceName: 'x' }));
});

test('LTX 動画構造は固定ノードと検証済みモデルだけを使う', () => {
  const graph = createComfyLtxWorkflow(request, assets);
  assert.equal(graph['5'].inputs.length, 17);
  assert.equal(graph['2'].inputs.type, 'ltxv');
  assert.deepEqual(graph['7'].inputs.images, ['11', 0]);
  const image = createComfyLtxWorkflow(request, { ...assets, referenceName: 'ataraxia-input-12345678-1234-4234-8234-123456789abc.png' });
  assert.equal(image['13'].class_type, 'LTXVImgToVideo');
  assert.deepEqual(image['10'].inputs.latent_image, ['13', 2]);
  for (const change of [{ frames: 16 }, { width: 513 }, { steps: 1000 }, { seed: -1 }, { prompt: '' }]) {
    assert.throws(() => createComfyLtxWorkflow({ ...request, ...change }, assets));
  }
  assert.throws(() => createComfyLtxWorkflow(request, { ...assets, textEncoder: '../model' }));
  assert.throws(() => createComfyLtxWorkflow(request, { ...assets, referenceName: '../image.png' }));
});

test('動画変換は全フレームを順序どおりガイドへ渡し不正な参照を拒否する', () => {
  const names = Array.from({ length: 17 }, (_, index) => 'ataraxia-input-' + String(index).padStart(36, '0') + '.png');
  const graph = createComfyLtxWorkflow(request, { ...assets, videoReferenceNames: names, guideStrength: 0.65 });
  const collect = ([id]) => graph[id].class_type === 'LoadImage' ? [graph[id].inputs.image]
    : [...collect(graph[id].inputs.image1), ...collect(graph[id].inputs.image2)];
  assert.equal(graph['14'].class_type, 'LTXVAddGuide');
  assert.deepEqual(collect(graph['14'].inputs.image), names);
  assert.equal(graph['14'].inputs.strength, 0.65);
  assert.throws(() => createComfyLtxWorkflow(request, { ...assets, videoReferenceNames: names.slice(1), guideStrength: 0.65 }));
  const source = { kind: 'video', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  assert.deepEqual(validateLtxVideoRequest({ ...request, transform: { source, start: 2, strength: 0.65 } }).transform,
    { source, start: 2, strength: 0.65 });
  assert.throws(() => validateLtxVideoRequest({ ...request, transform: { source, start: -1, strength: 0.65 } }));
  assert.throws(() => validateLtxVideoRequest({ ...request, image: source, transform: { source, start: 0, strength: 0.65 } }));
});

test('口唇同期は音声潜在変数を固定し、指定画像と音声だけを参照する', () => {
  const imageName = 'ataraxia-input-12345678-1234-4234-8234-123456789abc.png';
  const audioName = 'ataraxia-input-12345678-1234-4234-8234-123456789abc.wav';
  const settings = { ...request, cfg: 1 };
  const graph = createComfyLipSyncWorkflow(settings, { ...assets, imageName, audioName });
  assert.equal(graph['2'].class_type, 'LTXAVTextEncoderLoader');
  assert.equal(graph['10'].inputs.audio, audioName);
  assert.deepEqual(graph['14'].inputs, { samples: ['12', 0], mask: ['13', 0] });
  assert.equal(graph['13'].inputs.value, 0);
  assert.deepEqual(graph['15'].inputs, { video_latent: ['9', 0], audio_latent: ['14', 0] });
  assert.equal(graph['7'].class_type, 'SaveImage');
  assert.throws(() => createComfyLipSyncWorkflow(request, { ...assets, imageName, audioName }));
  assert.throws(() => createComfyLipSyncWorkflow(settings, { ...assets, imageName, audioName: '../audio.wav' }));
  const audio = { kind: 'audio', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  assert.deepEqual(validateLtxVideoRequest({ ...settings, lipSync: { audio } }).lipSync, { audio });
  assert.throws(() => validateLtxVideoRequest({ ...settings, lipSync: { audio }, continueVideo: audio }));
});

test('口唇同期音声は必要な長さだけを取り出し不足時に拒否する', () => {
  const bytes = new Uint8Array(44 + 8000 * 2), view = new DataView(bytes.buffer);
  const put = (offset, text) => bytes.set([...text].map(c => c.charCodeAt(0)), offset);
  put(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); put(8, 'WAVEfmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, 8000, true);
  view.setUint32(28, 16000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  put(36, 'data'); view.setUint32(40, 16000, true);
  const trimmed = trimLipSyncAudio(bytes, 9);
  assert.equal(trimmed.length, 44 + 2880 * 2);
  assert.equal(new DataView(trimmed.buffer).getUint32(40, true), 5760);
  assert.throws(() => trimLipSyncAudio(bytes, 33));
});
