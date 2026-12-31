import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createTestUserDataEnvironment } from '../tests-node/test-infrastructure/test-user-data-environment.js';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createManagedComfyService, createComfyUiRuntime } from '../src/composition/comfyui-runtime.js';
import { createManagedImageGeneration } from '../src/composition/managed-image-generation-runtime.js';
import { createManagedVideoGeneration } from '../src/composition/managed-video-generation.js';
import { createMediaResourceCoordinator } from '../src/application/media-resource-coordinator.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createMediaModelCatalogApplication } from '../src/application/media-model-catalog-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { nvidiaCapacityQueryArguments, parseNvidiaCapacityQuery } from '../src/platform/electron-media-gpu-inventory.js';
import { createPublicModelInspector } from '../src/platform/public-model-inspector.js';
import { createGeneratedImageStorage } from '../src/platform/generated-image-storage.js';
import { createGeneratedVideoStorage } from '../src/platform/generated-video-storage.js';
import { createFfmpegMediaProcessing } from '../src/platform/ffmpeg-media-processing.js';
import { curatedMediaModels } from '../src/domain/curated-media-models.js';
import { resolveMediaModelAsset, resolveManagedMediaAsset, resolveMediaBackendAsset } from '../src/domain/media-backend-assets.js';
import { resolveModelStoragePath, mediaAssetStorageKinds } from '../src/domain/model-storage-layout.js';
import { createPoseControlPng, createPoseComparisonRequests } from './pose-control-fixture.js';
import { videoGenerationPreset, videoGenerationNegative } from '../src/domain/comfy-video-workflow.js';

// 既存資産だけを使用する明示実行。取得と既存ユーザーデータへの書込みは行わない。
const kind = process.argv[2];
if (process.platform !== 'win32' || process.argv.length !== 4 || process.argv[3] !== '--run'
    || !['image', 'video', 'upscale', 'background', 'anime-face', 'yolo-face'].includes(kind) || !process.env.APPDATA) {
  throw new Error('Windows で検証種別と --run を指定してください。');
}
const root = path.join(process.env.APPDATA, 'Ataraxia');
const run = promisify(execFile), signal = AbortSignal.timeout(900000);
const observe = createNodeMediaCapacityAdapter({ readGpuInventory: async ({ signal }) => {
  const { stdout } = await run('nvidia-smi', [...nvidiaCapacityQueryArguments], { signal, windowsHide: true, timeout: 5000 });
  return { status: 'complete', devices: parseNvidiaCapacityQuery(stdout) };
} });
const checkCapacity = createMediaCapacityApplication({ observe });
const ids = {
  image: ['sdxl-base-1', 'controlnet-openpose-sdxl'],
  video: ['wan22-ti2v-5b', 'wan22-umt5-fp8', 'wan22-vae'],
  upscale: ['realesrgan-x4plus'], background: ['birefnet'],
  'anime-face': ['sdxl-base-1', 'anime-face-detector'], 'yolo-face': ['sdxl-base-1', 'face-yolov8m']
}[kind];
const modelBytes = ids.reduce((sum, id) => sum + resolveMediaModelAsset(id).bytes, 0);
const imageModels = curatedMediaModels().filter(model => ids.includes(model.id));
const requirements = {
  ram_bytes: kind === 'video' ? 24 * 1024 ** 3 : kind === 'background' ? 8 * 1024 ** 3
    : imageModels.reduce((sum, model) => sum + model.ram_bytes, 0),
  vram_bytes: kind === 'video' ? 8 * 1024 ** 3 : kind === 'background' ? 4 * 1024 ** 3
    : imageModels.reduce((sum, model) => sum + model.vram_bytes, 0),
  storage_bytes: modelBytes + 2 * 1024 ** 3, temporary_bytes: 0
};
// 容量不足なら大きなファイルの照合やバックエンド起動も行わない。
const capacity = await checkCapacity({ phase: 'generation', paths: { destination: process.cwd(), temporary: process.cwd() }, requirements }, { signal });
if (capacity.status !== 'available') {
  console.log(JSON.stringify({ result: 'capacity_unavailable', kind, checks: capacity.checks }));
  process.exitCode = 2;
} else {
  const isolated = createTestUserDataEnvironment(process.cwd());
  const backend = createManagedAssetRuntime({ root: path.join(root, 'media-backend-assets'),
    authorize: async () => false, checkCapacity });
  const inspectPublic = createPublicModelInspector({ resolveAsset: resolveManagedMediaAsset });
  const installer = { inspect: async (id, options) => Object.hasOwn(mediaAssetStorageKinds, id)
    ? inspectPublic(id, resolveModelStoragePath(path.join(root, 'models'), mediaAssetStorageKinds[id], path), options)
    : backend.inspect(id, options) };
  const manager = createManagedComfyService({ selectGpu: async () => { throw new Error('GPU required.'); },
    createRuntime: gpuId => createComfyUiRuntime({ installer, workspace: path.join(isolated.root, 'comfyui-image-workspace'),
      authorize: async () => true, processPorts: { gpuId, memoryMode: 'low_memory' } }) });
  try {
    for (const id of ['comfyui-nvidia', ...ids]) {
      if (!await installer.inspect(id, { signal })) throw new Error('検証済み資産がありません。' + id);
    }
    let result;
    if (kind !== 'video') {
      const catalog = createMediaModelCatalogApplication({ curatedModels: curatedMediaModels(),
        authorize: async action => action === 'use', now: () => new Date().toISOString(),
        store: { read: async () => ({ revision: 0, models: [] }), save: async () => {} },
        files: { inspect: async () => null, copyVerified: async () => {}, removeOwned: async () => {} },
        resolveCuratedLocation: async id => {
          const installed = await installer.inspect(id, { signal });
          return installed ? path.join(installed.directory, resolveMediaModelAsset(id).entry) : null;
        } });
      const storage = createGeneratedImageStorage({ root: path.join(isolated.root, 'generated-images') });
      const source = await storage.importReference(createPoseControlPng(768));
      let applyForegroundMask;
      if (kind === 'background') {
        // 製品と同じ Electron の画像コーデックを使用する。
        if (!process.versions.electron) throw new Error('背景検証は Electron 入口を使用してください。');
        const { nativeImage } = await import('electron');
        const { createElectronForegroundMaskApplication } = await import('../src/platform/electron-background-removal.js');
        applyForegroundMask = createElectronForegroundMaskApplication(nativeImage);
      }
      const runtime = createManagedImageGeneration({ directory: isolated.root, catalog, installer,
        backendManager: manager, checkCapacity, authorizeBackend: async () => true, storage, applyForegroundMask });
      let output;
      if (kind === 'image') output = await runtime.generate(createPoseComparisonRequests(source.id)[0], { signal });
      else if (kind === 'upscale') output = await runtime.upscale({ imageId: source.id, modelId: ids[0], scale: 2 }, { signal });
      else if (kind === 'background') output = await runtime.removeBackground({ imageId: source.id, method: 'birefnet' }, { signal });
      else {
        const { control, ...request } = createPoseComparisonRequests(source.id)[1];
        output = await runtime.generate({ ...request, detailer: { id: ids[1], confidence: 0.35, denoise: 0.3 } }, { signal });
      }
      const saved = await storage.read(output.id);
      if ((kind === 'image' && (saved.metadata.width !== 768 || saved.metadata.height !== 768
          || saved.metadata.control?.sha256 !== resolveMediaModelAsset('controlnet-openpose-sdxl').sha256))
          || (kind === 'upscale' && (saved.metadata.width !== 1536 || saved.metadata.height !== 1536 || saved.metadata.parentId !== source.id))
          || (kind === 'background' && (saved.metadata.width !== 768 || saved.metadata.backgroundRemoval?.method !== 'birefnet'))
          || (kind.endsWith('-face') && saved.metadata.detailer?.sha256 !== resolveMediaModelAsset(ids[1]).sha256)) {
        throw new Error('画像の検証に失敗しました。');
      }
      result = { sha256: saved.metadata.sha256 };
    } else {
      const tools = await backend.inspect('ffmpeg-windows', { signal });
      if (!tools) throw new Error('検証済み FFmpeg がありません。');
      const [ffmpeg, ffprobe] = resolveMediaBackendAsset('ffmpeg-windows').requiredFiles.map(file => path.join(tools.directory, ...file.split('/')));
      const resourceCoordinator = createMediaResourceCoordinator({ getPolicy: () => 'automatic',
        getIntent: () => 'validation', confirm: async () => false });
      const runtime = createManagedVideoGeneration({ directory: isolated.root, installer, backendManager: manager,
        resourceCoordinator, checkCapacity, ffmpeg, ffprobe, canReadImage: () => false });
      const modelId = 'wan22-ti2v-5b', preset = videoGenerationPreset(modelId);
      const output = await runtime.generate({ modelId, ...preset, prompt: '夕焼けの海辺で波がゆっくり寄せて返す短い動画',
        negative: videoGenerationNegative(modelId), seed: 123 }, { signal });
      const storage = createGeneratedVideoStorage({ root: path.join(isolated.root, 'generated-videos'), canRead: () => true });
      const saved = await storage.read(output, { signal });
      const processing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: isolated.root });
      const probe = await processing.probe(saved.path, { signal });
      const stream = probe.streams.find(item => item.codec_type === 'video');
      if (stream?.width !== preset.width || stream?.height !== preset.height || Number(stream.nb_frames) !== preset.frames) {
        throw new Error('動画の検証に失敗しました。');
      }
      const samples = [];
      for (const frame of [0, Math.floor(preset.frames / 2), preset.frames - 1]) {
        samples.push(await processing.readVideoFrame(saved.path, frame / 25, { signal }));
      }
      if (samples.every(sample => sample.equals(samples[0]))) throw new Error('動画の時点間の変化を確認できません。');
      result = { sha256: output.sha256, frames: preset.frames, sampledFrames: samples.length };
    }
    console.log(JSON.stringify({ result: 'pass', kind, ...result }));
  } finally {
    try { await manager.close(); } finally { isolated.cleanup(); }
  }
}
