import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createTestUserDataEnvironment } from '../tests-node/test-infrastructure/test-user-data-environment.js';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createManagedComfyService, createComfyUiRuntime } from '../src/composition/comfyui-runtime.js';
import { createManagedVideoGeneration } from '../src/composition/managed-video-generation.js';
import { createManagedVoicevoxRuntime } from '../src/composition/voicevox-runtime.js';
import { createMediaResourceCoordinator } from '../src/application/media-resource-coordinator.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { nvidiaCapacityQueryArguments, parseNvidiaCapacityQuery } from '../src/platform/electron-media-gpu-inventory.js';
import { createGeneratedImageStorage } from '../src/platform/generated-image-storage.js';
import { createGeneratedVideoStorage } from '../src/platform/generated-video-storage.js';
import { createAudioGalleryStorage } from '../src/platform/audio-gallery-storage.js';
import { createMediaCompositionRuntime } from '../src/composition/media-composition-runtime.js';
import { createFfmpegMediaProcessing } from '../src/platform/ffmpeg-media-processing.js';
import { createStoryboardPreparation } from '../src/application/storyboard-preparation.js';
import { createSpeechGeneration } from '../src/application/speech-generation.js';
import { createMusicGeneration } from '../src/application/music-generation.js';
import { createVoicevoxHttpPort, createVoicevoxSpeakerListPort } from '../src/platform/voicevox-http-port.js';

if (process.platform !== 'win32' || process.argv[2] !== '--evaluate-real-trailer') throw Error('Explicit execution required');
const signal = AbortSignal.timeout(480000), run = promisify(execFile);
const ffmpeg = process.env.ATARAXIA_EVAL_FFMPEG ?? 'C:\\app\\ffmpeg\\bin\\ffmpeg.exe';
const ffprobe = process.env.ATARAXIA_EVAL_FFPROBE ?? 'C:\\app\\ffmpeg\\bin\\ffprobe.exe';
if (![ffmpeg, ffprobe].every(file => path.isAbsolute(file))) throw Error('Absolute FFmpeg paths required');
const isolated = createTestUserDataEnvironment(process.cwd());
const observe = createNodeMediaCapacityAdapter({ readGpuInventory: async ({ signal }) => {
  const { stdout } = await run('nvidia-smi', [...nvidiaCapacityQueryArguments], { signal, windowsHide: true, timeout: 5000 });
  return { status: 'complete', devices: parseNvidiaCapacityQuery(stdout) };
} });
const checkCapacity = createMediaCapacityApplication({ observe });
const installer = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  authorize: async () => false, checkCapacity });
const resources = createMediaResourceCoordinator({ getPolicy: () => 'automatic', getIntent: () => 'evaluation', confirm: async () => false });
const manager = createManagedComfyService({ selectGpu: async () => { throw Error('GPU required'); },
  createRuntime: gpuId => createComfyUiRuntime({ installer, workspace: path.join(isolated.root, 'comfyui-image-workspace'),
    authorize: async () => true, processPorts: { gpuId, memoryMode: 'low_memory' } }) });
const voice = createManagedVoicevoxRuntime({ installer });
const approved = new Set(), canRead = ref => approved.has(ref.id + ':' + ref.sha256);
const remember = (kind, record) => { const ref = { kind, id: record.id, sha256: record.sha256 }; approved.add(ref.id + ':' + ref.sha256); return ref; };
try {
  for (const id of ['comfyui-nvidia', 'ltxv-2b-098-fp8', 't5xxl-fp16', 'voicevox-cpu']) {
    if (!await installer.inspect(id, { signal })) throw Error('Missing ' + id);
  }
  const images = createGeneratedImageStorage({ root: path.join(isolated.root, 'generated-images') });
  const audio = createAudioGalleryStorage({ root: path.join(isolated.root, 'audio-gallery'), canRead });
  const videos = createGeneratedVideoStorage({ root: path.join(isolated.root, 'generated-videos'), canRead });
  const videoRuntime = createManagedVideoGeneration({ directory: isolated.root, installer, backendManager: manager,
    resourceCoordinator: resources, checkCapacity, ffmpeg, ffprobe, canReadImage: canRead });
  console.log('Generating one local video');
  const generated = await videoRuntime.generate({ prompt: 'A small paper boat floating slowly on a calm blue lake, fixed camera, daylight.',
    negative: '', width: 512, height: 320, frames: 17, steps: 8, seed: 123, cfg: 3 }, { signal });
  const video = remember('video', generated);
  await manager.close();
  const sourceFile = path.join(isolated.root, 'scene.png');
  await run(ffmpeg, ['-nostdin', '-n', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=640x360',
    '-frames:v', '1', '-threads', '1', sourceFile], { signal, windowsHide: true });
  const image = remember('image', await images.importReference(await readFile(sourceFile)));
  const origin = await voice.origin({ signal });
  const speakers = await createVoicevoxSpeakerListPort({ origin })({ signal });
  if (!speakers.length) throw Error('No voice');
  const composition = createMediaCompositionRuntime({ directory: isolated.root, canRead, ffmpeg, ffprobe });
  const saveAudio = async (...args) => { const record = await audio.save(...args); remember('audio', record); return record; };
  const prepare = createStoryboardPreparation({ verifySource: composition.verifySource,
    speech: createSpeechGeneration({ synthesize: createVoicevoxHttpPort({ origin }), save: async value => value }),
    music: createMusicGeneration({ sing: async () => { throw Error('Unexpected singing'); }, save: async value => value }),
    saveAudio, readAudio: audio.read });
  console.log('Preparing local narration and music');
  const plan = await prepare({ width: 640, height: 360, scenes: [
    { source: video, duration: 0.6 }, { source: image, duration: 29.4,
      narration: { text: 'これは合成試験のナレーションです。', speaker: speakers[0].id } }
  ], music: { prompt: 'Synthetic trailer', duration: 30, bpm: 100, key: 60, mode: 'major',
    style: 'ambient', seed: 1, volume: 0.4, loop: false } }, { signal });
  await voice.close();
  console.log('Rendering 30 second trailer');
  const result = await composition.render(plan, { signal });
  remember('video', result);
  const output = await videos.read(result, { signal });
  const info = await createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: isolated.root }).probe(output.path, { signal });
  if (Math.abs(Number(info.format.duration) - 30) > 0.15 || !info.streams.some(s => s.codec_type === 'audio')
      || !info.streams.some(s => s.codec_type === 'subtitle')) throw Error('Invalid trailer streams');
  console.log(JSON.stringify({ result: 'pass', seconds: Number(info.format.duration), streams: info.streams.map(s => s.codec_type),
    realVideo: true, realSpeech: true, sha256: result.sha256 }));
} finally { try { await manager.close(); } finally { try { await voice.close(); } finally { isolated.cleanup(); } } }
