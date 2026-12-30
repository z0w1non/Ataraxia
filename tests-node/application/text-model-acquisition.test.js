import test from 'node:test';
import assert from 'node:assert/strict';
import { createTextModelAcquisition } from '../../src/application/text-model-acquisition.js';

test('取得は確認済み候補と保存先を照合し不足・失効・未検証を拒否する', async () => {
  let directory = 'first', space = false, calls = 0, time = 0;
  const model = { file: 'x.gguf', bytes: 10, sha256: null };
  const app = createTextModelAcquisition({ inspect: async () => model, download: async () => { calls++; return 'installed'; },
    getDirectory: () => directory, checkSpace: async () => space, observeResources: async () => ({}),
    createId: () => 'id', now: () => time });
  const preview = await app.preview('a/b', 'x.gguf');
  await assert.rejects(app.install(preview.id));
  await assert.rejects(app.install(preview.id, { allowUnverified: true }));
  directory = 'second'; space = true;
  await assert.rejects(app.install(preview.id, { allowUnverified: true }));
  directory = 'first'; time = 600001;
  await assert.rejects(app.install(preview.id, { allowUnverified: true }));
  time = 0;
  assert.equal(await app.install(preview.id, { allowUnverified: true }), 'installed');
  await assert.rejects(app.install(preview.id, { allowUnverified: true }));
  assert.equal(calls, 1);
});

test('取得取消は実行中の取得へ伝播する', async () => {
  let started;
  const ready = new Promise(resolve => { started = resolve; });
  const app = createTextModelAcquisition({ inspect: async () => ({ bytes: 10, sha256: 'hash' }),
    download: async (_model, _dir, { signal }) => {
      started(); return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    }, getDirectory: () => 'dir', checkSpace: async () => true, observeResources: async () => ({}), createId: () => 'id' });
  await app.preview('a/b', 'x.gguf');
  const operation = app.install('id'); await ready; app.cancel();
  await assert.rejects(operation, { name: 'AbortError' });
});

import { runInitialSetup } from '../../src/application/initial-setup.js';
import { planSetupAssets, setupFeatures, describeSetupFeature, planSetupAdditions } from '../../src/domain/initial-setup-plan.js';
import { managedMediaAssetIds } from '../../src/domain/media-backend-assets.js';

test('追加機能は管理資産を網羅し、編集・合成・歌唱の依存を個別に選択できる', () => {
  const all = planSetupAssets(setupFeatures.map(feature => feature.id)).map(asset => asset.id);
  assert.deepEqual([...all].sort(), [...managedMediaAssetIds].sort());
  for (const id of ['video-edit', 'media-export', 'media-composition']) {
    assert.deepEqual(planSetupAssets([id]).map(asset => asset.id), ['ffmpeg-windows']);
  }
  assert.deepEqual(planSetupAssets(['singing']).map(asset => asset.id), ['voicevox-cpu']);
  assert.deepEqual(planSetupAssets(['image-upscale']).map(asset => asset.id), ['comfyui-nvidia', 'realesrgan-x4plus']);
  assert.deepEqual(planSetupAssets(['image-background']).map(asset => asset.id), ['comfyui-nvidia', 'birefnet']);
  assert.deepEqual(planSetupAssets(['video-lipsync']).map(asset => asset.id),
    ['comfyui-nvidia', 'ffmpeg-windows', 'ltx-23-distilled-fp8', 'gemma-3-12b-fp4']);
});

test('機能追加は共有資産を一度だけ取得し導入済み資産と登録状態を区別する', async () => {
  const observations = Object.fromEntries(planSetupAssets(setupFeatures.map(feature => feature.id))
    .map(asset => [asset.id, { installed: true, registered: true }]));
  observations['sdxl-base-1'] = { installed: false, resumeId: 'partial' };
  observations['nomic-embed-text-v15-q8'] = { installed: true, registered: false };
  assert.equal(describeSetupFeature('image', observations), 'partial');
  assert.equal(describeSetupFeature('embedding', observations), 'registration');
  const plan = planSetupAdditions(['image', 'image-lora', 'embedding'], observations);
  assert.deepEqual(plan.acquire, ['sdxl-base-1']);
  assert.deepEqual(plan.register, ['nomic-embed-text-v15-q8']);
  assert.equal(plan.bytes, planSetupAssets(['image'])[1].bytes);
  const calls = [];
  const ports = {
    inspectBackend: async () => ({ installed: true }),
    inspectAsset: async id => observations[id],
    installAsset: async (id, resume) => { calls.push(['install', id, resume]); observations[id] = { installed: true }; return { ok: true }; },
    registerAsset: async (id, mode) => { calls.push(['register', id, mode]); observations[id].registered = true; },
  };
  const assets = planSetupAssets(['image', 'image-lora', 'embedding']).map(asset => asset.id);
  await runInitialSetup({ mode: 'features', assets }, ports);
  assert.deepEqual(calls, [['install', 'sdxl-base-1', 'partial'], ['register', 'nomic-embed-text-v15-q8', 'features']]);
  await runInitialSetup({ mode: 'features', assets }, ports);
  assert.equal(calls.length, 2);
  assert.equal(describeSetupFeature('image', observations), 'installed');
});

test('機能追加は確認不能・要修復・取得中を自動変更せず取消後も後続を実行しない', async () => {
  for (const observation of [{ unavailable: true }, { needsRepair: true }, { busy: true }]) {
    assert.deepEqual(planSetupAdditions(['image'], { 'comfyui-nvidia': observation,
      'sdxl-base-1': { installed: true } }).blocked, ['comfyui-nvidia']);
    let writes = 0;
    await assert.rejects(runInitialSetup({ mode: 'features', assets: ['comfyui-nvidia'] }, {
      inspectAsset: async () => observation, installAsset: async () => { writes++; },
    }));
    assert.equal(writes, 0);
  }
  const abort = new AbortController(), calls = [];
  await assert.rejects(runInitialSetup({ mode: 'features', assets: ['comfyui-nvidia', 'sdxl-base-1'] }, {
    inspectAsset: async () => ({ installed: false }),
    installAsset: async id => { calls.push(id); abort.abort(); return { ok: true }; },
  }, { signal: abort.signal }), { name: 'AbortError' });
  assert.deepEqual(calls, ['comfyui-nvidia']);
  let writes = 0;
  await assert.rejects(runInitialSetup({ mode: 'features', assets: ['comfyui-nvidia', 'sdxl-base-1'] }, {
    inspectAsset: async id => id === 'sdxl-base-1' ? { needsRepair: true } : { installed: false },
    installAsset: async () => { writes++; return { ok: true }; },
  }));
  assert.equal(writes, 0);
  await assert.rejects(runInitialSetup({ mode: 'features', assets: ['unknown'] }, {}), TypeError);
});

test('初期セットアップは共有資産を重複させず既存資産を再取得せずに設定する', async () => {
  const assets = planSetupAssets(['image', 'video', 'transcription', 'embedding']).map(item => item.id);
  assert.equal(assets.filter(id => id === 'comfyui-nvidia').length, 1);
  assert.equal(assets.filter(id => id === 'ffmpeg-windows').length, 1);
  assert.equal(planSetupAssets(setupFeatures.map(item => item.id)).length, 19);
  assert.throws(() => planSetupAssets(['unknown']), TypeError);
  const calls = [];
  const ports = {
    inspectBackend: async id => { calls.push('inspect:' + id); return { installed: false }; },
    installBackend: async id => calls.push('install:' + id),
    previewText: async index => { calls.push('preview:' + index); return { id: 'review', sha256: 'verified' }; },
    installText: async id => calls.push('text:' + id),
    selectBackend: async id => calls.push('select:' + id),
    inspectAsset: async id => ({ installed: id === 'nomic-embed-text-v15-q8' }),
    installAsset: async id => { calls.push('asset:' + id); return { ok: true }; },
    registerAsset: async id => calls.push('register:' + id),
  };
  await runInitialSetup({ backend: 'koboldcpp', modelIndex: 2,
    assets: ['ffmpeg-windows', 'nomic-embed-text-v15-q8'] }, ports);
  assert.deepEqual(calls, ['inspect:koboldcpp', 'install:koboldcpp', 'preview:2', 'text:review',
    'select:koboldcpp', 'asset:ffmpeg-windows', 'register:nomic-embed-text-v15-q8']);
  calls.length = 0;
  await runInitialSetup({ backend: 'llama-cpp', modelIndex: 2,
    assets: ['kobold-whisper-small-q5'] }, ports);
  assert.ok(calls.includes('select:llama-cpp'));
  assert.ok(!calls.includes('select:koboldcpp'));
  const abort = new AbortController();
  await assert.rejects(runInitialSetup({ backend: 'llama-cpp', modelIndex: 2, assets: [] },
    { ...ports, installBackend: async () => abort.abort() }, { signal: abort.signal }), { name: 'AbortError' });
});

test('取得後の選択は検証済みファイルだけを対象にし失敗時は実行しない', async () => {
  const calls = [];
  const app = createTextModelAcquisition({ catalog: [{ file: 'x.gguf', sha256: 'hash', bytes: 4 }],
    getDirectory: () => '/models', checkSpace: async () => true, observeResources: async () => ({}),
    createId: () => 'id', inspect: async () => ({}), download: async () => { calls.push('download'); return 'installed'; } });
  const preview = app.previewCatalog(0);
  await app.install(preview.id, { onInstalled: value => calls.push(value) });
  assert.deepEqual(calls, ['download', { directory: '/models', file: 'x.gguf' }]);
});
