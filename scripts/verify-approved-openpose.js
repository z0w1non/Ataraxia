import path from 'node:path';
import { createPoseControlPng, createPoseComparisonRequests } from './pose-control-fixture.js';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createInterface } from 'node:readline/promises';
import { createTestUserDataEnvironment } from '../tests-node/test-infrastructure/test-user-data-environment.js';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createManagedComfyService, createComfyUiRuntime } from '../src/composition/comfyui-runtime.js';
import { createManagedImageGeneration } from '../src/composition/managed-image-generation-runtime.js';
import { createGeneratedImageStorage } from '../src/platform/generated-image-storage.js';
import { createMediaModelCatalogApplication } from '../src/application/media-model-catalog-application.js';
import { curatedMediaModels } from '../src/domain/curated-media-models.js';
import { resolveMediaModelAsset } from '../src/domain/media-backend-assets.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { nvidiaCapacityQueryArguments, parseNvidiaCapacityQuery } from '../src/platform/electron-media-gpu-inventory.js';

const paired = process.argv[2] === '--approved-openpose-paired';
const visual = process.argv[2] === '--approved-openpose-visual' || paired;
if (process.platform !== 'win32' || (!visual && process.argv[2] !== '--evaluate-openpose')) throw Error('Explicit execution required');
if (paired && !process.stdin.isTTY) throw Error('姿勢比較の目視確認には対話端末が必要です。');
const maxDuration = paired ? 900000 : visual ? 840000 : 480000;
const deadline = process.env.ATARAXIA_EVAL_DEADLINE_MS === undefined ? Date.now() + maxDuration
  : Number(process.env.ATARAXIA_EVAL_DEADLINE_MS);
if (!Number.isSafeInteger(deadline) || deadline <= Date.now()) throw new Error('評価期限が無効です。');
const signal = AbortSignal.timeout(Math.min(maxDuration, deadline - Date.now())), run = promisify(execFile);
const isolated = createTestUserDataEnvironment(process.cwd());
const observe = createNodeMediaCapacityAdapter({ readGpuInventory: async ({ signal }) => {
  const { stdout } = await run('nvidia-smi', [...nvidiaCapacityQueryArguments], { signal, windowsHide: true, timeout: 5000 });
  return { status: 'complete', devices: parseNvidiaCapacityQuery(stdout) };
} });
const checkCapacity = createMediaCapacityApplication({ observe });
const installer = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  authorize: async () => false, checkCapacity });
const manager = createManagedComfyService({ selectGpu: async () => { throw Error('GPU required'); },
  createRuntime: gpuId => createComfyUiRuntime({ installer, workspace: path.join(isolated.root, 'comfyui-image-workspace'),
    authorize: async () => true, processPorts: { gpuId, memoryMode: 'low_memory' } }) });

let closed = false, input;
try {
  // 大きな固定資産を再ハッシュする前に、現在の生成容量を確認する。
  const models = curatedMediaModels().filter(model => ['sdxl-base-1', 'controlnet-openpose-sdxl'].includes(model.id));
  if (models.length !== 2) throw Error('Required model declarations are missing.');
  const requirements = { ram_bytes: models.reduce((sum, model) => sum + model.ram_bytes, 0),
    vram_bytes: models.reduce((sum, model) => sum + model.vram_bytes, 0),
    storage_bytes: models.reduce((sum, model) => sum + model.bytes, 64 * 1024 ** 2), temporary_bytes: 0 };
  const capacity = await checkCapacity({ phase: 'generation',
    paths: { destination: isolated.root, temporary: isolated.root }, requirements }, { signal });
  if (capacity.status !== 'available') {
    console.log(JSON.stringify({ result: 'capacity_unavailable', gpuState: capacity.gpu_state, checks: capacity.checks }));
    throw Error('Image capacity unavailable.');
  }
  for (const id of ['comfyui-nvidia','sdxl-base-1','controlnet-openpose-sdxl']) if (!await installer.inspect(id,{signal})) throw Error('Missing '+id);
  const catalog = createMediaModelCatalogApplication({ curatedModels: curatedMediaModels(), authorize: async action => action === 'use',
    now: () => new Date().toISOString(), store: { read: async () => ({ revision: 0, models: [] }), save: async () => {} },
    files: { inspect: async () => null, copyVerified: async () => {}, removeOwned: async () => {} },
    resolveCuratedLocation: async id => { const installed = await installer.inspect(id,{signal});
      return installed ? path.join(installed.directory,resolveMediaModelAsset(id).entry) : null; } });
  const storage = createGeneratedImageStorage({ root: path.join(isolated.root,'generated-images') });
  const source = await storage.importReference(createPoseControlPng(768));
  const runtime = createManagedImageGeneration({ directory: isolated.root, catalog, installer, backendManager: manager,
    checkCapacity, authorizeBackend: async () => true, storage });
  const begin = Date.now(), results = [];
  for (const request of createPoseComparisonRequests(source.id).slice(0, paired ? 2 : 1)) {
    const result = await runtime.generate(request, { signal });
    const saved = await storage.read(result.id);
    if ((request.control ? saved.metadata.control?.imageId !== source.id
        || saved.metadata.control?.sha256 !== resolveMediaModelAsset('controlnet-openpose-sdxl').sha256 : Boolean(saved.metadata.control))
        || saved.metadata.width !== 768 || saved.metadata.height !== 768) throw Error('Invalid output');
    results.push({ controlled: Boolean(request.control), id: result.id, sha256: saved.metadata.sha256 });
  }
  console.log(JSON.stringify({ result: 'pass', images: results.length, elapsedMs: Date.now() - begin,
    ...(paired ? { results } : { sha256: results[0].sha256 }), width: 768, height: 768 }));
  if (visual) {
    await manager.close(); closed = true;
    for (const result of results) console.log(JSON.stringify({ controlled: result.controlled,
      visualFile: path.join(isolated.root, 'generated-images', result.id + '.png') }));
    if (process.stdin.isTTY) {
      input = createInterface({input:process.stdin, output:process.stdout});
      await input.question('目視確認後に Enter を押すと所有領域を清掃します。', {signal});
    }
  }
} finally { input?.close(); try { if (!closed) await manager.close(); } finally { isolated.cleanup(); } }
