import path from 'node:path';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { inspectSafetensors } from '../src/platform/safetensors-inspection.js';
import { resolveMediaModelAsset } from '../src/domain/media-backend-assets.js';
import { createBoundedRangeFetch } from '../src/platform/bounded-range-fetch.js';

if (process.platform !== 'win32' || process.arch !== 'x64' || process.argv[2] !== '--install-approved-lip-sync') {
  throw new Error('明示実行が必要です。');
}
const ids = ['ltx-23-distilled-fp8', 'gemma-3-12b-fp4'];
const parallel = process.argv[3] === '--parallel-ranges';
// 追加の240分枠は明示指定した絶対期限を共有し、再実行で延長しない。
const extended = process.argv[3] === '--approved-240-minute-window';
const limitMinutes = extended ? 240 : 150;
const deadline = parallel || extended ? Number(process.argv[4]) : Date.now() + limitMinutes * 60 * 1000;
if (!Number.isSafeInteger(deadline) || deadline <= Date.now() || deadline - Date.now() > limitMinutes * 60 * 1000
    || process.argv.length !== (parallel || extended ? 5 : 3)) throw new Error('取得期限が不正です。');
const signal = AbortSignal.timeout(deadline - Date.now());
const checkCapacity = createMediaCapacityApplication({ observe: createNodeMediaCapacityAdapter({
  readGpuInventory: async () => ({ status: 'unknown', devices: [] })
}) });
const makeInstaller = fetchImpl => createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  authorize: async asset => ids.includes(asset.id), checkCapacity, ...(fetchImpl ? { fetchImpl } : {}) });
const install = makeInstaller(parallel ? createBoundedRangeFetch() : undefined);
for (const id of ids) {
  let last = -1;
  let resumeId = await install.partial(id, { signal }) ?? undefined, installed;
  const onProgress = progress => {
      if (progress.phase !== 'acquisition') { console.log(JSON.stringify({ id, phase: progress.phase })); return; }
      const step = Math.floor(progress.bytes * 10 / progress.total);
      if (step > last) { last = step; console.log(JSON.stringify({ id, percent: step * 10 })); }
  };
  try {
    installed = await install(id, { signal, resumeId, keepPartial: true, onProgress });
  } catch (error) {
    if (!parallel || !error.resumeId || signal.aborted || error.code === 'ASSET_INTEGRITY_FAILED') throw error;
    resumeId = error.resumeId;
    console.log(JSON.stringify({ id, phase: 'resume_sequential' }));
    installed = await makeInstaller()(id, { signal, resumeId, keepPartial: true, onProgress });
  }
  const result = await inspectSafetensors(path.join(installed.directory, resolveMediaModelAsset(id).entry), { signal });
  console.log(JSON.stringify({ id, verified: true, bytes: result.bytes, tensors: result.tensors }));
}
