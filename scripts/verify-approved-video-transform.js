import { appendFile, open } from 'node:fs/promises';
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
import { createGeneratedVideoStorage } from '../src/platform/generated-video-storage.js';
import { createFfmpegMediaProcessing } from '../src/platform/ffmpeg-media-processing.js';
import { resolveMediaModelAsset } from '../src/domain/media-backend-assets.js';

// 明示許可後にのみ、合成動画1件をローカルで変換する。
const renewed = process.argv[2] === '--run-approved-video-transform-renewed';
if (process.platform !== 'win32' || process.argv.length !== 3
    || (!renewed && process.argv[2] !== '--run-approved-video-transform')) {
  throw new Error('明示実行が必要です。');
}
const ffmpeg = process.env.ATARAXIA_EVAL_FFMPEG, ffprobe = process.env.ATARAXIA_EVAL_FFPROBE;
if (![ffmpeg, ffprobe].every(file => file && path.isAbsolute(file))) throw new Error('FFmpeg の絶対パスが必要です。');
const requestedDeadline = process.env.ATARAXIA_EVAL_DEADLINE_MS === undefined ? Date.now() + 1200000
  : Number(process.env.ATARAXIA_EVAL_DEADLINE_MS);
if (!Number.isSafeInteger(requestedDeadline) || requestedDeadline <= Date.now()) throw new Error('評価期限が無効です。');
const deadline = Math.min(Date.now() + 1200000, requestedDeadline);
const signal = AbortSignal.timeout(Math.max(1, deadline - Date.now()));
const run = promisify(execFile);
const observe = createNodeMediaCapacityAdapter({ readGpuInventory: async ({ signal: querySignal }) => {
  const { stdout } = await run('nvidia-smi', [...nvidiaCapacityQueryArguments], { windowsHide: true, timeout: 5000, signal: querySignal });
  return { status: 'complete', devices: parseNvidiaCapacityQuery(stdout) };
} });
const checkCapacity = createMediaCapacityApplication({ observe });
// 容量不足時は依頼枠を消費せず、モデルの再ハッシュや入力作成も行わない。
if (renewed) {
  const guideBytes = 512 * 320 * 17 * 3 * 4 * 2;
  const modelBytes = ['ltxv-2b-098-fp8', 't5xxl-fp16'].map(resolveMediaModelAsset).reduce((sum, item) => sum + item.bytes, 0);
  const runtimeRoot = path.resolve('runtime');
  const assessment = await checkCapacity({ phase: 'generation', paths: { destination: runtimeRoot, temporary: runtimeRoot },
    requirements: { ram_bytes: 24 * 1024 ** 3 + guideBytes, vram_bytes: 8 * 1024 ** 3 + guideBytes,
      storage_bytes: modelBytes + 2 * 1024 ** 3, temporary_bytes: 0 } }, { signal });
  if (assessment.status !== 'available') {
    console.log(JSON.stringify({ phase: 'preflight', status: assessment.status, gpu_state: assessment.gpu_state,
      checks: assessment.checks.map(({ kind, status, required_bytes, free_bytes }) => ({ kind, status, required_bytes, free_bytes })) }));
    process.exitCode = 2;
  }
}
if (process.exitCode) throw new Error('Video capacity unavailable before request.');
const runId = process.env.ATARAXIA_EVAL_RUN_ID;
if (runId !== undefined && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(runId)) {
  throw new Error('評価実行 ID が無効です。');
}
const ledgerName = renewed ? 'approved-video-transform-renewed-evaluation' : 'approved-video-transform-evaluation';
const ledger = path.resolve(`runtime/${ledgerName}${runId ? '-' + runId : ''}.jsonl`);
const handle = await open(ledger, 'wx');
await handle.writeFile(JSON.stringify({ phase: 'start', deadline, maxRequests: 1 }) + '\n'); await handle.close();
const isolated = createTestUserDataEnvironment(process.cwd());
const record = async value => { await appendFile(ledger, JSON.stringify(value) + '\n'); console.log(JSON.stringify(value)); };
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
  const authorized = new Map();
  const videos = createGeneratedVideoStorage({ root: path.join(isolated.root, 'generated-videos'),
    canRead: ref => authorized.get(ref.id) === ref.sha256 });
  const file = path.join(isolated.root, 'synthetic.mp4');
  await run(ffmpeg, ['-nostdin', '-n', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i',
    'testsrc2=size=512x320:rate=25:duration=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', file], { signal, windowsHide: true });
  const source = await videos.save({ file }, { signal }); authorized.set(source.id, source.sha256);
  const runtime = createManagedVideoGeneration({ directory: isolated.root, installer, backendManager: manager,
    resourceCoordinator: resources, checkCapacity, ffmpeg, ffprobe, canReadImage: () => false,
    canReadVideo: ref => authorized.get(ref.id) === ref.sha256 });
  calls++; await record({ phase: 'request', number: calls, source_sha256: source.sha256 });
  const started = Date.now();
  const result = await runtime.generate({ prompt: 'A colorful animated geometric test pattern, vivid colors.', negative: '',
    width: 512, height: 320, frames: 17, steps: 8, seed: 123, cfg: 3,
    transform: { source, start: 0.2, strength: 0.65 } }, { signal });
  authorized.set(result.id, result.sha256);
  const output = await videos.read(result, { signal });
  const processing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: isolated.root });
  const metadata = await processing.probe(output.path, { signal });
  const hashes = [];
  for (const seconds of [0, 0.32, 0.64]) {
    hashes.push(createHash('sha256').update(await processing.readVideoFrame(output.path, seconds, { signal })).digest('hex'));
  }
  await record({ phase: 'result', elapsed_ms: Date.now() - started, sha256: result.sha256,
    streams: metadata.streams.map(s => ({ type: s.codec_type, width: s.width, height: s.height, frames: s.nb_frames })),
    distinct_frames: new Set(hashes).size });
  await record({ phase: 'complete', calls });
} catch (error) {
  const assessment = error.assessment;
  await record({ phase: 'failed', calls, code: error.code ?? error.name, message: error.message,
    ...(typeof error.reason === 'string' ? { reason: error.reason } : {}),
    ...(assessment ? { capacity: { status: assessment.status, gpu_state: assessment.gpu_state,
      checks: assessment.checks?.map(({ kind, status, required_bytes, free_bytes }) =>
        ({ kind, status, required_bytes, free_bytes })) } } : {}) });
  throw error;
} finally {
  await manager.close(); isolated.cleanup();
}
