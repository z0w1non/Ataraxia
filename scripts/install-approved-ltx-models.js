import path from 'node:path';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { resolveMediaModelAsset } from '../src/domain/media-backend-assets.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { inspectSafetensors } from '../src/platform/safetensors-inspection.js';

// 許可された固定版の取得と形式検査だけを行う。推論は起動しない。
if (process.platform !== 'win32' || process.arch !== 'x64' || process.argv[2] !== '--install-approved-ltx') {
  throw new Error('明示実行が必要です。');
}
const ids = ['ltxv-2b-098-fp8', 't5xxl-fp16'];
const checkCapacity = createMediaCapacityApplication({ observe: createNodeMediaCapacityAdapter({
  readGpuInventory: async () => ({ status: 'unknown', devices: [] })
}) });
const install = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  resolveAsset: resolveMediaModelAsset, authorize: async asset => ids.includes(asset.id), checkCapacity });
for (const id of ids) {
  let last = -1;
  const resumeId = await install.partial(id) ?? undefined;
  const installed = await install(id, { resumeId, keepPartial: true, onProgress: progress => {
    if (progress.phase !== 'acquisition') { console.log(JSON.stringify({ id, phase: progress.phase })); return; }
    const step = Math.floor(progress.bytes * 10 / progress.total);
    if (step > last) { last = step; console.log(JSON.stringify({ id, percent: step * 10 })); }
  } });
  const inspected = await inspectSafetensors(path.join(installed.directory, resolveMediaModelAsset(id).entry));
  console.log(JSON.stringify({ id, verified: true, bytes: inspected.bytes, tensors: inspected.tensors }));
}
