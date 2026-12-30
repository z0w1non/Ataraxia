import { mediaModelAssets, resolveManagedMediaAsset } from './media-backend-assets.js';

// 機能ごとに必要な固定資産をまとめ、共有資産は一度だけ取得する。
export const setupFeatures = Object.freeze([
  { id: 'image', label: '画像生成', assets: ['comfyui-nvidia', 'sdxl-base-1'] },
  { id: 'video', label: '動画生成', assets: ['comfyui-nvidia', 'ffmpeg-windows', 'wan22-ti2v-5b', 'wan22-umt5-fp8', 'wan22-vae'] },
  { id: 'speech', label: '音声合成', assets: ['voicevox-cpu', 'ffmpeg-windows'] },
  { id: 'transcription', label: '音声認識', assets: ['kobold-whisper-small-q5', 'ffmpeg-windows'] },
  { id: 'embedding', label: '関連会話の検索', assets: ['nomic-embed-text-v15-q8'] },
  { id: 'image-edit', label: '画像編集', assets: ['comfyui-nvidia', 'sdxl-base-1'] },
  { id: 'image-upscale', label: '画像の拡大', assets: ['comfyui-nvidia', 'realesrgan-x4plus'] },
  { id: 'image-background', label: '画像の背景除去', assets: ['comfyui-nvidia', 'birefnet'] },
  { id: 'image-control', label: '画像の姿勢制御・顔補正', assets: ['comfyui-nvidia', 'sdxl-base-1', 'controlnet-openpose-sdxl', 'anime-face-detector', 'face-yolov8m'] },
  { id: 'image-lora', label: '画像 LoRA', assets: ['comfyui-nvidia', 'sdxl-base-1', 'pixel-art-xl'] },
  { id: 'video-ltx', label: 'LTX 動画生成', assets: ['comfyui-nvidia', 'ffmpeg-windows', 'ltx-23-distilled-fp8', 'gemma-3-12b-fp4'] },
  { id: 'video-ltx-small', label: 'LTX 0.9.8 動画生成', assets: ['comfyui-nvidia', 'ffmpeg-windows', 'ltxv-2b-098-fp8', 't5xxl-fp16'] },
  { id: 'video-lipsync', label: '動画の口唇同期', assets: ['comfyui-nvidia', 'ffmpeg-windows', 'ltx-23-distilled-fp8', 'gemma-3-12b-fp4'] },
  { id: 'video-edit', label: '動画編集', assets: ['ffmpeg-windows'] },
  { id: 'media-export', label: 'メディアの書き出し', assets: ['ffmpeg-windows'] },
  { id: 'media-composition', label: '画像・動画・音声の合成', assets: ['ffmpeg-windows'] },
  { id: 'singing', label: '歌唱付き楽曲生成', assets: ['voicevox-cpu'] },
].map(feature => Object.freeze({ ...feature, assets: Object.freeze(feature.assets) })));

export function planSetupAssets(features) {
  if (!Array.isArray(features) || features.some(id => !setupFeatures.some(feature => feature.id === id))) {
    throw new TypeError('Unknown setup feature.');
  }
  const ids = [...new Set(features.flatMap(id => setupFeatures.find(feature => feature.id === id).assets))];
  return ids.map(id => {
    const asset = resolveManagedMediaAsset(id);
    return { id, bytes: asset.bytes, license: asset.license,
      label: mediaModelAssets.find(model => model.id === id)?.label ?? id };
  });
}

export const setupCompanionAssets = Object.freeze(['kobold-whisper-small-q5', 'nomic-embed-text-v15-q8']);

export function describeSetupAsset(id, observation) {
  if (!resolveManagedMediaAsset(id)) throw new TypeError('Unknown setup asset.');
  if (!observation || observation.unavailable) return 'unknown';
  if (observation.busy) return 'busy';
  if (observation.needsRepair) return 'repair';
  if (!observation.installed) return observation.resumeId ? 'interrupted' : 'missing';
  if (setupCompanionAssets.includes(id) && observation.registered !== true) return 'registration';
  return 'installed';
}

export function describeSetupFeature(id, observations = {}) {
  const feature = setupFeatures.find(item => item.id === id);
  if (!feature) throw new TypeError('Unknown setup feature.');
  const states = feature.assets.map(asset => describeSetupAsset(asset, observations[asset]));
  if (states.includes('busy')) return 'busy';
  if (states.includes('repair')) return 'repair';
  if (states.includes('unknown')) return 'unknown';
  if (states.every(state => state === 'installed')) return 'installed';
  if (states.every(state => state === 'missing')) return 'missing';
  if (states.every(state => ['installed', 'registration'].includes(state))) return 'registration';
  return 'partial';
}

// 機能行は共有資産単体の進捗ではなく、その機能に必要な資産の取得量を合算する。
export function describeSetupFeatureProgress(ids, assets, observations = {}) {
  let bytes = 0, total = 0, busy = false, measured = false, phase = null;
  for (const id of new Set(ids)) {
    const asset = assets.find(item => item.id === id);
    if (!asset || !Number.isFinite(asset.bytes) || asset.bytes <= 0) continue;
    total += asset.bytes;
    const observation = observations[id], progress = observation?.progress;
    if (observation?.busy) {
      busy = true;
      phase ??= progress?.phase ?? 'acquisition';
      if (Number.isFinite(progress?.bytes) && Number.isFinite(progress.total) && progress.total > 0) {
        bytes += asset.bytes * Math.min(1, Math.max(0, progress.bytes / progress.total));
        measured = true;
      } else if (['verification', 'extraction'].includes(progress?.phase)) {
        bytes += asset.bytes;
        measured = true;
      }
    } else if (observation?.installed) {
      bytes += asset.bytes;
      measured = true;
    }
  }
  return busy && measured && total > 0 ? { phase, bytes: Math.min(total, Math.floor(bytes)), total } : null;
}

export function planSetupAdditions(features, observations = {}) {
  return planSetupAssetAdditions(planSetupAssets(features).map(asset => asset.id), observations);
}

// 個別資産に共通して必要な依存資産を含め、重複を除いて取得する。
export function expandSetupAssets(selected) {
  const assets = planSetupAssets(setupFeatures.map(feature => feature.id));
  if (!Array.isArray(selected) || selected.some(id => !assets.some(asset => asset.id === id))) throw new TypeError('Unknown setup asset.');
  const result = new Set(selected);
  for (const id of result) {
    const features = setupFeatures.filter(feature => feature.assets.includes(id));
    for (const dependency of features[0].assets) {
      if (features.every(feature => feature.assets.includes(dependency))) result.add(dependency);
    }
  }
  return assets.filter(asset => result.has(asset.id)).map(asset => asset.id);
}

export function planSetupAssetAdditions(ids, observations = {}) {
  const all = planSetupAssets(setupFeatures.map(feature => feature.id));
  if (!Array.isArray(ids) || ids.some(id => !all.some(asset => asset.id === id))) throw new TypeError('Unknown setup asset.');
  const assets = all.filter(asset => ids.includes(asset.id));
  const result = { acquire: [], register: [], reuse: [], blocked: [], bytes: 0 };
  for (const asset of assets) {
    const state = describeSetupAsset(asset.id, observations[asset.id]);
    if (state === 'missing' || state === 'interrupted') {
      result.acquire.push(asset.id); result.bytes += asset.bytes;
      if (setupCompanionAssets.includes(asset.id)) result.register.push(asset.id);
    } else if (state === 'registration') result.register.push(asset.id);
    else if (state === 'installed') result.reuse.push(asset.id);
    else result.blocked.push(asset.id);
  }
  return result;
}
