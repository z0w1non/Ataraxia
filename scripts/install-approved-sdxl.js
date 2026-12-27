import path from 'node:path';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { resolveMediaModelAsset, resolveMediaBackendAsset } from '../src/domain/media-backend-assets.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { inspectSafetensors } from '../src/platform/safetensors-inspection.js';

// 承認された固定モデルだけを管理領域に導入する。推論は実行しない。
const option = process.argv.slice(2).join(' ');
if (process.platform !== 'win32' || process.arch !== 'x64'
    || !['--install-approved', '--install-approved-comfyui'].includes(option)) throw new Error('明示実行が必要です。');
const id = option === '--install-approved' ? 'sdxl-base-1' : 'comfyui-nvidia';
const checkCapacity = createMediaCapacityApplication({ observe: createNodeMediaCapacityAdapter({
  readGpuInventory: async () => ({ status: 'unknown', devices: [] })
}) });
const install = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  resolveAsset: assetId => assetId === 'sdxl-base-1' ? resolveMediaModelAsset(assetId) : resolveMediaBackendAsset(assetId),
  authorize: async asset => asset.id === id, checkCapacity });
let last = -1;
const resumeId = await install.partial(id) ?? undefined;
const installed = await install(id, { resumeId, keepPartial: true, onProgress: progress => {
  if (progress.phase !== 'acquisition') { console.log(JSON.stringify({ phase: progress.phase })); return; }
  const percent = Math.floor(progress.bytes * 10 / progress.total);
  if (percent > last) { last = percent; console.log(JSON.stringify({ phase: 'acquisition', percent: percent * 10 })); }
} });
const inspected = id === 'sdxl-base-1' ? await inspectSafetensors(path.join(installed.directory, 'sd_xl_base_1.0.safetensors')) : null;
console.log(JSON.stringify({ id: installed.id, verified: true, ...(inspected ? { bytes: inspected.bytes, tensors: inspected.tensors } : {}) }));
