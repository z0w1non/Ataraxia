import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { resolveMediaModelAsset } from '../domain/media-backend-assets.js';
import { createComfyUiWorkspace } from '../platform/comfyui-workspace.js';
import { createComfyCheckpointStaging } from '../platform/comfyui-checkpoint-staging.js';
import { createComfyImageReferenceStage } from '../platform/comfy-image-reference-stage.js';
import { createComfyImageHttpPort } from '../platform/comfy-image-http-port.js';
import { createFfmpegVideoFrames } from '../platform/ffmpeg-video-frames.js';
import { createFfmpegMediaProcessing } from '../platform/ffmpeg-media-processing.js';
import { createGeneratedImageStorage } from '../platform/generated-image-storage.js';
import { createGeneratedVideoStorage } from '../platform/generated-video-storage.js';
import { createComfyVideoGeneration } from '../application/comfy-video-generation.js';
import { isMediaComputeShortage } from '../domain/media-resource-policy.js';

// 動画は固定モデルを検証済みの管理領域から読み、共有 GPU 資源を取得する。
export function createManagedVideoGeneration({ directory, installer, backendManager, resourceCoordinator, checkCapacity, gpuLeases, stageCheckpoint,
  getCommonPrompts = () => ({}),
  ffmpeg, ffprobe, run, canReadImage, canReadVideo = () => false, canReadAudio = () => false, readAudio, catalog } = {}) {
  if (![installer?.inspect, backendManager?.acquire, resourceCoordinator?.acquireMedia, checkCapacity, canReadImage]
    .every(port => typeof port === 'function')) throw new TypeError('Managed video ports are required.');
  const workspace = path.join(directory, 'comfyui-image-workspace');
  const stage = stageCheckpoint ?? createComfyCheckpointStaging({ prepareWorkspace: createComfyUiWorkspace(workspace) });
  const stageReference = createComfyImageReferenceStage(workspace);
  const images = createGeneratedImageStorage({ root: path.join(directory, 'generated-images') });
  const videos = createGeneratedVideoStorage({ root: path.join(directory, 'generated-videos'), canRead: canReadVideo });
  const processPorts = { ffmpeg, ffprobe, outputRoot: directory, ...(run ? { run } : {}) };
  const frames = createFfmpegVideoFrames(processPorts);
  const processing = createFfmpegMediaProcessing(processPorts);
  const generate = createComfyVideoGeneration({ stageReference, frames, save: videos.save, createId: randomUUID, getCommonPrompts,
    maxConcurrent: gpuLeases ? 4 : 1,
    async readAudio(ref, { signal } = {}) {
      signal?.throwIfAborted();
      if (typeof readAudio !== 'function' || !await canReadAudio(ref)) throw new Error('Audio reference is not authorized.');
      const record = await readAudio(ref, { signal });
      if (!await canReadAudio(ref)) throw new Error('Audio reference is not authorized.');
      return { bytes: record.bytes, sha256: record.sha256 };
    },
    async readImage(ref, { signal } = {}) {
      signal?.throwIfAborted();
      if (!await canReadImage(ref)) throw new Error('Video reference is not authorized.');
      const result = await images.read(ref.id);
      if (!await canReadImage(ref)) throw new Error('Video reference is not authorized.');
      return { bytes: result.bytes, sha256: result.metadata.sha256 };
    },
    async readVideoFrame(ref, { signal, verifyOnly = false } = {}) {
      const source = await videos.read(ref, { signal });
      if (verifyOnly) return { sha256: source.sha256 };
      const metadata = await processing.probe(source.path, { signal });
      const stream = metadata.streams.find(item => item.codec_type === 'video');
      const duration = Number(stream?.duration ?? metadata.format?.duration);
      const rate = String(stream?.avg_frame_rate ?? '').split('/').map(Number);
      const fps = rate.length === 2 && rate[1] > 0 ? rate[0] / rate[1] : 25;
      if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(fps) || fps <= 0) throw new Error('Invalid source video timing.');
      const bytes = await processing.readVideoFrame(source.path, Math.max(0, duration - 1 / fps), { signal });
      await videos.read(ref, { signal });
      return { bytes, sha256: source.sha256 };
    },
    async readVideoGuide(ref, { start, frames, width, height, signal }) {
      const source = await videos.read(ref, { signal });
      const guide = await processing.readVideoGuide(source.path, { start, frames, width, height }, { signal });
      const verified = await videos.read(ref, { signal });
      if (verified.sha256 !== source.sha256) throw new Error('Video guide changed.');
      return { frames: guide, sha256: source.sha256 };
    },
    async withBackend(settings, action, { signal, reportStage } = {}) {
      const stageProgress = async stage => { await reportStage?.(stage); };
      await stageProgress('checking');
      const a14 = settings.modelId === 'wan22-a14b' ? settings.wanA14b : null;
      const wan = settings.modelId === 'wan22-ti2v-5b';
      const ids = a14 ? [] : wan ? ['wan22-ti2v-5b', 'wan22-umt5-fp8', 'wan22-vae']
        : settings.lipSync ? ['ltx-23-distilled-fp8', 'gemma-3-12b-fp4'] : ['ltxv-2b-098-fp8', 't5xxl-fp16'];
      const descriptors = ids.map(resolveMediaModelAsset);
      const a14Assets = [];
      async function catalogAsset(id, capability) {
        signal?.throwIfAborted();
        if (!catalog?.select) throw new Error('Verified video model catalog is required.');
        const result = await catalog.select({ mode: 'custom', modelId: id, capability, platform: 'win32',
          backends: ['comfyui-nvidia'], ram_bytes: Number.MAX_SAFE_INTEGER, vram_bytes: Number.MAX_SAFE_INTEGER });
        if (!result.model?.locations?.[0]?.ref || result.requiresAcquisition) throw new Error('A verified video asset is required.');
        a14Assets.push(result.model);
        return result.model;
      }
      let a14Main, a14Pairs = [];
      if (a14) {
        a14Main = [];
        for (const [id, capability, kind] of [[a14.highId, 'wan-high', 'diffusion_model'], [a14.lowId, 'wan-low', 'diffusion_model'],
          [a14.encoderId, 'wan-encoder', 'text_encoder'], [a14.vaeId, 'wan-vae', 'vae']]) {
          a14Main.push({ asset: await catalogAsset(id, capability), kind });
        }
        for (const pair of a14.pairs) a14Pairs.push({ high: await catalogAsset(pair.highId, 'video-lora'),
          low: await catalogAsset(pair.lowId, 'video-lora'), highStrength: pair.highStrength, lowStrength: pair.lowStrength });
      }
      const loraAssets = [];
      for (const selection of settings.loras ?? []) {
        signal?.throwIfAborted();
        if (!catalog?.select) throw new Error('Verified video LoRA catalog is required.');
        const result = await catalog.select({ mode: 'custom', modelId: selection.id, capability: 'video-lora',
          platform: 'win32', backends: ['comfyui-nvidia'], ram_bytes: Number.MAX_SAFE_INTEGER, vram_bytes: Number.MAX_SAFE_INTEGER });
        if (!result.model?.locations?.[0]?.ref || result.requiresAcquisition) throw new Error('A verified video LoRA is required.');
        loraAssets.push({ ...result.model, strength: selection.strength });
      }
      const installed = [];
      for (const id of ids) {
        signal?.throwIfAborted();
        const asset = await installer.inspect(id, { signal });
        if (!asset) throw new Error('Verified video model assets are required.');
        installed.push(asset);
      }
      // ガイドの画像バッチと VAE 入力用の余裕を容量確認に加える。
      const guideBytes = settings.videoGuide ? settings.width * settings.height * settings.frames * 3 * 4 * 2 : 0;
      const modelBytes = [...descriptors, ...loraAssets, ...a14Assets].reduce((n, item) => n + item.bytes, 0);
      const requirements = { ram_bytes: (a14 ? 48 : settings.lipSync ? 40 : 24) * 1024 ** 3 + guideBytes + [...loraAssets, ...a14Assets].reduce((n, item) => n + item.ram_bytes, 0),
        vram_bytes: 8 * 1024 ** 3 + guideBytes + [...loraAssets, ...a14Assets].reduce((n, item) => n + item.vram_bytes, 0),
        storage_bytes: modelBytes + 2 * 1024 ** 3, temporary_bytes: 0 };
      const paths = { destination: directory, temporary: directory };
      const assess = () => checkCapacity({ phase: 'generation', paths, requirements }, { signal });
      let assessment = await assess();
      const ownedShortage = value => value.status === 'insufficient' && value.checks?.some(item => ['ram', 'vram'].includes(item.kind) && item.status === 'insufficient')
        && value.checks.every(item => ['ram', 'vram'].includes(item.kind) || item.status === 'available');
      while (gpuLeases && ownedShortage(assessment) && await gpuLeases.waitForRelease({ signal })) assessment = await assess();
      let resources, lease, gpuLease;
      try {
        if (assessment.status === 'available' || isMediaComputeShortage(assessment)) {
          resources = await resourceCoordinator.acquireMedia({ capacity: assessment.status, assessment, signal, onStage: reportStage });
          if (resources.offloaded) assessment = await checkCapacity({ phase: 'generation', paths, requirements }, { signal });
        }
        if (gpuLeases && assessment.status === 'available') gpuLease = await gpuLeases.acquire({ paths, requirements }, { signal });
        const gpuId = gpuLease?.gpuId ?? assessment.gpu_ids?.[0];
        if (assessment.status !== 'available' || !/^GPU-[A-Za-z0-9-]+$/u.test(gpuId ?? '')) {
          throw Object.assign(new Error('Video capacity unavailable.'), { code: 'MEDIA_CAPACITY_UNAVAILABLE', assessment });
        }
        const names = [];
        await stageProgress('preparing');
        for (const [index, descriptor] of descriptors.entries()) names.push(await stage({
          ref: path.join(installed[index].directory, descriptor.entry), sha256: descriptor.sha256, bytes: descriptor.bytes,
          kind: wan ? ['diffusion_model', 'text_encoder', 'vae'][index] : index ? 'text_encoder' : 'checkpoint'
        }, { signal }));
        const loras = [];
        for (const asset of loraAssets) loras.push({ id: asset.id, strength: asset.strength, sha256: asset.sha256,
          filename: await stage({ ...asset.locations[0], sha256: asset.sha256, bytes: asset.bytes, kind: 'lora' }, { signal }) });
        let wanA14b, a14Model;
        if (a14) {
          const stageAsset = (asset, kind) => stage({ ...asset.locations[0], sha256: asset.sha256, bytes: asset.bytes, kind }, { signal });
          const staged = [];
          for (const { asset, kind } of a14Main) staged.push(await stageAsset(asset, kind));
          const pairs = [];
          for (const pair of a14Pairs) pairs.push({ high: await stageAsset(pair.high, 'lora'), low: await stageAsset(pair.low, 'lora'),
            highStrength: pair.highStrength, lowStrength: pair.lowStrength });
          wanA14b = { highModel: staged[0], lowModel: staged[1], textEncoder: staged[2], vae: staged[3], pairs,
            mode: a14.mode, splitStep: a14.splitStep };
          a14Model = { id: 'wan22-a14b', sha256: a14Main[0].asset.sha256, encoderSha256: a14Main[2].asset.sha256,
            vaeSha256: a14Main[3].asset.sha256, lowModelSha256: a14Main[1].asset.sha256,
            pairSha256: a14Pairs.map(pair => [pair.high.sha256, pair.low.sha256]) };
        }
        await stageProgress('starting');
        lease = await backendManager.acquire(gpuId, { signal, unloadAfter: resources?.offloaded });
        const backend = createComfyImageHttpPort({ ensure: async () => lease.connection, verifyConnection: lease.verifyConnection });
        const result = await action({ backend, connection: lease.connection, checkpoint: names[0], textEncoder: names[1], loras,
          ...(wan ? { vae: names[2] } : {}),
          ...(wanA14b ? { wanA14b } : {}),
          model: a14Model ?? { id: ids[0], version: descriptors[0].version, sha256: descriptors[0].sha256, encoderSha256: descriptors[1].sha256,
            ...(wan ? { vaeSha256: descriptors[2].sha256 } : {}),
            ...(loras.length ? { loraSha256: loras.map(item => item.sha256) } : {}) } });
        for (const asset of [...loraAssets, ...a14Assets]) await catalog.markUsed(asset.id);
        return result;
      } finally {
        try {
          if (lease) {
            try { await lease.release(); }
            catch (error) { await resources?.release({ restoreAllowed: false }); throw error; }
          }
        }
        finally {
          try { if (gpuLease) await gpuLease.release(); }
          finally {
            try { if (resources?.offloaded && !signal?.aborted) await stageProgress('restoring'); }
            finally { if (resources) await resources.release(); }
          }
        }
      }
    }
  });
  return Object.freeze({ generate });
}
