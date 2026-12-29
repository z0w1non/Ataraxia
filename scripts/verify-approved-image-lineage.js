import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createInterface } from 'node:readline/promises';
import { createTestUserDataEnvironment } from '../tests-node/test-infrastructure/test-user-data-environment.js';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createComfyUiRuntime, createManagedComfyService } from '../src/composition/comfyui-runtime.js';
import { createManagedImageGeneration } from '../src/composition/managed-image-generation-runtime.js';
import { createQueuedImageGeneration } from '../src/composition/queued-image-generation.js';
import { resolveMediaModelAsset } from '../src/domain/media-backend-assets.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { nvidiaCapacityQueryArguments, parseNvidiaCapacityQuery } from '../src/platform/electron-media-gpu-inventory.js';
import { compareImageLineage } from '../src/application/image-lineage-comparison.js';

if (process.platform !== 'win32' || process.argv[2] !== '--approved-15-minutes') throw new Error('明示実行が必要です。');
const signal = AbortSignal.timeout(840000), run = promisify(execFile);
const isolated = createTestUserDataEnvironment(process.cwd());
const checkCapacity = createMediaCapacityApplication({ observe: createNodeMediaCapacityAdapter({
  readGpuInventory: async ({ signal }) => {
    const { stdout } = await run('nvidia-smi', [...nvidiaCapacityQueryArguments], { signal, windowsHide: true, timeout: 5000 });
    return { status: 'complete', devices: parseNvidiaCapacityQuery(stdout) };
  }
}) });
const installer = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  authorize: async () => false, checkCapacity });
let manager, queue, input;
try {
  const backend = await installer.inspect('comfyui-nvidia', { signal });
  const base = await installer.inspect('sdxl-base-1', { signal });
  if (!backend || !base) throw new Error('管理下の固定資産がありません。');
  const asset = resolveMediaModelAsset('sdxl-base-1');
  manager = createManagedComfyService({ selectGpu: async () => { throw new Error('GPU selection required.'); },
    getMemoryMode: () => 'automatic', createRuntime: (gpuId, memoryMode) => createComfyUiRuntime({
      installer: { inspect: async id => id === 'comfyui-nvidia' ? backend : null },
      workspace: path.join(isolated.root, 'comfyui-image-workspace'), authorize: async () => true,
      processPorts: { gpuId, memoryMode, spawnImpl: (file, args, options) => {
        const child = spawn(file, args, { ...options, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
        child.stdout?.resume(); child.stderr?.resume(); return child;
      } }
    }) });
  const images = createManagedImageGeneration({ directory: isolated.root, backendManager: manager, checkCapacity,
    installer: { inspect: async id => id === 'comfyui-nvidia' ? backend : null }, authorizeBackend: async () => true,
    catalog: { select: async () => ({ model: { id: asset.id, bytes: asset.bytes, sha256: asset.sha256,
      ram_bytes: 4 * 1024 ** 3, vram_bytes: 4 * 1024 ** 3,
      locations: [{ ref: path.join(base.directory, 'sd_xl_base_1.0.safetensors') }] }, requiresAcquisition: false }),
    markUsed: async () => {} } });
  queue = createQueuedImageGeneration({ directory: isolated.root, images });
  const result = await queue.generate({ modelId: 'sdxl-base-1',
    prompt: 'A friendly red fox explorer wearing a teal coat and a brass compass, watercolor storybook illustration, forest clearing, full body',
    negative: '', width: 512, height: 512, steps: 14, cfg: 6, seed: 401, count: 3, seriesDenoise: 0.35 }, { signal });
  if (!Array.isArray(result.candidates) || result.candidates.length !== 3) throw new Error('連続生成結果が不足しています。');
  const records = await Promise.all(result.candidates.map(id => queue.read(id)));
  if (records.some((item, index) => item.metadata.width !== 512 || item.metadata.height !== 512
      || (index > 0 && (item.metadata.parentId !== records[index - 1].metadata.id || item.metadata.edit?.mode !== 'reference')))) {
    throw new Error('派生元または寸法が一致しません。');
  }
  // 意味評価用の別モデルは起動せず、生成結果を目視確認できる間だけ保持する。
  await compareImageLineage(records[2].metadata.id, {
    readImage: id => queue.read(id), validateId: id => id,
    compareImages: async (a, b) => ({ outcome: 'indeterminate', evidence: a + ' / ' + b })
  }, { signal });
  console.log(JSON.stringify({ result: 'generated', images: records.map(item => ({
    id: item.metadata.id, sha256: item.metadata.sha256,
    file: path.join(isolated.root, 'generated-images', item.metadata.id + '.png')
  })) }));
  // 目視確認の待機中は GPU と所有バックエンドを解放する。
  await queue.close(); queue = null;
  await manager.close(); manager = null;
  if (process.stdin.isTTY) {
    input = createInterface({ input: process.stdin, output: process.stdout });
    await input.question('目視確認後に Enter を押すと所有領域を清掃します。', { signal });
  }
} finally {
  input?.close();
  try { try { await queue?.close(); } finally { await manager?.close(); } }
  finally { isolated.cleanup(); }
}
