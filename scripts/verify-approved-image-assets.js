import { readModelStorageDirectory } from './model-storage-directory.js';
import { randomUUID, createHash } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { createReadStream } from 'node:fs';
import { appendFile, mkdir, open, readFile, stat, writeFile } from 'node:fs/promises';
import { crc32, deflateSync } from 'node:zlib';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createComfyUiRuntime, createManagedComfyService } from '../src/composition/comfyui-runtime.js';
import { createManagedImageGeneration } from '../src/composition/managed-image-generation-runtime.js';
import { createQueuedImageGeneration } from '../src/composition/queued-image-generation.js';
import { resolveMediaBackendAsset, resolveMediaModelAsset } from '../src/domain/media-backend-assets.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { nvidiaCapacityQueryArguments, parseNvidiaCapacityQuery } from '../src/platform/electron-media-gpu-inventory.js';
import { createComfyUiWorkspace } from '../src/platform/comfyui-workspace.js';
import { approvedControlnetAsset, approvedControlnetId } from './approved-controlnet-asset.js';
import { approvedLoraAsset, approvedLoraId } from './approved-sdxl-lora-asset.js';
import { createImageWorkflowCatalog } from '../src/application/image-workflow-catalog.js';
import { createComfyImageWorkflow } from '../src/domain/comfy-image-workflow.js';

const mode = process.argv[2];
if (process.platform !== 'win32' || process.arch !== 'x64' || process.argv.length !== 3
    || !['--upscale-approved', '--controlnet-approved', '--lora-approved', '--lora-workflow-approved', '--controlnet-workflow-approved'].includes(mode)) throw new Error('明示実行が必要です。');
const workflow = mode.includes('workflow'), upscale = mode === '--upscale-approved', lora = mode.includes('lora');
const limitMs = (upscale ? 15 : 20) * 60000;
const kind = upscale ? 'upscale' : lora ? 'lora' : 'controlnet';
let deadline = Date.now() + limitMs;
if (workflow) {
  const previous = path.resolve('runtime/approved-' + kind + '-evaluation.jsonl');
  const rows = (await readFile(previous, 'utf8')).trim().split(/\r?\n/u).map(JSON.parse);
  if (rows.filter(row => row.phase === 'request').length !== 1 || rows.at(-1)?.phase !== 'complete') {
    throw new Error('先行実測を確認できません。');
  }
  deadline = (await stat(previous)).birthtimeMs + limitMs;
  if (deadline <= Date.now()) throw new Error('承認時間を超過しました。');
}
const ledger = path.resolve('runtime/approved-' + kind + (workflow ? '-workflow' : '') + '-evaluation.jsonl');
const handle = await open(ledger, 'wx');
try { await handle.writeFile(JSON.stringify({ phase: 'start', limit_ms: limitMs, deadline, max_images: 1 }) + '\n'); }
finally { await handle.close(); }
const record = async value => { await appendFile(ledger, JSON.stringify(value) + '\n'); console.log(JSON.stringify(value)); };
const controller = new AbortController(), signal = controller.signal;
const timer = setTimeout(() => controller.abort(new Error('承認時間を超過しました。')), deadline - Date.now());
const run = promisify(execFile);
const observe = createNodeMediaCapacityAdapter({ readGpuInventory: async ({ signal }) => {
  const { stdout } = await run('nvidia-smi', [...nvidiaCapacityQueryArguments], { windowsHide: true, timeout: 5000, signal });
  return { status: 'complete', devices: parseNvidiaCapacityQuery(stdout) };
} });
const checkCapacity = createMediaCapacityApplication({ observe });
const controlAsset = approvedControlnetAsset();
const loraAsset = approvedLoraAsset();
const install = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  resolveAsset: id => id === approvedControlnetId ? controlAsset : id === approvedLoraId ? loraAsset : id === 'sdxl-base-1'
    ? resolveMediaModelAsset(id) : resolveMediaBackendAsset(id),
  authorize: async () => false, checkCapacity });

// 幾何図形から評価専用の入力画像を作成する。
function syntheticPng(size, edges) {
  const rows = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const distance = Math.hypot(x - size * 0.38, y - size * 0.45);
    const circle = distance < size * 0.19;
    const box = x > size * 0.53 && x < size * 0.82 && y > size * 0.40 && y < size * 0.75;
    const edge = Math.abs(distance - size * 0.19) < 2 || (box && (
      x < size * 0.53 + 3 || x > size * 0.82 - 3 || y < size * 0.40 + 3 || y > size * 0.75 - 3));
    const rgb = edges ? (edge ? [255, 255, 255] : [0, 0, 0])
      : circle ? [220, 75, 45] : box ? [40, 110, 210] : [235, 230, 210];
    const offset = y * (size * 3 + 1) + 1 + x * 3;
    for (let c = 0; c < 3; c++) rows[offset + c] = rgb[c];
  }
  const chunk = (name, data) => {
    const out = Buffer.alloc(data.length + 12);
    out.writeUInt32BE(data.length); out.write(name, 4); data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length); return out;
  };
  const header = Buffer.alloc(13); header.writeUInt32BE(size); header.writeUInt32BE(size, 4);
  header[8] = 8; header[9] = 2;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
async function verifyFile(file, expectedBytes, expectedHash) {
  const hash = createHash('sha256'); let bytes = 0;
  for await (const part of createReadStream(file, { signal })) { bytes += part.length; hash.update(part); }
  if (bytes !== expectedBytes || hash.digest('hex') !== expectedHash) throw new Error('モデルの照合に失敗しました。');
}
let manager, queue;
try {
  const backend = await install.inspect('comfyui-nvidia', { signal });
  if (!backend) throw new Error('ComfyUI がありません。');
  let assetDescriptor, assetFile;
  if (upscale) {
    assetFile = path.resolve(readModelStorageDirectory(), 'upscale_models', 'RealESRGAN_x4plus.safetensors');
    assetDescriptor = { id: 'realesrgan-x4plus', bytes: 66857836,
      sha256: '37f9a931c215f040aa6d50f711f2cb115f713c46df1d0d6469a8bd7bfe9a60bb' };
  } else {
    assetDescriptor = lora ? loraAsset : controlAsset;
    const installed = await install.inspect(assetDescriptor.id, { signal });
    if (!installed) throw new Error('追加モデルがありません。');
    assetFile = path.join(installed.directory, assetDescriptor.entry);
  }
  await verifyFile(assetFile, assetDescriptor.bytes, assetDescriptor.sha256);
  const base = await install.inspect('sdxl-base-1', { signal });
  if (!base) throw new Error('SDXL がありません。');
  const root = path.resolve('runtime/managed-sdxl-evaluation-workspace');
  await createComfyUiWorkspace(root)({ signal });
  const directory = path.join(root, 'product-evaluation-' + randomUUID());
  await mkdir(directory);
  await writeFile(path.join(directory, '.ataraxia-evaluation-owner'), 'ataraxia-image-evaluation-v1', { flag: 'wx' });
  const descriptor = (asset, file, ram, vram) => ({ id: asset.id, bytes: asset.bytes, sha256: asset.sha256,
    ram_bytes: ram * 1024 ** 3, vram_bytes: vram * 1024 ** 3, locations: [{ ref: file }] });
  const descriptors = new Map([
    ['sdxl-base-1', descriptor(resolveMediaModelAsset('sdxl-base-1'), path.join(base.directory, 'sd_xl_base_1.0.safetensors'), 4, 4)],
    [assetDescriptor.id, descriptor(assetDescriptor, assetFile, 2, upscale ? 1 : 2)]
  ]);
  manager = createManagedComfyService({ selectGpu: async () => { throw new Error('GPU 選択が必要です。'); },
    getMemoryMode: () => 'automatic', createRuntime: (gpuId, memoryMode) => createComfyUiRuntime({
      installer: { inspect: async () => backend }, workspace: path.join(directory, 'comfyui-image-workspace'),
      authorize: async () => true, processPorts: { gpuId, memoryMode, spawnImpl: (file, args, options) => {
        const child = spawn(file, args, { ...options, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
        child.stdout?.resume(); child.stderr?.resume(); return child;
      } } }) });
  let catalog;
  const images = createManagedImageGeneration({ directory, backendManager: manager, checkCapacity,
    ...(workflow ? { workflowCatalog: { resolve: selection => catalog.resolve(selection) } } : {}),
    installer: { inspect: async id => id === 'comfyui-nvidia' ? backend : null }, authorizeBackend: async () => true,
    catalog: { select: async ({ modelId }) => ({ model: descriptors.get(modelId), requiresAcquisition: false }),
      markUsed: async () => {} } });
  queue = createQueuedImageGeneration({ directory, images });
  const source = lora ? null : await queue.importReference(syntheticPng(upscale ? 512 : 768, !upscale));
  const request = upscale ? { operation: 'upscale', imageId: source.id, modelId: assetDescriptor.id, scale: 4 }
    : lora ? { modelId: 'sdxl-base-1', prompt: 'A small whimsical fantasy creature in a forest, colorful illustration',
      negative: '', width: 768, height: 768, steps: 20, cfg: 6, seed: 402, lora: { id: assetDescriptor.id, strength: 0.8 } }
    : { modelId: 'sdxl-base-1', prompt: 'A red sphere on the left and a blue cube on the right, simple studio illustration',
      negative: '', width: 768, height: 768, steps: 20, cfg: 6, seed: 401,
      control: { id: assetDescriptor.id, imageId: source.id, strength: 0.8, start: 0, end: 1 } };
  if (workflow) {
    let state = { revision: 0, entries: [] };
    catalog = createImageWorkflowCatalog({ createId: randomUUID, now: () => new Date().toISOString(),
      hasModel: async id => id === 'sdxl-base-1', store: {
        read: async () => structuredClone(state), save: async (entries, revision) => {
          if (revision !== state.revision) throw new Error('版が競合しました。');
          state = { entries: structuredClone(entries), revision: revision + 1 };
        }
      } });
    const graph = createComfyImageWorkflow(request, {
      checkpoint: resolveMediaModelAsset('sdxl-base-1').sha256 + '.safetensors',
      outputPrefix: 'ataraxia-1234567890123456',
      ...(lora ? { lora: { ...request.lora, filename: assetDescriptor.sha256 + '.safetensors' } }
        : { control: { ...request.control, filename: assetDescriptor.sha256 + '.safetensors',
          referenceName: 'ataraxia-input-12345678-1234-4234-8234-123456789abc.png' } })
    });
    const definition = { name: 'Evaluation', modelId: 'sdxl-base-1', automatic: false, graph };
    const first = await catalog.save(definition), secondGraph = structuredClone(graph);
    Object.assign(secondGraph['5'].inputs, { sampler_name: 'dpmpp_2m', scheduler: 'karras' });
    await catalog.save({ ...definition, graph: secondGraph }, { id: first.id, version: 1 });
    Object.assign(request, { workflowId: first.id, workflowVersion: 2 });
  }
  await record({ phase: 'request', count: 1, source_sha256: source?.sha256 ?? null, model_sha256: assetDescriptor.sha256 });
  const begin = performance.now(), result = await queue.generate(request, { signal });
  const saved = await queue.read(result.id), job = (await queue.jobs()).find(item => item.result?.id === result.id);
  if (job?.status !== 'completed' || saved.metadata.sha256 !== job.checkpoints?.[upscale ? 'upscale' : 'image']?.sha256
      || (upscale ? saved.metadata.parentId !== source.id : lora ? saved.metadata.lora?.sha256 !== assetDescriptor.sha256
        : saved.metadata.control?.imageId !== source.id)
      || (workflow && (saved.metadata.workflow?.id !== request.workflowId || saved.metadata.workflow?.version !== 2))) {
    throw new Error('保存結果の照合に失敗しました。');
  }
  await record({ phase: 'image', elapsed_ms: Math.round(performance.now() - begin), id: result.id,
    sha256: result.sha256, width: result.width, height: result.height, job: job.id });
  await record({ phase: 'complete', images: 1 });
} catch (error) {
  await record({ phase: 'failure', code: error.code ?? error.name }); throw error;
} finally {
  try { try { if (queue) await queue.close(); } finally { if (manager) await manager.close(); } }
  finally { clearTimeout(timer); }
}
