import { appendFile, open, readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { createTestUserDataEnvironment } from '../tests-node/test-infrastructure/test-user-data-environment.js';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createManagedComfyService, createComfyUiRuntime } from '../src/composition/comfyui-runtime.js';
import { createManagedVideoGeneration } from '../src/composition/managed-video-generation.js';
import { createMediaResourceCoordinator } from '../src/application/media-resource-coordinator.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { nvidiaCapacityQueryArguments, parseNvidiaCapacityQuery } from '../src/platform/electron-media-gpu-inventory.js';
import { createGeneratedImageStorage } from '../src/platform/generated-image-storage.js';
import { createGeneratedVideoStorage } from '../src/platform/generated-video-storage.js';
import { createFfmpegMediaProcessing } from '../src/platform/ffmpeg-media-processing.js';

const resumeCapacity = process.argv[2] === '--resume-approved-ltx-capacity';
if (process.platform !== 'win32' || !['--run-approved-ltx', '--resume-approved-ltx-capacity'].includes(process.argv[2])) throw new Error('明示実行が必要です。');
const initial = JSON.parse((await readFile('runtime/approved-candidate-role-evaluation.jsonl', 'utf8')).split('\n')[0]);
const deadline = initial.started + 10800000;
if (!Number.isSafeInteger(deadline) || deadline <= Date.now()) throw new Error('評価時間を超過しました。');
const ledger = path.resolve('runtime/approved-ltx-evaluation.jsonl');
if (resumeCapacity) {
  const prior = (await readFile(ledger, 'utf8')).trim().split(/\r?\n/u).map(JSON.parse);
  if (prior.length !== 3 || prior[0].phase !== 'start' || prior[0].deadline !== deadline
      || prior[1].phase !== 'request' || prior[1].number !== 1 || prior[1].image !== false
      || prior[2].phase !== 'failed' || prior[2].message !== 'Video capacity unavailable.' || prior[2].calls !== 1) {
    throw new Error('容量不足で推論前に停止した評価だけ再開できます。');
  }
  await appendFile(ledger, JSON.stringify({ phase: 'resume_capacity' }) + '\n');
} else {
  const handle = await open(ledger, 'wx');
  await handle.writeFile(JSON.stringify({ phase: 'start', deadline }) + '\n'); await handle.close();
}
const signal = AbortSignal.timeout(deadline - Date.now());
const record = async value => { await appendFile(ledger, JSON.stringify(value) + '\n'); console.log(JSON.stringify(value)); };
const run = promisify(execFile);
const ffmpeg = process.env.ATARAXIA_EVAL_FFMPEG, ffprobe = process.env.ATARAXIA_EVAL_FFPROBE;
if (![ffmpeg, ffprobe].every(file => file && path.isAbsolute(file))) throw new Error('FFmpeg の絶対パスが必要です。');
const isolated = createTestUserDataEnvironment(process.cwd());
const observe = createNodeMediaCapacityAdapter({ readGpuInventory: async ({ signal: querySignal }) => {
  const { stdout } = await run('nvidia-smi', [...nvidiaCapacityQueryArguments], { windowsHide: true, timeout: 5000, signal: querySignal });
  return { status: 'complete', devices: parseNvidiaCapacityQuery(stdout) };
} });
const checkCapacity = createMediaCapacityApplication({ observe });
const installer = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  authorize: async () => false, checkCapacity });
const resources = createMediaResourceCoordinator({ getPolicy: () => 'automatic', getIntent: () => 'evaluation', confirm: async () => false });
const manager = createManagedComfyService({ selectGpu: async () => { throw new Error('GPU selection required.'); },
  createRuntime: gpuId => createComfyUiRuntime({ installer, workspace: path.join(isolated.root, 'comfyui-image-workspace'),
    authorize: async () => true, processPorts: { gpuId, memoryMode: 'low_memory' } }) });
let calls = 0;
try {
  for (const id of ['comfyui-nvidia', 'ltxv-2b-098-fp8', 't5xxl-fp16']) {
    if (!await installer.inspect(id, { signal })) throw new Error('検証済み資産がありません。' + id);
  }
  const images = createGeneratedImageStorage({ root: path.join(isolated.root, 'generated-images') });
  const videos = createGeneratedVideoStorage({ root: path.join(isolated.root, 'generated-videos'), canRead: () => true });
  const imageFile = path.join(isolated.root, 'synthetic-reference.png');
  await run(ffmpeg, ['-nostdin', '-n', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i',
    'testsrc2=size=512x320:rate=25', '-frames:v', '1', '-threads', '1', imageFile], { signal, windowsHide: true });
  const image = await images.importReference(await readFile(imageFile));
  const runtime = createManagedVideoGeneration({ directory: isolated.root, installer, backendManager: manager,
    resourceCoordinator: resources, checkCapacity, ffmpeg, ffprobe, canReadImage: ref => ref.id === image.id && ref.sha256 === image.sha256 });
  const processing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: isolated.root });
  for (const useImage of [false, true]) {
    signal.throwIfAborted(); calls++;
    await record({ phase: 'request', number: calls, image: useImage });
    const started = Date.now();
    const result = await runtime.generate({ prompt: 'A small paper boat floating slowly on a calm blue lake, fixed camera, daylight.',
      negative: '', width: 512, height: 320, frames: 17, steps: 8, seed: 123, cfg: 3,
      ...(useImage ? { image: { kind: 'image', id: image.id, sha256: image.sha256 } } : {}) }, { signal });
    const source = await videos.read(result, { signal });
    const metadata = await processing.probe(source.path, { signal });
    const hashes = [];
    for (const seconds of [0, 0.32, 0.64]) {
      const bytes = await processing.readVideoFrame(source.path, seconds, { signal });
      hashes.push(createHash('sha256').update(bytes).digest('hex'));
    }
    await record({ phase: 'result', number: calls, elapsed_ms: Date.now() - started, streams: metadata.streams.map(s =>
      ({ type: s.codec_type, width: s.width, height: s.height, frames: s.nb_frames })), distinct_frames: new Set(hashes).size,
      sha256: result.sha256 });
  }
  await record({ phase: 'complete', calls });
} catch (error) {
  await record({ phase: 'failed', code: error.code ?? error.name, message: error.message, calls,
    ...(error.code === 'MEDIA_CAPACITY_UNAVAILABLE' ? { assessment: error.assessment } : {}) }); throw error;
} finally {
  await manager.close();
  isolated.cleanup();
}
