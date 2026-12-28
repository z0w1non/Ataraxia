import path from 'node:path';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { inspectSafetensors } from '../src/platform/safetensors-inspection.js';
import { resolveMediaModelAsset } from '../src/domain/media-backend-assets.js';

if (process.platform !== 'win32' || process.arch !== 'x64' || process.argv[2] !== '--install-approved-lip-sync') {
  throw new Error('明示実行が必要です。');
}
const ids = ['ltx-23-distilled-fp8', 'gemma-3-12b-fp4'];
const signal = AbortSignal.timeout(20 * 60 * 1000);
const checkCapacity = createMediaCapacityApplication({ observe: createNodeMediaCapacityAdapter({
  readGpuInventory: async () => ({ status: 'unknown', devices: [] })
}) });
const install = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  authorize: async asset => ids.includes(asset.id), checkCapacity });
for (const id of ids) {
  let last = -1;
  const installed = await install(id, { signal, resumeId: await install.partial(id, { signal }) ?? undefined, keepPartial: true,
    onProgress: progress => {
      if (progress.phase !== 'acquisition') { console.log(JSON.stringify({ id, phase: progress.phase })); return; }
      const step = Math.floor(progress.bytes * 10 / progress.total);
      if (step > last) { last = step; console.log(JSON.stringify({ id, percent: step * 10 })); }
    } });
  const result = await inspectSafetensors(path.join(installed.directory, resolveMediaModelAsset(id).entry), { signal });
  console.log(JSON.stringify({ id, verified: true, bytes: result.bytes, tensors: result.tensors }));
}
