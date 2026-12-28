import path from 'node:path';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { inspectSafetensors } from '../src/platform/safetensors-inspection.js';
import { approvedControlnetAsset, approvedControlnetId } from './approved-controlnet-asset.js';

if (process.platform !== 'win32' || process.arch !== 'x64' || process.argv[2] !== '--install-approved-controlnet') {
  throw new Error('明示実行が必要です。');
}
const id = approvedControlnetId, asset = approvedControlnetAsset();
const checkCapacity = createMediaCapacityApplication({ observe: createNodeMediaCapacityAdapter({
  readGpuInventory: async () => ({ status: 'unknown', devices: [] })
}) });
const install = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  resolveAsset: key => { if (key !== id) throw new Error('Unknown asset.'); return asset; },
  authorize: async descriptor => descriptor.id === id, checkCapacity });
let last = -1;
const installed = await install(id, { resumeId: await install.partial(id) ?? undefined, keepPartial: true, onProgress: progress => {
  if (progress.phase !== 'acquisition') { console.log(JSON.stringify({ id, phase: progress.phase })); return; }
  const step = Math.floor(progress.bytes * 10 / progress.total);
  if (step > last) { last = step; console.log(JSON.stringify({ id, percent: step * 10 })); }
} });
const verified = await inspectSafetensors(path.join(installed.directory, asset.entry));
console.log(JSON.stringify({ id, verified: true, bytes: verified.bytes, tensors: verified.tensors }));
