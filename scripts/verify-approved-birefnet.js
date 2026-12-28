import path from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createTestUserDataEnvironment } from '../tests-node/test-infrastructure/test-user-data-environment.js';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createManagedComfyService, createComfyUiRuntime } from '../src/composition/comfyui-runtime.js';
import { createManagedImageGeneration } from '../src/composition/managed-image-generation-runtime.js';
import { createGeneratedImageStorage } from '../src/platform/generated-image-storage.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { nvidiaCapacityQueryArguments, parseNvidiaCapacityQuery } from '../src/platform/electron-media-gpu-inventory.js';
import { validateGeneratedPng } from '../src/platform/validate-generated-png.js';

if (process.platform !== 'win32' || process.argv[2] !== '--evaluate-birefnet') throw Error('Explicit execution required');
const signal = AbortSignal.timeout(600000), run = promisify(execFile);
const ffmpeg = process.env.ATARAXIA_EVAL_FFMPEG ?? 'C:\\app\\ffmpeg\\bin\\ffmpeg.exe';
if (!path.isAbsolute(ffmpeg)) throw Error('An absolute FFmpeg path is required');
const isolated = createTestUserDataEnvironment(process.cwd());
const checkCapacity = createMediaCapacityApplication({ observe: createNodeMediaCapacityAdapter({
  readGpuInventory: async ({ signal }) => {
    const { stdout } = await run('nvidia-smi', [...nvidiaCapacityQueryArguments], { signal, windowsHide: true, timeout: 5000 });
    return { status: 'complete', devices: parseNvidiaCapacityQuery(stdout) };
  }
}) });
const installer = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  authorize: async () => false, checkCapacity });
const manager = createManagedComfyService({ selectGpu: async () => { throw Error('GPU required'); },
  createRuntime: gpuId => createComfyUiRuntime({ installer, workspace: path.join(isolated.root, 'comfyui-image-workspace'),
    authorize: async () => true, processPorts: { gpuId, memoryMode: 'low_memory' } }) });
const file = name => path.join(isolated.root, name);
const ff = args => run(ffmpeg, ['-nostdin', '-n', '-hide_banner', '-loglevel', 'error', ...args],
  { signal, windowsHide: true, timeout: 60000, maxBuffer: 16 * 1024 * 1024 });
try {
  for (const id of ['birefnet', 'comfyui-nvidia']) if (!await installer.inspect(id, { signal })) throw Error('Missing ' + id);
  await ff(['-f', 'lavfi', '-i', 'color=c=blue:s=512x512', '-vf',
    'drawbox=x=205:y=80:w=102:h=110:color=white:t=fill,drawbox=x=155:y=185:w=202:h=250:color=white:t=fill',
    '-frames:v', '1', '-threads', '1', file('source.png')]);
  const storage = createGeneratedImageStorage({ root: file('generated-images') });
  const source = await storage.importReference(await readFile(file('source.png')));
  let maskStats;
  const applyForegroundMask = async (source, mask) => {
    const dimensions = validateGeneratedPng(mask);
    if (dimensions.width !== 512 || dimensions.height !== 512) throw Error('Invalid mask size');
    await writeFile(file('mask.png'), mask, { flag: 'wx' });
    await writeFile(file('original.png'), source, { flag: 'wx' });
    await ff(['-i', file('mask.png'), '-f', 'rawvideo', '-pix_fmt', 'gray', '-threads', '1', file('mask.raw')]);
    await ff(['-i', file('original.png'), '-f', 'rawvideo', '-pix_fmt', 'rgba', '-threads', '1', file('source.raw')]);
    const coverage = await readFile(file('mask.raw')), rgba = await readFile(file('source.raw'));
    if (coverage.length !== 512 * 512 || rgba.length !== coverage.length * 4) throw Error('Invalid pixels');
    let min = 255, max = 0, sum = 0;
    for (let i = 0; i < coverage.length; i++) {
      const value = coverage[i]; min = Math.min(min, value); max = Math.max(max, value); sum += value;
      rgba[i * 4 + 3] = Math.round(rgba[i * 4 + 3] * value / 255);
    }
    maskStats = { min, max, mean: sum / coverage.length };
    await writeFile(file('output.raw'), rgba, { flag: 'wx' });
    await ff(['-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', '512x512', '-i', file('output.raw'),
      '-frames:v', '1', '-threads', '1', file('output.png')]);
    return readFile(file('output.png'));
  };
  const runtime = createManagedImageGeneration({ directory: isolated.root, catalog: { select: async () => {}, markUsed: async () => {} },
    installer, backendManager: manager, checkCapacity, authorizeBackend: async () => true, storage, applyForegroundMask });
  const started = Date.now();
  const result = await runtime.removeBackground({ imageId: source.id, method: 'birefnet' }, { signal });
  const saved = await storage.read(result.id);
  if (saved.metadata.parentId !== source.id || saved.metadata.backgroundRemoval?.method !== 'birefnet'
      || maskStats?.min === maskStats?.max) throw Error('Invalid result');
  console.log(JSON.stringify({ result: 'pass', images: 1, elapsedMs: Date.now() - started,
    width: saved.metadata.width, height: saved.metadata.height, sha256: saved.metadata.sha256, maskStats }));
} finally { try { await manager.close(); } finally { isolated.cleanup(); } }
