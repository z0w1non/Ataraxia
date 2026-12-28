import path from 'node:path';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';

if (process.platform !== 'win32' || process.arch !== 'x64' || process.argv[2] !== '--install-approved-voicevox') {
  throw new Error('明示実行が必要です。');
}
const checkCapacity = createMediaCapacityApplication({ observe: createNodeMediaCapacityAdapter({
  readGpuInventory: async () => ({ status: 'unknown', devices: [] })
}) });
const install = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  authorize: async asset => asset.id === 'voicevox-cpu', checkCapacity });
let last = -1;
const installed = await install('voicevox-cpu', { resumeId: await install.partial('voicevox-cpu') ?? undefined, keepPartial: true,
  onProgress: progress => {
    if (progress.phase !== 'acquisition') { console.log(JSON.stringify({ phase: progress.phase })); return; }
    const step = Math.floor(progress.bytes * 10 / progress.total);
    if (step > last) { last = step; console.log(JSON.stringify({ percent: step * 10 })); }
  } });
console.log(JSON.stringify({ phase: 'complete', directory: installed.directory }));
