import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash, randomUUID } from 'node:crypto';
import { syntheticFace } from './synthetic-lip-sync-face.js';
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
import { createWindowsSpeechPort } from '../src/platform/windows-speech-port.js';
import { buildWindowsSpeechHelper } from '../src/platform/windows-speech-build.js';

if (process.platform !== 'win32' || process.arch !== 'x64' || process.argv[2] !== '--evaluate-lip-sync'
    || process.argv.length !== 3) throw new Error('明示実行が必要です。');
const signal = AbortSignal.timeout(570000), run = promisify(execFile);
const ffmpeg = 'C:\\app\\ffmpeg\\bin\\ffmpeg.exe', ffprobe = 'C:\\app\\ffmpeg\\bin\\ffprobe.exe';
const isolated = createTestUserDataEnvironment(process.cwd());
const checkCapacity = createMediaCapacityApplication({ observe: createNodeMediaCapacityAdapter({
  readGpuInventory: async ({ signal }) => {
    const { stdout } = await run('nvidia-smi', [...nvidiaCapacityQueryArguments], { signal, windowsHide: true, timeout: 5000 });
    return { status: 'complete', devices: parseNvidiaCapacityQuery(stdout) };
  }
}) });
const installer = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  authorize: async () => false, checkCapacity });
const resources = createMediaResourceCoordinator({ getPolicy: () => 'automatic', getIntent: () => 'evaluation', confirm: async () => false });
const manager = createManagedComfyService({ selectGpu: async () => { throw Error('GPU selection required.'); },
  createRuntime: gpuId => createComfyUiRuntime({ installer, workspace: path.join(isolated.root, 'comfyui-image-workspace'),
    authorize: async () => true, processPorts: { gpuId, memoryMode: 'low_memory' } }) });

try {
  for (const id of ['comfyui-nvidia', 'ltx-23-distilled-fp8', 'gemma-3-12b-fp4']) {
    if (!await installer.inspect(id, { signal })) throw Error('Missing verified asset: ' + id);
  }
  const speech = createWindowsSpeechPort({ spawn, resolveExecutable: () => buildWindowsSpeechHelper({
    outputPath: path.resolve('runtime/windows/windows-speech.exe') }) });
  const voices = await speech.list({ signal });
  if (!voices.length) throw Error('No installed speech voice.');
  const voice = voices.find(item => item.name.includes('en-US')) ?? voices[0];
  const bytes = await speech.synthesize({ backend: 'windows', speaker: voice.id, text: 'Hello. This is a synthetic speech test.' }, { signal });
  const audio = { kind: 'audio', id: randomUUID(), sha256: createHash('sha256').update(bytes).digest('hex') };
  const images = createGeneratedImageStorage({ root: path.join(isolated.root, 'generated-images') });
  const image = await images.importReference(syntheticFace(384));
  const imageRef = { kind: 'image', id: image.id, sha256: image.sha256 };
  const runtime = createManagedVideoGeneration({ directory: isolated.root, installer, backendManager: manager,
    resourceCoordinator: resources, checkCapacity, ffmpeg, ffprobe,
    canReadImage: ref => ref.id === image.id && ref.sha256 === image.sha256,
    canReadAudio: ref => ref.id === audio.id && ref.sha256 === audio.sha256,
    readAudio: async () => ({ bytes, sha256: audio.sha256 }) });
  const started = Date.now();
  const result = await runtime.generate({ prompt: 'Front-facing portrait of a person speaking naturally, fixed camera.',
    negative: '', width: 384, height: 384, frames: 17, steps: 8, cfg: 1, seed: 401,
    image: imageRef, lipSync: { audio } }, { signal });
  const videos = createGeneratedVideoStorage({ root: path.join(isolated.root, 'generated-videos'), canRead: () => true });
  const saved = await videos.read(result, { signal });
  const processing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: isolated.root });
  const metadata = await processing.probe(saved.path, { signal });
  const video = metadata.streams.find(s => s.codec_type === 'video'), audioStream = metadata.streams.find(s => s.codec_type === 'audio');
  const record = (await videos.list({ signal, includeRecipeSources: true })).find(item => item.id === result.id);
  if (video?.width !== 384 || video.height !== 384 || Number(video.nb_frames) !== 17 || !audioStream
      || record?.generation?.lipSync !== true || record.recipeSources?.audio?.sha256 !== audio.sha256) throw Error('Invalid lip sync output.');
  const samples = [];
  for (const seconds of [0, .24, .48]) samples.push(await processing.readMotionSample(saved.path, seconds, { signal }));
  console.log(JSON.stringify({ result: 'pass', videos: 1, elapsedMs: Date.now() - started, sha256: result.sha256,
    frames: Number(video.nb_frames), audio: true, distinctSamples: new Set(samples.map(sample => sample.toString('hex'))).size,
    semanticLipSync: 'indeterminate' }));
} finally { try { await manager.close(); } finally { isolated.cleanup(); } }
