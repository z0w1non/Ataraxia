import path from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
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

if (process.platform !== 'win32' || process.argv[2] !== '--evaluate-openpose') throw Error('Explicit execution required');
const signal = AbortSignal.timeout(480000), run = promisify(execFile);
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

// 合成した骨格の線だけを制御画像として使用する。
function posePng(size) {
  const points = [[.5,.13],[.5,.26],[.35,.3],[.25,.47],[.2,.62],[.65,.3],[.75,.47],[.8,.62],
    [.42,.56],[.4,.73],[.37,.92],[.58,.56],[.6,.73],[.63,.92]];
  const links = [[0,1],[1,2],[2,3],[3,4],[1,5],[5,6],[6,7],[1,8],[8,9],[9,10],[1,11],[11,12],[12,13]];
  const colors = [[255,80,40],[255,180,30],[200,255,30],[60,255,100],[30,220,255],[50,90,255],[180,60,255]];
  const rows = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const px = x / size, py = y / size;
    for (const [i, [a,b]] of links.entries()) {
      const [ax,ay] = points[a], [bx,by] = points[b], dx = bx-ax, dy = by-ay;
      const t = Math.max(0, Math.min(1, ((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy)));
      if (Math.hypot(px-ax-t*dx, py-ay-t*dy) < .006) {
        const offset = y*(size*3+1)+1+x*3; rows.set(colors[i%colors.length], offset); break;
      }
    }
  }
  const chunk = (name, data) => { const out = Buffer.alloc(data.length+12); out.writeUInt32BE(data.length); out.write(name,4);
    data.copy(out,8); out.writeUInt32BE(crc32(out.subarray(4,8+data.length)),8+data.length); return out; };
  const header = Buffer.alloc(13); header.writeUInt32BE(size); header.writeUInt32BE(size,4); header[8]=8; header[9]=2;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);
}
try {
  for (const id of ['comfyui-nvidia','sdxl-base-1','controlnet-openpose-sdxl']) if (!await installer.inspect(id,{signal})) throw Error('Missing '+id);
  const catalog = createMediaModelCatalogApplication({ curatedModels: curatedMediaModels(), authorize: async action => action === 'use',
    now: () => new Date().toISOString(), store: { read: async () => ({ revision: 0, models: [] }), save: async () => {} },
    files: { inspect: async () => null, copyVerified: async () => {}, removeOwned: async () => {} },
    resolveCuratedLocation: async id => { const installed = await installer.inspect(id,{signal});
      return installed ? path.join(installed.directory,resolveMediaModelAsset(id).entry) : null; } });
  const storage = createGeneratedImageStorage({ root: path.join(isolated.root,'generated-images') });
  const source = await storage.importReference(posePng(768));
  const runtime = createManagedImageGeneration({ directory: isolated.root, catalog, installer, backendManager: manager,
    checkCapacity, authorizeBackend: async () => true, storage });
  const begin = Date.now();
  const result = await runtime.generate({ modelId:'sdxl-base-1', prompt:'Full body illustration of a person standing with arms bent, neutral background',
    negative:'', width:768,height:768,steps:20,cfg:6,seed:401,
    control:{id:'controlnet-openpose-sdxl',imageId:source.id,strength:0.8,start:0,end:1} },{signal});
  const saved = await storage.read(result.id);
  if (saved.metadata.control?.imageId !== source.id || saved.metadata.control?.sha256 !== resolveMediaModelAsset('controlnet-openpose-sdxl').sha256
      || saved.metadata.width !== 768 || saved.metadata.height !== 768) throw Error('Invalid output');
  console.log(JSON.stringify({result:'pass',images:1,elapsedMs:Date.now()-begin,sha256:saved.metadata.sha256,width:768,height:768}));
} finally { try { await manager.close(); } finally { isolated.cleanup(); } }
