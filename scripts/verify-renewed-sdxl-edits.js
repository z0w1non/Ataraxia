import { randomUUID } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { appendFile, mkdir, open, writeFile } from 'node:fs/promises';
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
import { compareMediaResourcePolicies } from '../src/domain/media-resource-policy.js';
import { createSdxlEditEvaluationCases } from './sdxl-edit-evaluation-cases.js';
import { createSdxlEditEvaluationWorkflows } from './sdxl-edit-evaluation-workflows.js';
import { measureSdxlEditPixels } from './measure-sdxl-edit-pixels.js';

// 新たな承認後にだけ明示実行する。中断した台帳は再利用しない。
const mode = process.argv[2];
const limit = mode === '--run-renewed-6' ? 6 : 0;
if (process.platform !== 'win32' || process.arch !== 'x64' || process.argv.length !== 3 || !limit) {
  throw new Error('Explicit Windows x64 image evaluation approval is required.');
}
const ledger = path.resolve('runtime/renewed-sdxl-edit-evaluation.jsonl');
const started = Date.now(), deadline = Date.parse('2026-12-27T14:24:41Z');
if (started >= deadline) throw new Error('Approval expired.');
const file = await open(ledger, 'wx');
try { await file.writeFile(JSON.stringify({ phase: 'start', started, deadline, limit }) + '\n'); }
finally { await file.close(); }
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(new Error('Image evaluation deadline exceeded.')), deadline - Date.now());
const signal = controller.signal;
const record = async value => { await appendFile(ledger, JSON.stringify(value) + '\n'); console.log(JSON.stringify(value)); };
const run = promisify(execFile);
const observe = createNodeMediaCapacityAdapter({ readGpuInventory: async ({ signal: querySignal }) => {
  const { stdout } = await run('nvidia-smi', [...nvidiaCapacityQueryArguments], { windowsHide: true, timeout: 5000, signal: querySignal });
  return { status: 'complete', devices: parseNvidiaCapacityQuery(stdout) };
} });
const assess = createMediaCapacityApplication({ observe });
const checkCapacity = async (...args) => {
  const assessment = await assess(...args);
  await record({ phase: 'capacity', status: assessment.status,
    policies: compareMediaResourcePolicies({ capacity: assessment.status, conversation: { state: 'absent', owned: false } }) });
  return assessment;
};
const install = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  resolveAsset: id => id === 'sdxl-base-1' ? resolveMediaModelAsset(id) : resolveMediaBackendAsset(id),
  authorize: async () => false, checkCapacity });
const directory = path.resolve('runtime/managed-sdxl-evaluation-workspace');
let manager, queue, calls = 0;
try {
  const model = await install.inspect('sdxl-base-1', { signal });
  const backend = await install.inspect('comfyui-nvidia', { signal });
  if (!model || !backend) throw new Error('Verified local assets are required.');
  await createComfyUiWorkspace(directory)({ signal });
  // 製品キューと生成物は既存の評価成果から分離する。既存の同名領域は使用しない。
  const productDirectory = path.join(directory, 'product-evaluation-' + randomUUID());
  await mkdir(productDirectory);
  await writeFile(path.join(productDirectory, '.ataraxia-evaluation-owner'), 'ataraxia-image-evaluation-v1', { flag: 'wx' });
  const asset = resolveMediaModelAsset('sdxl-base-1');
  const descriptor = { id: 'sdxl-base-1', sha256: asset.sha256, bytes: asset.bytes,
    ram_bytes: 4 * 1024 ** 3, vram_bytes: 4 * 1024 ** 3,
    locations: [{ ref: path.join(model.directory, 'sd_xl_base_1.0.safetensors') }] };
  const resolveWorkflow = createSdxlEditEvaluationWorkflows('sd_xl_base_1.0.safetensors');
  const sources = new Map();
  let images, memoryMode;
  queue = createQueuedImageGeneration({ directory: productDirectory, images: {
    generate: (...args) => images.generate(...args), read: id => images.read(id),
    list: () => images.list(), exportTo: (...args) => images.exportTo(...args)
  } });
  for (const item of createSdxlEditEvaluationCases(12).slice(0, 4)) {
    signal.throwIfAborted();
    if (calls >= limit || Date.now() >= deadline) throw new Error('Image budget exhausted.');
    if (memoryMode !== item.memoryMode) {
      if (manager) { await manager.close(); manager = null; }
      memoryMode = item.memoryMode;
      manager = createManagedComfyService({
        selectGpu: async () => { throw new Error('A capacity-selected GPU is required.'); },
        getMemoryMode: () => memoryMode,
        createRuntime: (gpuId, mode) => createComfyUiRuntime({ installer: { inspect: async () => backend },
          workspace: path.join(productDirectory, 'comfyui-image-workspace'), authorize: async () => true,
          processPorts: { gpuId, memoryMode: mode, spawnImpl: (file, args, options) => {
            const child = spawn(file, args, { ...options, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
            child.stdout?.resume(); child.stderr?.resume(); return child;
          } } })
      });
      images = createManagedImageGeneration({ directory: productDirectory, backendManager: manager, checkCapacity,
        installer: { inspect: async id => id === 'comfyui-nvidia' ? backend : null },
        authorizeBackend: async () => true, workflowCatalog: { resolve: resolveWorkflow.resolveSelection },
        catalog: { select: async ({ modelId }) => ({ model: modelId === descriptor.id ? descriptor : null,
          requiresAcquisition: false }), markUsed: async () => {} } });
      await record({ phase: 'memory_mode', mode: memoryMode });
    }
    const source = item.source ? sources.get(item.source) : null;
    if (item.source && !source) throw new Error('Synthetic reference unavailable.');
    const version = item.id.startsWith('reference-') || item.id.startsWith('outpaint-') ? 2 : 1;
    const workflow = await resolveWorkflow(item.request, version);
    calls++;
    await record({ phase: 'request', number: calls, case: item.id });
    const begin = performance.now();
    const result = await queue.generate({ ...item.request, ...(source ? { parentId: source.id } : {}),
      workflowId: workflow.id, workflowVersion: version }, { signal });
    const elapsedMs = Math.round(performance.now() - begin);
    const saved = await queue.read(result.id);
    const job = (await queue.jobs()).find(entry => entry.result?.id === result.id);
    if (job?.status !== 'completed' || job.checkpoints?.image?.sha256 !== saved.metadata.sha256
        || saved.metadata.parentId !== (source?.id ?? null)
        || saved.metadata.workflow?.id !== workflow.id || saved.metadata.workflow?.version !== version) {
      throw new Error('Persisted job or image lineage mismatch.');
    }
    const pixels = source ? measureSdxlEditPixels(source.bytes, saved.bytes, item.request.edit) : null;
    if (!source) sources.set(item.id, { id: result.id, bytes: saved.bytes });
    await record({ phase: 'image', number: calls, case: item.id, memoryMode, job: { id: job.id, attempt: job.attempt, status: job.status },
      workflow: { id: workflow.id, version, sampling: workflow.sampling }, elapsed_ms: elapsedMs, pixels,
      result: { id: result.id, sha256: result.sha256, width: result.width, height: result.height,
        parentId: result.parentId } });
  }
  await record({ phase: 'complete', calls });
} catch (error) {
  await record({ phase: 'failure', code: error.code ?? error.name });
  throw error;
} finally {
  try { try { if (queue) await queue.close(); } finally { if (manager) await manager.close(); } }
  finally { clearTimeout(timer); }
}
