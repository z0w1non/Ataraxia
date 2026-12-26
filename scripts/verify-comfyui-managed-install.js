import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { createTestUserDataEnvironment } from '../tests-node/test-infrastructure/test-user-data-environment.js';
import path from 'node:path';

// 明示実行時だけ公式配布物を取得する。展開した実行物は起動しない。
if (process.platform !== 'win32' || process.arch !== 'x64'
    || process.argv.slice(2).join(' ') !== '--download-comfyui') throw new Error('Windows x64 で明示実行してください。');
const isolated = createTestUserDataEnvironment(process.cwd());
try {
  const checkCapacity = createMediaCapacityApplication({ observe: createNodeMediaCapacityAdapter({
    readGpuInventory: async () => ({ status: 'unknown', devices: [] })
  }) });
  const install = createManagedAssetRuntime({ root: path.join(isolated.root, 'assets'),
    authorize: async asset => asset.id === 'comfyui-nvidia' && asset.version === '0.50.0', checkCapacity });
  const installed = await install('comfyui-nvidia');
  const reused = await install('comfyui-nvidia');
  if (installed.directory !== reused.directory) throw new Error('検証済み資産が再利用されませんでした。');
  console.log(JSON.stringify({ id: installed.id, version: installed.version, verified: true, reused: true }));
} finally {
  try { isolated.cleanup(); }
  catch (error) { throw new Error('所有一時領域を清掃できませんでした。残存先 ' + isolated.root, { cause: error }); }
}
