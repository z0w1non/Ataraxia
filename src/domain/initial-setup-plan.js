import { mediaModelAssets, resolveManagedMediaAsset } from './media-backend-assets.js';

// 機能ごとに必要な固定資産をまとめ、共有資産は一度だけ取得する。
export const setupFeatures = Object.freeze([
  { id: 'image', label: '画像生成', assets: ['comfyui-nvidia', 'sdxl-base-1'] },
  { id: 'video', label: '動画生成', assets: ['comfyui-nvidia', 'ffmpeg-windows', 'wan22-ti2v-5b', 'wan22-umt5-fp8', 'wan22-vae'] },
  { id: 'speech', label: '音声合成', assets: ['voicevox-cpu', 'ffmpeg-windows'] },
  { id: 'transcription', label: '音声認識', assets: ['kobold-whisper-small-q5', 'ffmpeg-windows'] },
  { id: 'embedding', label: '関連会話の検索', assets: ['nomic-embed-text-v15-q8'] },
  { id: 'image-edit', label: '画像編集・拡大・背景除去', assets: ['comfyui-nvidia', 'ffmpeg-windows', 'realesrgan-x4plus', 'birefnet'] },
  { id: 'image-control', label: '画像の姿勢制御・顔補正', assets: ['comfyui-nvidia', 'sdxl-base-1', 'controlnet-openpose-sdxl', 'anime-face-detector', 'face-yolov8m'] },
  { id: 'image-lora', label: '画像 LoRA', assets: ['comfyui-nvidia', 'sdxl-base-1', 'pixel-art-xl'] },
  { id: 'video-ltx', label: 'LTX 動画生成', assets: ['comfyui-nvidia', 'ffmpeg-windows', 'ltx-23-distilled-fp8', 'gemma-3-12b-fp4'] },
  { id: 'video-ltx-small', label: 'LTX 0.9.8 動画生成', assets: ['comfyui-nvidia', 'ffmpeg-windows', 'ltxv-2b-098-fp8', 't5xxl-fp16'] },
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
