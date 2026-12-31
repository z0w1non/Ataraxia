import { inspectImageWorkflow } from '../../src/domain/image-workflow-catalog.js';
import { birefnetSha256, createComfyBackgroundWorkflow, findBackgroundPixels, validateBackgroundRemoval } from '../../src/domain/image-background-removal.js';
import { validateImagePostprocessing } from '../../src/domain/image-postprocessing.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createComfyImageWorkflow, imageLoras, matchesImageGenerationRequest, validateComfyImageOutput, validateImageDetailer } from '../../src/domain/comfy-image-workflow.js';

test('拡散モデルは検証済みのエンコーダーとVAEを個別に読み込み編集にも接続する', () => {
  const request = { prompt: 'sample', width: 512, height: 512, steps: 20, cfg: 7, seed: 1 };
  const diffusion = { filename: 'model.safetensors', encoders: ['clip1.safetensors', 'clip2.safetensors'],
    vae: 'vae.safetensors', clipType: 'sdxl' };
  const options = { diffusion, outputPrefix: 'ataraxia-1234567890123456' };
  const graph = createComfyImageWorkflow(request, options);
  assert.equal(graph['1'].class_type, 'UNETLoader');
  assert.equal(graph['40'].class_type, 'DualCLIPLoader');
  assert.equal(graph['41'].class_type, 'VAELoader');
  assert.deepEqual(graph['2'].inputs.clip, ['40', 0]);
  assert.deepEqual(graph['6'].inputs.vae, ['41', 0]);
  assert.deepEqual(graph['5'].inputs.model, ['1', 0]);
  const flux = createComfyImageWorkflow(request, { ...options, diffusion: { ...diffusion, clipType: 'flux' } });
  assert.equal(flux['4'].class_type, 'EmptySD3LatentImage');
  assert.equal(flux['42'].class_type, 'FluxGuidance');
  assert.equal(flux['5'].inputs.cfg, 1);
  assert.throws(() => createComfyImageWorkflow(request, { ...options, diffusion: { ...diffusion, vae: '../vae' } }));
  assert.throws(() => createComfyImageWorkflow(request, { ...options, diffusion: { ...diffusion, encoders: [] } }));
});

test('顔補正は検証済み検出器のマスクだけを再生成して元画像へ合成する', () => {
  const detailer = { id: 'anime-face-detector', confidence: 0.35, denoise: 0.4 };
  assert.deepEqual(validateImageDetailer(detailer), detailer);
  for (const invalid of [{ ...detailer, id: '../x' }, { ...detailer, confidence: 0 }, { ...detailer, denoise: 2 }]) {
    assert.throws(() => validateImageDetailer(invalid));
  }
  const request = { prompt: 'portrait', width: 512, height: 512, steps: 20, cfg: 7, seed: 1, detailer };
  const assets = { checkpoint: 'base.safetensors', outputPrefix: 'ataraxia-1234567890123456' };
  assert.throws(() => createComfyImageWorkflow(request, assets));
  const graph = createComfyImageWorkflow(request, { ...assets, detailer: { ...detailer, sha256: 'a'.repeat(64) } });
  assert.equal(graph['30'].class_type, 'AtaraxiaFaceMask');
  assert.deepEqual(graph['32'].inputs.mask, ['30', 0]);
  assert.equal(graph['33'].inputs.denoise, 0.4);
  assert.deepEqual(graph['35'].inputs.destination, ['6', 0]);
  assert.deepEqual(graph['7'].inputs.images, ['35', 0]);
});

test('前景マスクの工程は固定し、背景除去の入力に任意のパスや設定を許可しない', () => {
  const imageId = '12345678-1234-4234-8234-123456789abc';
  assert.deepEqual(validateBackgroundRemoval({ imageId, method: 'birefnet' }), { operation: 'remove-background', imageId, method: 'birefnet' });
  assert.throws(() => validateBackgroundRemoval({ imageId, method: 'birefnet', filename: '../x' }));
  assert.throws(() => validateBackgroundRemoval({ imageId, method: 'unknown' }));
  const assets = { filename: birefnetSha256 + '.safetensors', referenceName: 'ataraxia-input-' + imageId + '.png', outputPrefix: 'ataraxia-' + imageId };
  const graph = createComfyBackgroundWorkflow(assets);
  assert.equal(graph['2'].class_type, 'LoadBackgroundRemovalModel');
  assert.deepEqual(graph['4'].inputs.mask, ['3', 0]);
  assert.throws(() => createComfyBackgroundWorkflow({ ...assets, filename: '../model' }));
});

test('後処理は単一画像と対応寸法を要求し、工程順を固定する', () => {
  const stages = { upscale: { modelId: 'upscaler', scale: 2 }, background: { color: '#FFFFFF', tolerance: 20 } };
  assert.deepEqual(Object.keys(validateImagePostprocessing(stages, { width: 512, height: 512 })), ['upscale', 'background']);
  assert.throws(() => validateImagePostprocessing(stages, { width: 512, height: 512, count: 2 }));
  assert.throws(() => validateImagePostprocessing(stages, { width: 2048, height: 512 }));
  assert.throws(() => validateImagePostprocessing({ unknown: {} }, { width: 512, height: 512 }));
});

test('背景透明化は外周につながる指定色だけを選び、元の画像を変更しない', () => {
  const rgba = new Uint8Array(5 * 5 * 4).fill(255);
  for (let y = 1; y < 4; y++) for (let x = 1; x < 4; x++) {
    if (x === 1 || x === 3 || y === 1 || y === 3) rgba.fill(0, (y * 5 + x) * 4, (y * 5 + x) * 4 + 3);
  }
  const original = rgba.slice();
  const mask = findBackgroundPixels({ rgba, width: 5, height: 5, color: '#ffffff', tolerance: 0 });
  assert.equal(mask[0], 2); assert.equal(mask[12], 0); assert.equal(mask[6], 1);
  assert.deepEqual(rgba, original);
  assert.throws(() => validateBackgroundRemoval({ imageId: '../file', color: '#ffffff', tolerance: 0 }));
  assert.throws(() => findBackgroundPixels({ rgba, width: 5, height: 5, color: '#ffffff', tolerance: 101 }));
});

test('画像工程は固定ノードと安全な出力だけを許可する', () => {
  const request = { prompt: 'synthetic', width: 64, height: 64, seed: 1, steps: 2, cfg: 5 };
  const options = { checkpoint: 'sample.safetensors', outputPrefix: 'ataraxia-1234567890123456' };
  assert.equal(Object.keys(createComfyImageWorkflow(request, options)).length, 7);
  assert.throws(() => createComfyImageWorkflow(request, { ...options, checkpoint: '../outside' }));
  assert.throws(() => validateComfyImageOutput({ filename: '../outside.png', type: 'output', subfolder: '' }, options.outputPrefix));
});

test('参照画像と部分編集は固定ノード、範囲と強度を検証する', () => {
  const request = { prompt: 'synthetic', width: 64, height: 64, seed: 1, steps: 2, cfg: 5 };
  const options = { checkpoint: 'sample.safetensors', outputPrefix: 'ataraxia-1234567890123456',
    referenceName: 'ataraxia-input-12345678-1234-4234-8234-123456789abc.png' };
  const reference = createComfyImageWorkflow({ ...request, edit: { mode: 'reference', denoise: 0.5 } }, options);
  assert.equal(reference['4'].class_type, 'VAEEncode');
  assert.equal(reference['5'].inputs.denoise, 0.5);
  const edit = { mode: 'region', denoise: 0.8, region: { x: 8, y: 8, width: 16, height: 24 } };
  const graph = createComfyImageWorkflow({ ...request, edit }, options);
  assert.equal(graph['4'].class_type, 'VAEEncodeForInpaint');
  assert.deepEqual(graph['7'].inputs.images, ['12', 0]);
  assert.equal(graph['12'].class_type, 'ImageCompositeMasked');
  assert.throws(() => createComfyImageWorkflow({ ...request, edit }, { ...options, referenceName: '../outside.png' }));
  for (const region of [{ x: 1, y: 0, width: 8, height: 8 }, { x: 56, y: 0, width: 16, height: 8 }]) {
    assert.throws(() => createComfyImageWorkflow({ ...request, edit: { ...edit, region } }, options));
  }
  assert.throws(() => createComfyImageWorkflow({ ...request, edit: { mode: 'reference', denoise: 0 } }, options));
  const outpaint = { mode: 'outpaint', denoise: 1, padding: { left: 8, top: 0, right: 8, bottom: 0 } };
  const expanded = createComfyImageWorkflow({ ...request, edit: outpaint }, options);
  assert.equal(expanded['9'].class_type, 'ImagePadForOutpaint');
  assert.deepEqual(expanded['7'].inputs.images, ['10', 0]);
  assert.throws(() => createComfyImageWorkflow({ ...request, edit: { ...outpaint, padding: { left: 0, top: 0, right: 0, bottom: 0 } } }, options));
});

test('カスタム工程は構造を検証し、外部ノードとパスを拒否する', () => {
  const graph = createComfyImageWorkflow({ prompt: 'synthetic', negative: '', width: 64, height: 64,
    seed: 1, steps: 2, cfg: 5 }, { checkpoint: 'model.safetensors', outputPrefix: 'ataraxia-1234567890123456' });
  graph['5'].inputs.scheduler = 'karras';
  assert.equal(inspectImageWorkflow(graph).sampling.scheduler, 'karras');
  const unsafe = structuredClone(graph); unsafe['8'] = { class_type: 'PythonCode', inputs: {} };
  assert.throws(() => inspectImageWorkflow(unsafe), { code: 'WORKFLOW_UNSUPPORTED_NODES' });
  const path = structuredClone(graph); path['7'].inputs.filename_prefix = '../outside';
  assert.throws(() => inspectImageWorkflow(path));
  const link = structuredClone(graph); link['5'].inputs.model = ['3', 0];
  assert.throws(() => inspectImageWorkflow(link));
});

test('編集工程は各方式の接続を再構成して照合し、任意の入力パスを拒否する', () => {
  const request = { prompt: 'synthetic', negative: '', width: 64, height: 64, seed: 1, steps: 2, cfg: 5 };
  const options = { checkpoint: 'model.safetensors', outputPrefix: 'ataraxia-1234567890123456',
    referenceName: 'ataraxia-input-12345678-1234-4234-8234-123456789abc.png' };
  for (const edit of [{ mode: 'reference', denoise: 0.5 },
    { mode: 'region', denoise: 0.5, region: { x: 8, y: 8, width: 16, height: 16 } },
    { mode: 'outpaint', denoise: 1, padding: { left: 8, top: 0, right: 8, bottom: 0 } }]) {
    const graph = createComfyImageWorkflow({ ...request, edit }, options);
    assert.equal(inspectImageWorkflow(graph).mode, edit.mode);
    graph['8'].inputs.image = '../outside.png';
    assert.throws(() => inspectImageWorkflow(graph));
  }
});

test('ComfyUI API形式の任意のノード番号と表示名を接続で照合する', () => {
  const graph = createComfyImageWorkflow({ prompt: 'sample', negative: '', width: 64, height: 64,
    seed: 1, steps: 2, cfg: 5, edit: { mode: 'region', denoise: 0.5, region: { x: 8, y: 8, width: 16, height: 16 } } },
  { checkpoint: 'model.safetensors', outputPrefix: 'ataraxia-1234567890123456',
    referenceName: 'ataraxia-input-12345678-1234-4234-8234-123456789abc.png' });
  const remap = id => String(Number(id) * 7 + 20);
  const imported = Object.fromEntries(Object.entries(graph).map(([id, node]) => [remap(id), {
    ...node, _meta: { title: node.class_type }, inputs: Object.fromEntries(Object.entries(node.inputs).map(([key, value]) =>
      [key, Array.isArray(value) ? [remap(value[0]), value[1]] : value]))
  }]));
  assert.equal(inspectImageWorkflow(imported).mode, 'region');
  const dangling = structuredClone(imported); dangling[remap('5')].inputs.model = ['9999', 0];
  assert.throws(() => inspectImageWorkflow(dangling));
  const extra = structuredClone(imported); extra['9999'] = { class_type: 'SaveImage', inputs: {} };
  assert.throws(() => inspectImageWorkflow(extra));
  const metadata = structuredClone(imported); metadata[remap('1')]._meta.command = 'unsafe';
  assert.throws(() => inspectImageWorkflow(metadata));
});

test('LoRAは検証済みの固定名と強度だけをモデルとCLIPへ接続する', () => {
  const request = { prompt: 'synthetic', width: 64, height: 64, seed: 1, steps: 2, cfg: 5 };
  const options = { checkpoint: 'sample.safetensors', outputPrefix: 'ataraxia-1234567890123456' };
  const lora = { id: 'sample-lora', strength: 0.7, filename: 'a'.repeat(64) + '.safetensors' };
  const graph = createComfyImageWorkflow({ ...request, loras: [{ id: lora.id, strength: lora.strength }] }, { ...options, loras: [lora] });
  assert.equal(graph['20'].class_type, 'LoraLoader');
  assert.deepEqual(graph['5'].inputs.model, ['20', 0]);
  assert.deepEqual(graph['2'].inputs.clip, ['20', 1]);
  assert.throws(() => createComfyImageWorkflow({ ...request, loras: [lora] }, { ...options, loras: [{ ...lora, filename: '../file.safetensors' }] }));
  assert.throws(() => createComfyImageWorkflow({ ...request, loras: [lora] }, options));
  assert.throws(() => createComfyImageWorkflow({ ...request, loras: [lora] }, { ...options, loras: [{ ...lora, strength: 3 }] }));
});

test('ControlNetは検証済み資産と画像を条件接続し、不正な範囲とパスを拒否する', () => {
  const request = { prompt: 'synthetic', width: 64, height: 64, seed: 1, steps: 2, cfg: 5 };
  const options = { checkpoint: 'sample.safetensors', outputPrefix: 'ataraxia-1234567890123456' };
  const control = { id: 'control-model', imageId: '12345678-1234-4234-8234-123456789abc', strength: 0.8, start: 0, end: 1,
    filename: 'a'.repeat(64) + '.safetensors', referenceName: 'ataraxia-input-12345678-1234-4234-8234-123456789abc.png' };
  const graph = createComfyImageWorkflow({ ...request, control }, { ...options, control });
  assert.deepEqual(graph['5'].inputs.positive, ['23', 0]);
  assert.equal(graph['22'].class_type, 'ControlNetLoader');
  assert.throws(() => createComfyImageWorkflow({ ...request, control }, options));
  assert.throws(() => createComfyImageWorkflow({ ...request, control }, { ...options, control: { ...control, start: 1 } }));
  assert.throws(() => createComfyImageWorkflow({ ...request, control }, { ...options, control: { ...control, referenceName: '../input.png' } }));
});

test('カスタム工程はLoRAとControlNetの接続と指紋を照合する', () => {
  const lora = { id: 'sample-lora', strength: 0.7, filename: 'a'.repeat(64) + '.safetensors' };
  const control = { id: 'sample-control', imageId: '12345678-1234-4234-8234-123456789abc', strength: 0.8,
    start: 0.1, end: 0.9, filename: 'b'.repeat(64) + '.safetensors',
    referenceName: 'ataraxia-input-12345678-1234-4234-8234-123456789abc.png' };
  const graph = createComfyImageWorkflow({ prompt: 'sample', width: 64, height: 64, seed: 1, steps: 2, cfg: 5, loras: [lora], control },
    { checkpoint: 'model.safetensors', outputPrefix: 'ataraxia-1234567890123456', loras: [lora], control });
  assert.deepEqual(inspectImageWorkflow(graph).assets, {
    loras: [{ sha256: 'a'.repeat(64), strength: 0.7 }], control: { sha256: 'b'.repeat(64), strength: 0.8, start: 0.1, end: 0.9 }
  });
  const changed = structuredClone(graph); changed['20'].inputs.strength_clip = 2;
  assert.throws(() => inspectImageWorkflow(changed));
  const unsafe = structuredClone(graph); unsafe['22'].inputs.control_net_name = '../outside.safetensors';
  assert.throws(() => inspectImageWorkflow(unsafe));
  const disconnected = structuredClone(graph); disconnected['5'].inputs.negative = ['3', 0];
  assert.throws(() => inspectImageWorkflow(disconnected));
});

test('複数 LoRA は順序と強度を保持して接続し独自工程から復元する', () => {
  const loras = Array.from({ length: 25 }, (_, index) => ({ id: 'lora-' + index, strength: (index % 5 - 2) / 2,
    filename: index.toString(16).padStart(64, '0') + '.safetensors' }));
  const request = { prompt: 'sample', width: 64, height: 64, seed: 1, steps: 2, cfg: 5,
    loras: loras.map(({ id, strength }) => ({ id, strength })) };
  const graph = createComfyImageWorkflow(request, { checkpoint: 'model.safetensors',
    outputPrefix: 'ataraxia-1234567890123456', loras });
  assert.deepEqual(graph['1001'].inputs.model, ['20', 0]);
  assert.deepEqual(graph['1001'].inputs.clip, ['20', 1]);
  assert.deepEqual(graph['5'].inputs.model, ['1024', 0]);
  assert.deepEqual(graph['2'].inputs.clip, ['1024', 1]);
  const inspected = inspectImageWorkflow(graph);
  assert.equal(inspected.assets.loras.length, 25);
  assert.deepEqual(inspected.assets.loras.map(item => item.strength), request.loras.map(item => item.strength));
  const metadata = { ...request, modelId: 'base', loras: loras.map(({ id, strength, filename }) => ({ id, strength, sha256: filename.slice(0, 64) })) };
  assert.equal(matchesImageGenerationRequest(metadata, { ...request, modelId: 'base' }), true);
  assert.equal(matchesImageGenerationRequest(metadata, { ...request, modelId: 'base', loras: [...request.loras].reverse() }), false);
  const cyclic = structuredClone(graph); cyclic['1001'].inputs.model = ['1001', 0];
  assert.throws(() => inspectImageWorkflow(cyclic));
  assert.throws(() => imageLoras({ lora: request.loras[0], loras: request.loras }));
  assert.throws(() => imageLoras({ loras: [{ id: 'bad', strength: 3 }] }));
  assert.throws(() => createComfyImageWorkflow(request, { checkpoint: 'model.safetensors',
    outputPrefix: 'ataraxia-1234567890123456', loras: loras.slice(1) }));
});
