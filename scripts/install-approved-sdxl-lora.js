import path from 'node:path';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { inspectSafetensors } from '../src/platform/safetensors-inspection.js';
import { approvedLoraAsset, approvedLoraId } from './approved-sdxl-lora-asset.js';

if (process.platform !== 'win32' || process.arch !== 'x64' || process.argv[2] !== '--install-approved-lora') {
  throw new Error('明示実行が必要です。');
}
const asset = approvedLoraAsset();
const checkCapacity = createMediaCapacityApplication({ observe: createNodeMediaCapacityAdapter({
  readGpuInventory: async () => ({ status: 'unknown', devices: [] })
}) });
const install = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  resolveAsset: key => { if (key !== approvedLoraId) throw new Error('Unknown asset.'); return asset; },
  authorize: async descriptor => descriptor.id === approvedLoraId, checkCapacity });
const installed = await install(approvedLoraId, { resumeId: await install.partial(approvedLoraId) ?? undefined, keepPartial: true });
const verified = await inspectSafetensors(path.join(installed.directory, asset.entry));
console.log(JSON.stringify({ id: approvedLoraId, verified: true, bytes: verified.bytes, tensors: verified.tensors }));
