import { randomUUID } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { appendFile, lstat, mkdir, open, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { freemem, totalmem } from 'node:os';
import { performance } from 'node:perf_hooks';
import path from 'node:path';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createComfyUiRuntime, createManagedComfyService } from '../src/composition/comfyui-runtime.js';
import { createManagedImageGeneration } from '../src/composition/managed-image-generation-runtime.js';
import { createQueuedImageGeneration } from '../src/composition/queued-image-generation.js';
import { resolveMediaBackendAsset, resolveMediaModelAsset } from '../src/domain/media-backend-assets.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { nvidiaCapacityQueryArguments, parseNvidiaCapacityQuery } from '../src/platform/electron-media-gpu-inventory.js';
import { assessMediaMemoryComparison } from './media-memory-comparison.js';

// 許可後にだけ明示実行する。期限は許可された時刻を指定し、最大20分とする。
const deadline = Number(process.argv[3]);
const start = Date.now();
if (process.platform !== 'win32' || process.arch !== 'x64' || process.argv.length !== 4
    || process.argv[2] !== '--approved' || !Number.isSafeInteger(deadline)
    || deadline <= start || deadline - start > 20 * 60_000) throw new Error('Explicit bounded approval is required.');
const id = randomUUID(), root = path.resolve('runtime'), directory = path.join(root, 'memory-evaluation-' + id);
const ledger = path.join(root, 'memory-evaluation-' + id + '.jsonl');
if (path.relative(root, await realpath(root)) !== '') throw new Error('Linked evaluation root.');
const handle = await open(ledger, 'wx');
try { await handle.writeFile(JSON.stringify({ phase: 'start', directory, id, start, deadline }) + '\n'); }
finally { await handle.close(); }
const record = async entry => { await appendFile(ledger, JSON.stringify(entry) + '\n'); console.log(JSON.stringify(entry)); };
const controller = new AbortController(), signal = controller.signal;
const timer = setTimeout(() => controller.abort(new Error('Approval deadline reached.')), deadline - Date.now());
const run = promisify(execFile);
const inventory = async () => {
  const { stdout } = await run('nvidia-smi', [...nvidiaCapacityQueryArguments], { windowsHide: true, timeout: 5000, signal });
  return parseNvidiaCapacityQuery(stdout);
};
const observe = createNodeMediaCapacityAdapter({ readGpuInventory: async () => ({ status: 'complete', devices: await inventory() }) });
const checkCapacity = createMediaCapacityApplication({ observe });
const install = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  resolveAsset: id => id === 'sdxl-base-1' ? resolveMediaModelAsset(id) : resolveMediaBackendAsset(id),
  authorize: async () => false, checkCapacity });

// 作成時に記録した領域だけを、終了後にリンクがないことを確認して清掃する。
async function cleanOwned() {
  const marker = path.join(directory, '.owner');
  if (path.dirname(directory) !== root || path.basename(directory) !== 'memory-evaluation-' + id
      || path.relative(directory, await realpath(directory)) !== '' || (await lstat(directory)).isSymbolicLink()
      || !(await lstat(marker)).isFile() || path.relative(marker, await realpath(marker)) !== ''
      || await readFile(marker, 'utf8') !== id) throw new Error('Unsafe evaluation directory.');
  async function inspect(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name), info = await lstat(file);
      if (info.isSymbolicLink() || path.relative(file, await realpath(file)) !== '') throw new Error('Linked evaluation entry.');
      if (info.isDirectory()) await inspect(file);
      else if (!info.isFile()) throw new Error('Unexpected evaluation entry.');
    }
  }
  await inspect(directory);
  await rm(directory, { recursive: true });
}
let manager, queue, created = false, stopped = false;
try {
  const model = await install.inspect('sdxl-base-1', { signal }), backend = await install.inspect('comfyui-nvidia', { signal });
  if (!model || !backend) throw new Error('Verified local assets are required.');
  await mkdir(directory); created = true;
  await writeFile(path.join(directory, '.owner'), id, { flag: 'wx' });
  const asset = resolveMediaModelAsset('sdxl-base-1');
  const descriptor = { id: asset.id, sha256: asset.sha256, bytes: asset.bytes, ram_bytes: 4 * 1024 ** 3,
    vram_bytes: 4 * 1024 ** 3, locations: [{ ref: path.join(model.directory, 'sd_xl_base_1.0.safetensors') }] };
  const devices = await inventory();
  if (devices.length !== 1 || devices[0].free_bytes === null || devices[0].total_bytes === null) throw new Error('One measurable GPU is required.');
  const device = devices[0], limits = { ramBytes: totalmem(), vramBytes: device.total_bytes }, rows = [];
  let images, mode;
  queue = createQueuedImageGeneration({ directory, images: { generate: (...args) => images.generate(...args),
    read: id => images.read(id), list: () => images.list(), exportTo: (...args) => images.exportTo(...args) } });
  const request = { modelId: asset.id, prompt: 'A small blue ceramic teapot on a wooden table, soft studio light',
    negative: '', width: 768, height: 768, steps: 20, cfg: 6, seed: 401 };
  const workload = JSON.stringify([asset.sha256, request]);
  for (let round = 0; round < 3; round++) for (const next of (round % 2 ? ['low_memory', 'automatic'] : ['automatic', 'low_memory'])) {
    signal.throwIfAborted();
    if (manager) { await manager.close(); manager = null; }
    mode = next;
    manager = createManagedComfyService({ selectGpu: async () => device.id, getMemoryMode: () => mode,
      createRuntime: (gpuId, memoryMode) => createComfyUiRuntime({ installer: { inspect: async () => backend },
        workspace: path.join(directory, 'comfyui-image-workspace'), authorize: async () => true,
        processPorts: { gpuId, memoryMode, spawnImpl: (file, args, options) => {
          const child = spawn(file, args, { ...options, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
          child.stdout?.resume(); child.stderr?.resume(); return child;
        } } }) });
    images = createManagedImageGeneration({ directory, backendManager: manager, checkCapacity,
      installer: { inspect: async () => backend }, authorizeBackend: async () => true,
      catalog: { select: async () => ({ model: descriptor, requiresAcquisition: false }), markUsed: async () => {} } });
    let ramBytes = 0, vramBytes = 0, samplingError = false, sampling = true;
    const sample = async () => {
      try {
        const current = (await inventory()).find(item => item.id === device.id);
        if (current?.free_bytes == null || current.total_bytes !== device.total_bytes) throw new Error('GPU observation unavailable.');
        ramBytes = Math.max(ramBytes, totalmem() - freemem());
        vramBytes = Math.max(vramBytes, current.total_bytes - current.free_bytes);
      } catch { samplingError = true; }
    };
    await sample();
    const samplingLoop = (async () => { while (sampling && !signal.aborted) {
      await new Promise(resolve => setTimeout(resolve, 2000));
      if (sampling && !signal.aborted) await sample();
    } })();
    const begin = performance.now();
    let result, elapsedMs;
    try { result = await queue.generate(request, { signal }); elapsedMs = Math.round(performance.now() - begin); }
    finally { sampling = false; await samplingLoop; await sample(); }
    const saved = await queue.read(result.id);
    const row = { mode, round, workload, device: device.id, status: 'complete',
      quality: !samplingError && saved.metadata.width === 768 && saved.metadata.height === 768 ? 'pass' : 'unknown',
      elapsedMs, ramBytes, vramBytes };
    rows.push(row); await record({ phase: 'trial', ...row, sha256: saved.metadata.sha256 });
  }
  await record({ phase: 'comparison', ...assessMediaMemoryComparison(rows, limits),
    observation: 'system-wide sampled RAM and VRAM; technical image checks only' });
} catch (error) { await record({ phase: 'failure', code: error.code ?? error.name }); throw error; }
finally {
  clearTimeout(timer);
  try {
    try { if (queue) await queue.close(); } finally { if (manager) await manager.close(); }
    stopped = true;
  } finally {
    if (created && stopped) {
      try { await cleanOwned(); await record({ phase: 'cleaned', directory }); }
      catch { await record({ phase: 'retained', directory, reason: 'ownership_or_cleanup_unverified' }); }
    }
  }
}
