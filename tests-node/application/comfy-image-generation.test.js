import { createImageWorkflowCatalog } from '../../src/application/image-workflow-catalog.js';
import { createSdxlEditEvaluationCases } from '../../scripts/sdxl-edit-evaluation-cases.js';

test('画像編集の実測計画は承認件数内で合成参照と寸法の整合を保つ', () => {
  const options = { checkpoint: 'model.safetensors', outputPrefix: 'ataraxia-1234567890123456',
    referenceName: 'ataraxia-input-12345678-1234-4234-8234-123456789abc.png' };
  for (const limit of [3, 12]) {
    const cases = createSdxlEditEvaluationCases(limit), sources = new Map();
    assert.equal(cases.length, limit);
    for (const item of cases) {
      assert.doesNotThrow(() => createComfyImageWorkflow(item.request, options));
      if (!item.source) { sources.set(item.id, item.request); continue; }
      const source = sources.get(item.source);
      assert.ok(source);
      const padding = item.request.edit.padding ?? { left: 0, right: 0, top: 0, bottom: 0 };
      assert.equal(source.width + padding.left + padding.right, item.request.width);
      assert.equal(source.height + padding.top + padding.bottom, item.request.height);
    }
  }
  assert.throws(() => createSdxlEditEvaluationCases(4));
});
import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32, deflateSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { createManagedImageGeneration } from '../../src/composition/managed-image-generation-runtime.js';
import { createQueuedImageGeneration } from '../../src/composition/queued-image-generation.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';
import { createComfyImageRuntime } from '../../src/composition/comfy-image-runtime.js';
import { createComfyImageGeneration } from '../../src/application/comfy-image-generation.js';
import { createComfyImageWorkflow } from '../../src/domain/comfy-image-workflow.js';
import { createSdxlEditEvaluationWorkflows } from '../../scripts/sdxl-edit-evaluation-workflows.js';
import { decodeEvaluationPng, measureSdxlEditPixels } from '../../scripts/measure-sdxl-edit-pixels.js';


test('画像評価の合成ケースは編集方式と二つの工程版を選択できる', async () => {
  const resolve = createSdxlEditEvaluationWorkflows('sd_xl_base_1.0.safetensors');
  const cases = createSdxlEditEvaluationCases(12);
  assert.equal(cases.length, 12);
  assert.equal(createSdxlEditEvaluationCases(3).length, 3);
  assert.throws(() => createSdxlEditEvaluationCases(4));
  for (let index = 0; index < 4; index++) {
    assert.equal(cases[index].memoryMode, 'automatic');
    assert.equal(cases[index + 4].memoryMode, 'low_memory');
    assert.deepEqual(cases[index].request, cases[index + 4].request);
  }
  for (const item of cases) {
    const first = await resolve(item.request, 1), second = await resolve(item.request, 2);
    assert.equal(first.id, second.id);
    assert.equal(first.mode, item.request.edit?.mode ?? 'text');
    assert.deepEqual(first.sampling, { sampler: 'euler', scheduler: 'normal' });
    assert.deepEqual(second.sampling, { sampler: 'dpmpp_2m', scheduler: 'karras' });
    assert.deepEqual(await resolve.resolveSelection({ id: first.id, version: 1, modelId: item.request.modelId,
      edit: item.request.edit }), first);
  }
});

test('画像評価は PNG の全フィルターを復元し編集範囲外の保持を測る', () => {
  function fixture(width, height, channels, pixels) {
    const chunk = (type, body) => {
      const tag = Buffer.from(type), size = Buffer.alloc(4), checksum = Buffer.alloc(4);
      size.writeUInt32BE(body.length); checksum.writeUInt32BE(crc32(Buffer.concat([tag, body])));
      return Buffer.concat([size, tag, body, checksum]);
    };
    const stride = width * channels, raw = Buffer.alloc((stride + 1) * height);
    const paeth = (a, b, c) => {
      const p = a + b - c, distances = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      return [a, b, c][distances.indexOf(Math.min(...distances))];
    };
    for (let y = 0; y < height; y++) {
      const filter = y % 5; raw[y * (stride + 1)] = filter;
      for (let x = 0; x < stride; x++) {
        const i = y * stride + x, a = x >= channels ? pixels[i - channels] : 0;
        const b = y ? pixels[i - stride] : 0, c = y && x >= channels ? pixels[i - stride - channels] : 0;
        raw[y * (stride + 1) + x + 1] = (pixels[i] - [0, a, b, Math.floor((a + b) / 2), paeth(a, b, c)][filter]) & 255;
      }
    }
    const header = Buffer.alloc(13); header.writeUInt32BE(width); header.writeUInt32BE(height, 4);
    header[8] = 8; header[9] = channels === 4 ? 6 : 2;
    return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
      chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  }
  const pixels = Buffer.from(Array.from({ length: 3 * 5 * 4 }, (_, index) => (index * 37) & 255));
  const source = fixture(3, 5, 4, pixels), changed = Buffer.from(pixels); changed[0] += 5;
  assert.deepEqual(decodeEvaluationPng(source).pixels, pixels);
  const output = fixture(3, 5, 4, changed);
  const measured = measureSdxlEditPixels(source, output, { mode: 'region', region: { x: 0, y: 0, width: 1, height: 1 } });
  assert.equal(measured.inside.mean_rgb_difference, 5 / 3);
  assert.equal(measured.outside.mean_rgb_difference, 0);
  assert.equal(measured.outside.pixels, 14);
  assert.throws(() => measureSdxlEditPixels(source, output, { mode: 'outpaint', padding: { left: 1, right: 0, top: 0, bottom: 0 } }));
});
import { validateGeneratedPng } from '../../src/platform/validate-generated-png.js';

function png(width, height) {
  const chunk = (type, data) => {
    const name = Buffer.from(type), length = Buffer.alloc(4), crc = Buffer.alloc(4);
    length.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
    return Buffer.concat([length, name, data, crc]);
  };
  const header = Buffer.alloc(13); header.writeUInt32BE(width); header.writeUInt32BE(height, 4);
  header[8] = 8; header[9] = 2;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.alloc((width * 3 + 1) * height))), chunk('IEND', Buffer.alloc(0))]);
}
const request = { modelId: 'sample', prompt: 'synthetic landscape', negative: '', width: 64, height: 64, seed: 3, steps: 2, cfg: 5 };
const id = '12345678-1234-1234-1234-123456789abc';
const prefix = 'ataraxia-' + id;

test('管理画像生成は未許可の生成元で資産選択を開始しない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const runtime = createManagedImageGeneration({ directory: isolated.root,
      catalog: { select: async () => assert.fail(), markUsed: async () => assert.fail() },
      installer: { inspect: async () => assert.fail() }, authorizeBackend: async () => assert.fail(),
      authorizeOrigin: async () => false, checkCapacity: async () => assert.fail() });
    await assert.rejects(runtime.generate({ ...request, originSession: { project: 'test', session: 'session-test' } }), /origin/u);
  } finally { isolated.cleanup(); }
});

test('画像生成は保存直前に生成元の取消を確認する', async () => {
  let authorized = true, saved = 0, submitted = 0;
  const generate = createComfyImageGeneration({
    resolveModel: async () => ({ id: 'sample', sha256: 'a'.repeat(64), checkpoint: 'sample.safetensors' }),
    planCapacity: async () => ({}), executePhase: async ({ operation }) => operation(),
    createId: () => id, validateImage: async () => ({ format: 'png', width: 64, height: 64 }),
    authorizeOrigin: async () => authorized,
    backend: { ensure: async () => ({}), submit: async () => { submitted++; return id; },
      wait: async () => ({ filename: prefix + '_00001_.png', type: 'output', subfolder: '' }),
      read: async () => png(64, 64), cancelOwned: async () => {} },
    artifacts: { save: async () => { saved++; return {}; } },
  });
  const input = { ...request, originSession: { project: 'test', session: 'session-test' } };
  await assert.rejects(generate(input, { reportStage: async stage => { if (stage === 'saving') authorized = false; } }), /origin/u);
  assert.equal(submitted, 1); assert.equal(saved, 0);
  await assert.rejects(generate(input), /origin/u);
  assert.equal(submitted, 1);
});

test('LoRA指定時は検証済みの対応資産がなければ生成前に停止する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd()), selections = [];
  try {
    const runtime = createManagedImageGeneration({ directory: isolated.root,
      catalog: { select: async query => {
        selections.push(query.capability);
        return query.capability === 'image' ? { model: { id: 'sample', locations: [{ ref: 'synthetic' }] } }
          : { model: null, requiresAcquisition: true };
      }, markUsed: async () => assert.fail() },
      installer: { inspect: async () => assert.fail() }, authorizeBackend: async () => assert.fail(),
      checkCapacity: async () => assert.fail() });
    await assert.rejects(runtime.generate({ ...request, loras: [{ id: 'missing', strength: 1 }] }), /verified image LoRA/u);
    assert.deepEqual(selections, ['image', 'image-lora']);
  } finally { isolated.cleanup(); }
});

test('複数 LoRA の途中に未検証資産があれば生成を開始しない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd()), selections = [];
  try {
    const runtime = createManagedImageGeneration({ directory: isolated.root,
      catalog: { select: async query => {
        selections.push(query.modelId);
        if (query.modelId === 'missing') return { model: null, requiresAcquisition: true };
        return { model: { id: query.modelId, locations: [{ ref: 'synthetic' }] } };
      }, markUsed: async () => assert.fail() },
      installer: { inspect: async () => assert.fail() }, authorizeBackend: async () => assert.fail(),
      checkCapacity: async () => assert.fail() });
    await assert.rejects(runtime.generate({ ...request, loras: [
      { id: 'first', strength: 0.5 }, { id: 'missing', strength: 1 }
    ] }), /verified image LoRA/u);
    assert.deepEqual(selections, ['sample', 'first', 'missing']);
  } finally { isolated.cleanup(); }
});

test('ControlNetは未登録資産と寸法不一致の画像を生成前に拒否する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  let available = false;
  const model = { id: 'sample', locations: [{ ref: 'synthetic' }] };
  try {
    const runtime = createManagedImageGeneration({ directory: isolated.root,
      catalog: { select: async query => ({ model: query.capability === 'image' || available ? model : null,
        requiresAcquisition: query.capability !== 'image' && !available }), markUsed: async () => assert.fail() },
      storage: { read: async () => ({ metadata: { width: 80, height: 64 } }) },
      installer: { inspect: async () => assert.fail() }, authorizeBackend: async () => assert.fail(), checkCapacity: async () => assert.fail() });
    const control = { id: 'control', imageId: '12345678-1234-4234-8234-123456789abc', strength: 1, start: 0, end: 1 };
    await assert.rejects(runtime.generate({ ...request, control }), /verified ControlNet/u);
    available = true;
    await assert.rejects(runtime.generate({ ...request, control }), /dimensions/u);
  } finally { isolated.cleanup(); }
});

test('退避後の容量再確認に失敗した場合も資源を返却する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  let checks = 0, released = 0;
  const model = { id: 'sample', bytes: 1, ram_bytes: 1, vram_bytes: 1, locations: [{ ref: 'synthetic' }] };
  try {
    const runtime = createManagedImageGeneration({ directory: isolated.root,
      catalog: { select: async () => ({ model, requiresAcquisition: false }), markUsed: async () => assert.fail() },
      installer: { inspect: async () => ({}) }, authorizeBackend: async () => true,
      checkCapacity: async () => { checks++; return { status: 'insufficient', gpu_state: 'contended', checks: [
        { kind: 'vram', status: 'insufficient' }, { kind: 'ram', status: 'available' }
      ] }; },
      resourceCoordinator: { acquireMedia: async () => ({ offloaded: true, release: async () => { released++; } }) }
    });
    await assert.rejects(runtime.generate(request), { code: 'MEDIA_CAPACITY_UNAVAILABLE' });
    assert.equal(checks, 2); assert.equal(released, 1);
  } finally { isolated.cleanup(); }
});

test('RAM不足は会話退避を試すが保存先不足では退避しない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  const model = { id: 'sample', bytes: 1, ram_bytes: 1, vram_bytes: 1, locations: [{ ref: 'synthetic' }] };
  try {
    for (const kind of ['ram', 'destination']) {
      let checks = 0, acquired = 0, released = 0;
      const runtime = createManagedImageGeneration({ directory: isolated.root,
        catalog: { select: async () => ({ model, requiresAcquisition: false }), markUsed: async () => assert.fail() },
        installer: { inspect: async () => ({}) }, authorizeBackend: async () => true,
        checkCapacity: async () => { checks++; return { status: 'insufficient', gpu_state: 'available', checks: [
          { kind, status: 'insufficient' }, { kind: kind === 'ram' ? 'destination' : 'ram', status: 'available' },
          { kind: 'vram', status: 'available' }] }; },
        resourceCoordinator: { acquireMedia: async () => { acquired++; return { offloaded: true, release: async () => { released++; } }; } }
      });
      await assert.rejects(runtime.generate(request), { code: 'MEDIA_CAPACITY_UNAVAILABLE' });
      assert.equal(acquired, kind === 'ram' ? 1 : 0);
      assert.equal(released, acquired); assert.equal(checks, 1 + acquired);
    }
  } finally { isolated.cleanup(); }
});

test('管理画像生成は容量確認後に検証済みモデルを使い所有プロセスを終了する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const root = isolated.root, installation = path.join(root, 'installation');
    const portable = path.join(installation, 'ComfyUI_windows_portable');
    await mkdir(path.join(portable, 'python_embeded'), { recursive: true });
    await mkdir(path.join(portable, 'ComfyUI'));
    await writeFile(path.join(portable, 'python_embeded', 'python.exe'), 'synthetic');
    await writeFile(path.join(portable, 'ComfyUI', 'main.py'), 'synthetic');
    const ref = path.join(root, 'model.safetensors'), content = Buffer.from('synthetic model');
    await writeFile(ref, content);
    const model = { id: 'sample', sha256: createHash('sha256').update(content).digest('hex'),
      bytes: content.length, ram_bytes: 1, vram_bytes: 1, locations: [{ ref }] };
    const loraRef = path.join(root, 'lora.safetensors'), loraContent = Buffer.from('synthetic lora');
    await writeFile(loraRef, loraContent);
    const lora = { id: 'sample-lora', sha256: createHash('sha256').update(loraContent).digest('hex'),
      bytes: loraContent.length, ram_bytes: 1, vram_bytes: 1, locations: [{ ref: loraRef }] };
    const control = { ...lora, id: 'sample-control' };
    let stopped = 0, marked = 0, checks = 0, filename, outputWidth = 64, outputHeight = 64, expectedSampler = 'euler';
    let workflowState = { revision: 0, entries: [] };
    const workflows = createImageWorkflowCatalog({ hasModel: async modelId => modelId === 'sample',
      createId: () => '12345678-1234-4234-8234-123456789abc', now: () => 'now', store: {
        read: async () => structuredClone(workflowState),
        save: async (entries, revision) => { workflowState = { entries, revision: revision + 1 }; }
      } });
    const runtime = createManagedImageGeneration({ directory: root,
      workflowCatalog: workflows,
      catalog: { select: async query => ({ model: query.capability === 'image-lora' ? lora
        : query.capability === 'image-controlnet' ? control : query.capability === 'image-upscale' ? { ...model, id: 'sample-upscale' }
          : query.capability === 'image-face-detailer' ? { ...lora, id: 'sample-detector' } : model, requiresAcquisition: false }), markUsed: async () => { marked++; } },
      installer: { inspect: async () => ({ directory: installation, version: 'test' }) },
      authorizeBackend: async () => true,
      checkCapacity: async () => { checks++; return { status: 'available', gpu_ids: ['GPU-test'] }; },
      processPorts: {
        createServerImpl: () => {
          const server = new EventEmitter();
          server.listen = (_port, _host, cb) => { server.listening = true; queueMicrotask(cb); };
          server.address = () => ({ port: 12345 });
          server.close = cb => { server.listening = false; cb(); };
          return server;
        },
        spawnImpl: (_file, _args, options) => {
          assert.equal(options.env.CUDA_VISIBLE_DEVICES, 'GPU-test');
          const child = new EventEmitter(); child.pid = 123; child.exitCode = null; child.signalCode = null;
          queueMicrotask(() => child.emit('spawn')); return child;
        },
        inspectPort: async () => 'owned',
        fetchImpl: async () => Response.json({ devices: [] }),
        terminate: async child => { stopped++; child.exitCode = 0; child.emit('exit', 0); }
      },
      fetchImpl: async (url, options) => {
        if (url.endsWith('/prompt')) {
          const graph = JSON.parse(options.body).prompt;
          if (graph['5']?.class_type === 'KSampler') assert.equal(graph['5'].inputs.sampler_name, expectedSampler);
          if (graph['2'].class_type === 'UpscaleModelLoader') {
            assert.equal(graph['2'].inputs.model_name, model.sha256 + '.safetensors');
            assert.equal(graph['3'].class_type, 'ImageUpscaleWithModel');
            assert.equal(graph['4'].class_type, 'ImageScale');
            assert.ok([128, 256].includes(graph['4'].inputs.width));
            assert.equal(graph['4'].inputs.height, graph['4'].inputs.width);
            assert.deepEqual(graph['7'].inputs.images, ['4', 0]);
            outputWidth = outputHeight = 128;
          }
          if (graph['20']) {
            assert.equal(graph['20'].class_type, 'LoraLoader');
            assert.equal(graph['20'].inputs.lora_name, lora.sha256 + '.safetensors');
            assert.equal(graph['20'].inputs.strength_model, 0.7);
          }
          if (graph['23']) {
            assert.equal(graph['23'].class_type, 'ControlNetApplyAdvanced');
            assert.equal(graph['22'].inputs.control_net_name, control.sha256 + '.safetensors');
            assert.deepEqual(await readFile(path.join(root, 'comfyui-image-workspace', 'input', graph['21'].inputs.image)), png(64, 64));
          }
          if (graph['30']) {
            assert.equal(graph['30'].inputs.model_sha256, lora.sha256);
            assert.equal(graph['33'].inputs.denoise, 0.4);
            assert.deepEqual(graph['7'].inputs.images, ['35', 0]);
          }
          if (graph['8']) {
            const staged = path.join(root, 'comfyui-image-workspace', 'input', graph['8'].inputs.image);
            assert.deepEqual(await readFile(staged), (await runtime.read(result.id)).bytes);
            assert.equal(graph['4'].class_type, 'VAEEncodeForInpaint');
            outputWidth = graph['9'].class_type === 'ImagePadForOutpaint' ? 80 : 64;
          }
          filename = graph['7'].inputs.filename_prefix + '_00001_.png';
          return Response.json({ prompt_id: id, node_errors: {} });
        }
        if (url.endsWith('/history/' + id)) return Response.json({ [id]: { status: { completed: true },
          outputs: { '7': { images: [{ filename, type: 'output', subfolder: '' }] } } } });
        if (url.includes('/view?')) return new Response(png(outputWidth, outputHeight));
        throw new Error('Unexpected request.');
      }
    });
    const result = await runtime.generate(request);
    assert.equal(checks, 2); assert.equal(stopped, 1); assert.equal(marked, 1);
    assert.equal((await runtime.read(result.id)).metadata.prompt, request.prompt);
    assert.equal((await runtime.list()).length, 1);
    const edited = await runtime.generate({ ...request, parentId: result.id,
      edit: { mode: 'region', denoise: 0.5, region: { x: 8, y: 8, width: 16, height: 16 } } });
    assert.equal((await runtime.read(edited.id)).metadata.parentId, result.id);
    assert.equal((await runtime.read(edited.id)).metadata.edit.mode, 'region');
    assert.deepEqual(await readdir(path.join(root, 'comfyui-image-workspace', 'input')), []);
    const expanded = await runtime.generate({ ...request, width: 80, parentId: result.id,
      edit: { mode: 'outpaint', denoise: 1, padding: { left: 8, top: 0, right: 8, bottom: 0 } } });
    assert.equal((await runtime.read(expanded.id)).metadata.width, 80);
    assert.equal(stopped, 3);
    outputWidth = 64;
    const withLora = await runtime.generate({ ...request, loras: [{ id: lora.id, strength: 0.7 }] });
    assert.deepEqual((await runtime.read(withLora.id)).metadata.loras, [{ id: lora.id, sha256: lora.sha256, strength: 0.7 }]);
    assert.equal(stopped, 4); assert.equal(marked, 5);
    const reference = await runtime.importReference(png(64, 64));
    const selection = { id: control.id, imageId: reference.id, strength: 0.8, start: 0, end: 0.9 };
    const controlled = await runtime.generate({ ...request, control: selection });
    assert.deepEqual((await runtime.read(controlled.id)).metadata.control, { ...selection, sha256: control.sha256, imageSha256: reference.sha256 });
    assert.deepEqual(await readdir(path.join(root, 'comfyui-image-workspace', 'input')), []);
    assert.equal(stopped, 5); assert.equal(marked, 7);
    const upscaled = await runtime.upscale({ imageId: reference.id, modelId: 'sample-upscale', scale: 2 });
    assert.equal(upscaled.width, 128); assert.equal(upscaled.height, 128);
    assert.equal(upscaled.parentId, reference.id); assert.equal(upscaled.upscale.sha256, model.sha256);
    assert.equal((await runtime.read(upscaled.id)).metadata.source, 'upscaled');
    assert.deepEqual(await readdir(path.join(root, 'comfyui-image-workspace', 'input')), []);
    await assert.rejects(runtime.upscale({ imageId: reference.id, modelId: 'sample-upscale', scale: 4 }), /dimensions/u);
    const graph = createComfyImageWorkflow(request, { checkpoint: 'sample.safetensors', outputPrefix: 'ataraxia-1234567890123456' });
    const definition = { name: 'Evaluation', modelId: 'sample', automatic: false, graph };
    const first = await workflows.save(definition), secondGraph = structuredClone(graph);
    secondGraph['5'].inputs.sampler_name = expectedSampler = 'dpmpp_2m';
    secondGraph['5'].inputs.scheduler = 'karras';
    await workflows.save({ ...definition, graph: secondGraph }, { id: first.id, version: 1 });
    outputWidth = outputHeight = 64;
    const queued = createQueuedImageGeneration({ directory: root, images: runtime });
    try {
      const selected = await queued.generate({ ...request, workflowId: first.id, workflowVersion: 2 });
      assert.deepEqual((await queued.read(selected.id)).metadata.workflow, { id: first.id, version: 2 });
      const [job] = await queued.jobs();
      assert.equal(job.status, 'completed');
      assert.deepEqual(job.checkpoints.image, { kind: 'image', id: selected.id, sha256: selected.sha256 });
    } finally { await queued.close(); }
    expectedSampler = 'euler';
    const detailer = { id: 'sample-detector', confidence: 0.35, denoise: 0.4 };
    const refined = await runtime.generate({ ...request, detailer });
    assert.deepEqual((await runtime.read(refined.id)).metadata.detailer, { ...detailer, sha256: lora.sha256 });
  } finally { isolated.cleanup(); }
});

test('画像生成は固定工程、所有接続、容量判定と実 PNG 検証を通して保存する', async () => {
  const image = png(64, 64), calls = [], connection = { port: 12345 };
  let expectedSampler = 'euler';
  const generate = createComfyImageRuntime({
    createId: () => id,
    resolveModel: async () => ({ id: 'sample', sha256: 'a'.repeat(64), checkpoint: 'sample.safetensors' }),
    planCapacity: async () => ({ paths: {}, requirements: { generation: {} } }),
    checkCapacity: async ({ phase }) => { calls.push(phase); return { status: 'available' }; },
    backendConnection: { ensure: async () => connection, verifyConnection: async value => value === connection },
    fetchImpl: async (url, options) => {
      assert.ok(url.startsWith('http://127.0.0.1:12345/'));
      calls.push(new URL(url).pathname);
      if (url.endsWith('/prompt')) {
        const graph = JSON.parse(options.body).prompt;
        assert.equal(graph['7'].inputs.filename_prefix, prefix);
        assert.equal(graph['5'].inputs.sampler_name, expectedSampler);
        return Response.json({ prompt_id: id, node_errors: {} });
      }
      if (url.endsWith('/history/' + id)) return Response.json({ [id]: { status: { completed: true },
        outputs: { '7': { images: [{ filename: prefix + '_00001_.png', type: 'output', subfolder: '' }] } } } });
      if (url.includes('/view?')) return new Response(image);
      throw new Error('unexpected request');
    },
    artifacts: { save: async result => { calls.push('save'); assert.deepEqual(result.bytes, image); return { id: 'artifact' }; } }
  });
  const stages = [];
  assert.deepEqual(await generate(request, { reportStage: async stage => { stages.push(stage); } }), { id: 'artifact' });
  assert.deepEqual(stages, ['generating', 'saving']);
  assert.deepEqual(calls, ['generation', '/prompt', '/history/' + id, '/view', 'save']);
  expectedSampler = 'dpmpp_2m';
  await generate(request, { workflow: { id, version: 1, mode: 'text', sampling: { sampler: expectedSampler, scheduler: 'karras' } } });
  await assert.rejects(generate(request, { workflow: { sampling: { sampler: 'arbitrary', scheduler: 'normal' } } }));
  await assert.rejects(generate(request, { workflow: { mode: 'text', assets: { loras: [{ sha256: 'a'.repeat(64), strength: 1 }] },
    sampling: { sampler: expectedSampler, scheduler: 'karras' } } }), /assets mismatch/u);
  assert.deepEqual(validateGeneratedPng(image), { format: 'png', width: 64, height: 64 });
  const damaged = Buffer.from(image); damaged[30] ^= 1;
  assert.throws(() => validateGeneratedPng(damaged));
});

test('画像生成は不適合条件と未所有接続を副作用前に拒否する', async () => {
  assert.throws(() => createComfyImageWorkflow({ ...request, width: 65 }, { checkpoint: 'sample.safetensors', outputPrefix: prefix }));
  assert.throws(() => createComfyImageWorkflow(request, { checkpoint: '../model.safetensors', outputPrefix: prefix }));
  let fetched = false, saved = false;
  const generate = createComfyImageRuntime({
    resolveModel: async () => ({ id: 'sample', sha256: 'a'.repeat(64), checkpoint: 'sample.safetensors' }),
    planCapacity: async () => ({ paths: {}, requirements: { generation: {} } }),
    checkCapacity: async () => ({ status: 'available' }),
    backendConnection: { ensure: async () => ({ port: 12345 }), verifyConnection: async () => false },
    fetchImpl: async () => { fetched = true; }, artifacts: { save: async () => { saved = true; } }
  });
  await assert.rejects(generate(request));
  assert.equal(fetched, false); assert.equal(saved, false);
});


test('不足した固定モデルと実行環境は許可経路で準備し、拒否後は生成しない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    for (const missing of ['model', 'backend']) {
      const calls = [], denied = Object.assign(new Error('denied'), { code: 'ASSET_APPROVAL_REQUIRED' });
      const runtime = createManagedImageGeneration({ directory: isolated.root,
        catalog: { select: async () => ({ model: { id: 'sample', source_asset_id: 'sdxl-base-1',
          locations: missing === 'model' ? [] : [{ ref: 'synthetic' }] }, requiresAcquisition: missing === 'model' }),
          markUsed: async () => { throw Error('unexpected'); } },
        installer: { inspect: async () => null },
        prepareAsset: async id => { calls.push(id); throw denied; },
        authorizeBackend: async () => false,
        checkCapacity: async () => { throw Error('unexpected'); } });
      await assert.rejects(runtime.generate(request), error => error === denied);
      assert.deepEqual(calls, [missing === 'model' ? 'sdxl-base-1' : 'comfyui-nvidia']);
    }
  } finally { isolated.cleanup(); }
});

test('画像工程は版と自動選択を管理し、競合とモデル不一致を拒否する', async () => {
  let state = { revision: 0, entries: [] }, counter = 0;
  const ids = ['12345678-1234-4234-8234-123456789abc', '87654321-1234-4234-8234-123456789abc'];
  const store = { read: async () => structuredClone(state), save: async (entries, revision) => {
    assert.equal(revision, state.revision); state = { revision: revision + 1, entries }; } };
  const catalog = createImageWorkflowCatalog({ store, hasModel: async id => ['sample', 'other'].includes(id),
    inspectModel: async () => 'acquisition_required', createId: () => ids[counter++], now: () => 'now' });
  const graph = createComfyImageWorkflow({ prompt: 'sample', negative: '', width: 64, height: 64,
    seed: 1, steps: 2, cfg: 5 }, { checkpoint: 'model.safetensors', outputPrefix: 'ataraxia-1234567890123456' });
  const input = { name: 'Sample', modelId: 'sample', automatic: true, graph };
  assert.equal((await catalog.inspect(input)).supported, true);
  assert.equal((await catalog.inspect(input)).asset, 'acquisition_required');
  assert.equal((await catalog.inspect({ ...input, modelId: 'missing' })).reason, 'model');
  const unsafe = structuredClone(graph); unsafe['8'] = { class_type: 'PythonCode', inputs: {} };
  assert.deepEqual((await catalog.inspect({ ...input, graph: unsafe })).nodes, ['PythonCode']);
  const first = await catalog.save(input);
  assert.equal((await catalog.resolve({ modelId: 'sample' })).id, first.id);
  await assert.rejects(catalog.save(input), /automatic/u);
  await assert.rejects(catalog.resolve({ id: first.id, modelId: 'other' }), /mismatch/u);
  const second = await catalog.save({ ...input, automatic: false }, { id: first.id, version: 1 });
  assert.equal(second.version, 2);
  await assert.rejects(catalog.save(input, { id: first.id, version: 1 }), { code: 'WORKFLOW_CONFLICT' });
  assert.equal(await catalog.resolve({ modelId: 'sample' }), null);
  assert.equal((await catalog.resolve({ id: first.id, modelId: 'sample' })).version, 2);
  assert.equal((await catalog.resolve({ id: first.id, version: 1, modelId: 'sample' })).version, 1);
  await assert.rejects(catalog.resolve({ id: first.id, version: 3, modelId: 'sample' }), /version/u);
  await assert.rejects(catalog.resolve({ version: 1, modelId: 'sample' }), /version/u);
  await assert.rejects(catalog.resolve({ id: first.id, version: 1, modelId: 'other' }), /mismatch/u);
  await assert.rejects(catalog.resolve({ id: first.id, modelId: 'sample', edit: { mode: 'reference' } }));
});

test('編集方式ごとに自動工程を選び、異なる方式の明示指定を拒否する', async () => {
  let state = { revision: 0, entries: [] }, sequence = 0;
  const catalog = createImageWorkflowCatalog({ hasModel: async () => true, now: () => 'now',
    createId: () => '12345678-1234-4234-8234-' + String(++sequence).padStart(12, '0'),
    store: { read: async () => structuredClone(state), save: async (entries, revision) => { state = { entries, revision: revision + 1 }; } } });
  const options = { checkpoint: 'model.safetensors', outputPrefix: 'ataraxia-1234567890123456',
    referenceName: 'ataraxia-input-12345678-1234-4234-8234-123456789abc.png' };
  const base = { prompt: 'sample', negative: '', width: 64, height: 64, seed: 1, steps: 2, cfg: 5 };
  const text = await catalog.save({ name: 'Text', modelId: 'sample', automatic: true, graph: createComfyImageWorkflow(base, options) });
  const edit = { mode: 'region', denoise: 0.5, region: { x: 8, y: 8, width: 16, height: 16 } };
  const region = await catalog.save({ name: 'Region', modelId: 'sample', automatic: true,
    graph: createComfyImageWorkflow({ ...base, edit }, options) });
  assert.equal((await catalog.resolve({ modelId: 'sample' })).id, text.id);
  assert.equal((await catalog.resolve({ modelId: 'sample', edit })).id, region.id);
  await assert.rejects(catalog.resolve({ id: text.id, modelId: 'sample', edit }), /mode mismatch/u);
  await assert.rejects(catalog.resolve({ id: region.id, modelId: 'sample' }), /mode mismatch/u);
});

test('追加モデル付き工程は指定条件と一致するときだけ選択し、不足資産を表示する', async () => {
  let state = { revision: 0, entries: [] };
  const id = '12345678-1234-4234-8234-123456789abc';
  const catalog = createImageWorkflowCatalog({ hasModel: async () => true, inspectModel: async () => 'available',
    inspectAsset: async kind => kind === 'lora' ? 'available' : 'unavailable', createId: () => id, now: () => 'now',
    store: { read: async () => structuredClone(state), save: async (entries, revision) => { state = { entries, revision: revision + 1 }; } } });
  const lora = { id: 'sample-lora', strength: 0.7, filename: 'a'.repeat(64) + '.safetensors' };
  const control = { id: 'sample-control', imageId: id, strength: 0.8, start: 0, end: 1,
    filename: 'b'.repeat(64) + '.safetensors', referenceName: 'ataraxia-input-' + id + '.png' };
  const graph = createComfyImageWorkflow({ prompt: 'sample', width: 64, height: 64, seed: 1, steps: 2, cfg: 5, loras: [lora], control },
    { checkpoint: 'model.safetensors', outputPrefix: 'ataraxia-1234567890123456', loras: [lora], control });
  const input = { name: 'Sample', modelId: 'sample', automatic: true, graph };
  const inspection = await catalog.inspect(input);
  assert.equal(inspection.assets.loras[0].status, 'available'); assert.equal(inspection.assets.control.status, 'unavailable');
  await catalog.save(input);
  assert.equal(await catalog.resolve({ modelId: 'sample' }), null);
  assert.equal((await catalog.resolve({ modelId: 'sample', loras: [lora], control })).id, id);
  await assert.rejects(catalog.resolve({ id, modelId: 'sample', loras: [{ ...lora, strength: 1 }], control }), /assets mismatch/u);
});

test('複数 LoRA の独自工程は順序と強度を照合する', async () => {
  let state = { revision: 0, entries: [] };
  const id = '12345678-1234-4234-8234-123456789abc';
  const catalog = createImageWorkflowCatalog({ hasModel: async () => true, inspectModel: async () => 'available',
    inspectAsset: async () => 'available', createId: () => id, now: () => 'now',
    store: { read: async () => structuredClone(state), save: async (entries, revision) => { state = { entries, revision: revision + 1 }; } } });
  const loras = ['a', 'b', 'c'].map((letter, index) => ({ id: 'lora-' + letter, strength: index / 2,
    filename: letter.repeat(64) + '.safetensors' }));
  const graph = createComfyImageWorkflow({ ...request, loras }, { checkpoint: 'model.safetensors',
    outputPrefix: 'ataraxia-1234567890123456', loras });
  const input = { name: 'Sample', modelId: 'sample', automatic: true, graph };
  assert.equal((await catalog.inspect(input)).assets.loras.length, 3);
  await catalog.save(input);
  assert.equal((await catalog.resolve({ modelId: 'sample', loras })).id, id);
  await assert.rejects(catalog.resolve({ id, modelId: 'sample', loras: [...loras].reverse() }), /assets mismatch/u);
});
