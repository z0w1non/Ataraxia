import test from 'node:test';
import assert from 'node:assert/strict';
import { createComfyVideoGeneration } from '../../src/application/comfy-video-generation.js';
import { createManagedVideoGeneration } from '../../src/composition/managed-video-generation.js';
import { createMediaResourceCoordinator } from '../../src/application/media-resource-coordinator.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

const settings = { prompt: 'Synthetic', width: 512, height: 320, frames: 9, steps: 8, seed: 1, cfg: 3 };
const image = { kind: 'image', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
const video = { ...image, kind: 'video' };

test('A14B は指定した高低モデルと LoRA を用途別に照合して配置する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd()), selected = [], staged = [];
  try {
    const runtime = createManagedVideoGeneration({ directory: isolated.root,
      installer: { inspect: async () => assert.fail('unexpected fixed model') },
      catalog: { select: async ({ modelId, capability }) => {
        selected.push([modelId, capability]);
        return { model: { id: modelId, sha256: 'a'.repeat(64), bytes: 1, ram_bytes: 1, vram_bytes: 1,
          locations: [{ ref: modelId }] } };
      } },
      backendManager: { acquire: async () => { throw new Error('stop before backend'); } },
      resourceCoordinator: { acquireMedia: async () => ({ release: async () => {} }) },
      checkCapacity: async () => ({ status: 'available', gpu_ids: ['GPU-123'] }),
      stageCheckpoint: async ({ ref, kind }) => { staged.push([ref, kind]); return 'a'.repeat(64) + '.safetensors'; },
      ffmpeg: process.execPath, ffprobe: process.execPath, canReadImage: () => false });
    const wanA14b = { mode: 't2v', highId: 'high', lowId: 'low', encoderId: 'encoder', vaeId: 'vae', splitStep: 4,
      pairs: [{ highId: 'high-lora', lowId: 'low-lora', highStrength: 1, lowStrength: 0.5 }] };
    await assert.rejects(runtime.generate({ ...settings, modelId: 'wan22-a14b', wanA14b }), /stop before backend/u);
    assert.deepEqual(selected.map(item => item[1]), ['wan-high', 'wan-low', 'wan-encoder', 'wan-vae', 'video-lora', 'video-lora']);
    assert.deepEqual(staged.map(item => item[1]), ['diffusion_model', 'diffusion_model', 'text_encoder', 'vae', 'lora', 'lora']);
  } finally { isolated.cleanup(); }
});

test('動画LoRAは全資産の照合後に配置し未検証資産があれば起動しない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd()), selected = [], staged = [];
  try {
    const runtime = createManagedVideoGeneration({ directory: isolated.root,
      installer: { inspect: async () => ({ directory: isolated.root }) },
      catalog: { select: async query => {
        selected.push(query.modelId);
        return query.modelId === 'first' ? { model: { sha256: 'a'.repeat(64), bytes: 1,
          locations: [{ ref: 'synthetic' }], ram_bytes: 1, vram_bytes: 1 } } : { model: null };
      } },
      backendManager: { acquire: async () => assert.fail('unexpected backend') },
      resourceCoordinator: { acquireMedia: async () => assert.fail('unexpected resources') },
      checkCapacity: async () => assert.fail('unexpected capacity check'),
      stageCheckpoint: async item => { staged.push(item); }, ffmpeg: process.execPath, ffprobe: process.execPath,
      canReadImage: () => false });
    await assert.rejects(runtime.generate({ ...settings, loras: [{ id: 'first', strength: 1 }, { id: 'missing', strength: 0.5 }] }), /verified video LoRA/u);
    assert.deepEqual(selected, ['first', 'missing']);
    assert.deepEqual(staged, []);
  } finally { isolated.cleanup(); }
});

test('Wan 動画は拡散モデル、エンコーダー、VAE を個別に照合して配置する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd()), inspected = [], staged = [], stages = [];
  try {
    const runtime = createManagedVideoGeneration({ directory: isolated.root,
      installer: { inspect: async id => { inspected.push(id); return { directory: isolated.root }; } },
      backendManager: { acquire: async () => { throw new Error('stop before backend'); } },
      resourceCoordinator: { acquireMedia: async () => ({ offloaded: true, release: async () => {} }) },
      checkCapacity: async () => ({ status: 'available', gpu_ids: ['GPU-123'] }),
      stageCheckpoint: async descriptor => { staged.push(descriptor.kind); return 'staged'; },
      ffmpeg: process.execPath, ffprobe: process.execPath, canReadImage: () => true });
    await assert.rejects(runtime.generate({ ...settings, modelId: 'wan22-ti2v-5b' }, {
      reportStage: async stage => { stages.push(stage); }
    }), /stop before backend/u);
    assert.deepEqual(inspected, ['wan22-ti2v-5b', 'wan22-umt5-fp8', 'wan22-vae']);
    assert.deepEqual(staged, ['diffusion_model', 'text_encoder', 'vae']);
    assert.deepEqual(stages, ['checking', 'preparing', 'starting', 'restoring']);
  } finally { isolated.cleanup(); }
});

test('動画の容量待ちは観測結果を返し、モデル配置と起動を行わない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const assessment = { status: 'insufficient', gpu_state: 'contended', checks: [
      { kind: 'ram', status: 'available' }, { kind: 'vram', status: 'insufficient' },
      { kind: 'destination', status: 'available' }
    ] };
    const coordinator = createMediaResourceCoordinator({ getPolicy: () => 'automatic', getIntent: () => '', confirm: async () => false });
    const runtime = createManagedVideoGeneration({ directory: isolated.root,
      installer: { inspect: async () => ({}) }, backendManager: { acquire: async () => assert.fail('unexpected backend') },
      resourceCoordinator: coordinator, checkCapacity: async () => assessment,
      stageCheckpoint: async () => assert.fail('unexpected staging'), ffmpeg: process.execPath, ffprobe: process.execPath,
      canReadImage: () => false });
    await assert.rejects(runtime.generate(settings), error => error.code === 'MEDIA_CAPACITY_UNAVAILABLE' && error.assessment === assessment);
  } finally { isolated.cleanup(); }
});

test('口唇同期は選択音声を保存まで再照合し、取消時に成果を保存しない', async () => {
  const bytes = new Uint8Array(44 + 8000 * 2), view = new DataView(bytes.buffer);
  const put = (offset, text) => bytes.set([...text].map(c => c.charCodeAt(0)), offset);
  put(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); put(8, 'WAVEfmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, 8000, true);
  view.setUint32(28, 16000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  put(36, 'data'); view.setUint32(40, 16000, true);
  const audio = { ...image, kind: 'audio' }, events = [];
  let revoked = false;
  const generate = createComfyVideoGeneration({ createId: () => image.id,
    readImage: async () => ({ sha256: image.sha256, bytes: new Uint8Array([1]) }),
    readAudio: async () => ({ sha256: revoked ? 'b'.repeat(64) : audio.sha256, bytes }),
    stageReference: async (_bytes, options) => ({ name: options.kind === 'audio' ? 'audio.wav' : 'image.png',
      release: async () => events.push('release') }),
    withBackend: async (options, action) => {
      assert.equal(options.lipSync, true);
      return action({ model: { id: 'ltx-23-distilled-fp8' }, backend: {
        submitVideo: async (_connection, _settings, assets) => {
          assert.equal(assets.referenceName, 'image.png'); assert.equal(assets.audioName, 'audio.wav'); return 'owned';
        }, waitVideo: async () => [], cancelOwned: async () => {} } });
    },
    frames: { begin: async () => ({}), add: async () => {}, attachAudio: async () => events.push('audio'),
      finish: async () => ({}), release: async () => events.push('frames-release') },
    save: async value => { assert.deepEqual(value.generation.lipSync, { audio }); events.push('save'); return video; } });
  const input = { ...settings, cfg: 1, image, lipSync: { audio } };
  assert.deepEqual(await generate(input), video);
  assert.ok(events.includes('audio') && events.includes('save'));
  events.length = 0;
  let reads = 0;
  // 保存直前の再照合で変更された状態を再現する。
  const cancelGenerate = createComfyVideoGeneration({ createId: () => image.id,
    readImage: async () => ({ sha256: image.sha256, bytes }), readAudio: async () => ({ sha256: ++reads > 1 ? 'b'.repeat(64) : audio.sha256, bytes }),
    stageReference: async () => ({ name: 'stage', release: async () => {} }),
    withBackend: async (_options, action) => action({ model: {}, backend: { submitVideo: async () => 'owned', waitVideo: async () => [] } }),
    frames: { begin: async () => ({}), add: async () => {}, attachAudio: async () => {}, finish: async () => ({}), release: async () => {} },
    save: async () => { events.push('unexpected-save'); } });
  await assert.rejects(cancelGenerate(input), /Audio reference changed/u);
  assert.ok(!events.includes('unexpected-save'));
});

test('動画生成は参照と全フレームを検証して保存し、所有資源を解放する', async () => {
  const events = [];
  const generate = createComfyVideoGeneration({
    createId: () => image.id,
    readImage: async () => ({ sha256: image.sha256, bytes: Buffer.from('image') }),
    stageReference: async () => ({ name: 'ataraxia-input-' + image.id + '.png', release: async () => events.push('reference-release') }),
    async withBackend(_settings, action) {
      return action({ connection: {}, checkpoint: 'model', textEncoder: 'encoder',
        model: { id: 'ltxv-2b-098-fp8', version: '0.9.8', sha256: image.sha256, encoderSha256: image.sha256 }, backend: {
          async submitVideo() { events.push('submit'); return 'prompt'; },
          async waitVideo() { return ['first', 'last']; },
          async read(_connection, ref) { return Buffer.from(ref); },
          async cancelOwned() { events.push('cancel'); }
        } });
    },
    frames: { async begin() { return { file: 'owned' }; }, async add() { events.push('frame'); },
      async finish() { return {}; }, async release() { events.push('frames-release'); } },
    async save(input) { assert.equal(input.generation.image.id, image.id); assert.equal(input.generation.modelVersion, '0.9.8'); events.push('save'); return video; }
  });
  assert.deepEqual(await generate({ ...settings, image }), video);
  assert.deepEqual(events, ['submit', 'frame', 'frame', 'save', 'frames-release', 'reference-release']);
});

test('動画生成の失敗は所有する未完了依頼だけを取消す', async () => {
  const events = [];
  const generate = createComfyVideoGeneration({ createId: () => image.id, readImage: async () => ({}),
    stageReference: async () => ({}), save: async () => { events.push('save'); },
    frames: { begin() {}, add() {}, finish() {}, release() {} },
    async withBackend(_settings, action) { return action({ backend: {
      submitVideo: async () => 'owned', waitVideo: async () => { throw new Error('failed'); },
      cancelOwned: async id => events.push(id)
    } }); } });
  await assert.rejects(generate(settings), /failed/u);
  assert.deepEqual(events, ['owned']);
});

test('動画の末尾を参照して生成し、派生元を再確認して保存する', async () => {
  const events = [];
  const generate = createComfyVideoGeneration({ createId: () => image.id,
    readImage: async () => { throw new Error('unexpected image'); },
    async readVideoFrame(ref, options) {
      assert.equal(ref.kind, 'video'); events.push(options.verifyOnly ? 'verify' : 'frame');
      return { sha256: ref.sha256, ...(options.verifyOnly ? {} : { bytes: Buffer.from('frame') }) };
    },
    async stageReference(bytes) { assert.equal(bytes.toString(), 'frame'); return { name: 'frame', release: async () => {} }; },
    async withBackend(_settings, action) { return action({ model: {}, backend: {
      async submitVideo(_connection, _settings, options) { assert.equal(options.referenceName, 'frame'); return 'owned'; },
      async waitVideo() { return []; } } }); },
    frames: { begin: async () => ({}), add: async () => {}, finish: async () => ({}), release: async () => {} },
    async save(input) { assert.deepEqual(input.parent, video); events.push('save'); return video; } });
  await generate({ ...settings, continueVideo: video });
  assert.deepEqual(events, ['frame', 'verify', 'save']);
  await assert.rejects(generate({ ...settings, image, continueVideo: video }));
});

test('動画変換は全参照フレームを解放し権限変更時に保存しない', async () => {
  const released = []; let count = 0, revoked = false, saved = false;
  const generate = createComfyVideoGeneration({ createId: () => image.id, readImage: async () => ({}),
    readVideoGuide: async () => ({ sha256: video.sha256, frames: Array.from({ length: 9 }, () => Buffer.from('frame')) }),
    readVideoFrame: async () => ({ sha256: revoked ? 'b'.repeat(64) : video.sha256 }),
    stageReference: async () => { const name = 'frame-' + count++; return { name, release: async () => released.push(name) }; },
    withBackend: async (_settings, action) => action({ model: {}, backend: {
      submitVideo: async (_connection, _settings, options) => {
        assert.equal(options.videoReferenceNames.length, 9); assert.equal(options.guideStrength, 0.6); return 'owned';
      }, waitVideo: async () => [] } }),
    frames: { begin: async () => ({}), add: async () => {}, finish: async () => ({}), release: async () => {} },
    save: async input => { saved = true; assert.deepEqual(input.parent, video); assert.deepEqual(input.generation.transform, { start: 1, strength: 0.6 }); return video; } });
  const request = { ...settings, transform: { source: video, start: 1, strength: 0.6 } };
  await generate(request); assert.equal(released.length, 9); assert.equal(saved, true);
  revoked = true; saved = false;
  await assert.rejects(generate(request), /guide changed/u); assert.equal(saved, false); assert.equal(released.length, 18);
});

test('GPU資源を共有する動画生成は許可枠まで独立して実行し失敗時に枠を解放する', async () => {
  let release, entered = 0, saved = 0, fail = false;
  const gate = new Promise(resolve => { release = resolve; });
  const generate = createComfyVideoGeneration({ maxConcurrent: 2, createId: () => image.id,
    readImage: async () => ({}), stageReference: async () => ({}),
    async withBackend(_settings, action) {
      entered++; await gate;
      if (fail) throw new Error('synthetic failure');
      return action({ model: {}, backend: { submitVideo: async () => 'owned', waitVideo: async () => [] } });
    },
    frames: { begin: async () => ({}), add: async () => {}, finish: async () => ({}), release: async () => {} },
    save: async () => { saved++; return video; } });
  const first = generate(settings), second = generate(settings);
  assert.equal(entered, 2);
  await assert.rejects(generate(settings), /busy/u);
  release();
  assert.deepEqual(await Promise.all([first, second]), [video, video]);
  assert.equal(saved, 2);
  fail = true; await assert.rejects(generate(settings), /synthetic failure/u); fail = false;
  assert.deepEqual(await generate(settings), video);
});
