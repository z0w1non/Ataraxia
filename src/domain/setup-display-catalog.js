import { setupFeatures, planSetupAssets } from './initial-setup-plan.js';
import { mediaModelAssets, resolveManagedMediaAsset } from './media-backend-assets.js';

// 精度は配布ファイルの情報に基づく。未確認のものは空欄にする。
const mediaNames = {
  'comfyui-nvidia': ['ComfyUI', '0.50.0', '', 'Windows NVIDIA'],
  'ffmpeg-windows': ['FFmpeg', '9.0.2', '', 'Windows Essentials'],
  'voicevox-cpu': ['VOICEVOX Engine', '0.26.0', '', 'CPU'],
  'wan22-ti2v-5b': ['Wan', '2.2', '5B TI2V', 'FP16'],
  'wan22-umt5-fp8': ['Wan 2.2 UMT5', 'XXL', '', 'FP8 E4M3FN Scaled'],
  'wan22-vae': ['Wan', '2.2', 'VAE', ''],
  'sdxl-base-1': ['SDXL', '1.0', 'Base', ''],
  'ltxv-2b-098-fp8': ['LTX Video', '0.9.8', '2B Distilled', 'FP8'],
  't5xxl-fp16': ['T5', 'XXL', '', 'FP16'],
  'ltx-23-distilled-fp8': ['LTX', '2.3', '22B Distilled', 'FP8'],
  'gemma-3-12b-fp4': ['Gemma', '3', '12B IT', 'FP4 Mixed'],
  'birefnet': ['BiRefNet', '', '', ''],
  'controlnet-openpose-sdxl': ['ControlNet', '', 'OpenPose SDXL', ''],
  'realesrgan-x4plus': ['RealESRGAN', '', 'x4plus', 'FP32'],
  'anime-face-detector': ['ADetailer', '', 'Anime Face v1.4 S', ''],
  'face-yolov8m': ['ADetailer', '', 'Face YOLOv8m', ''],
  'pixel-art-xl': ['Pixel Art XL', '', 'LoRA', ''],
  'kobold-whisper-small-q5': ['Whisper', '', 'Small', 'Q5_1'],
  'nomic-embed-text-v15-q8': ['Nomic Embed Text', 'v1.5', '', 'Q8_0']
};
const primary = {
  image: 'sdxl-base-1', video: 'wan22-ti2v-5b', speech: 'voicevox-cpu',
  transcription: 'kobold-whisper-small-q5', embedding: 'nomic-embed-text-v15-q8',
  'image-edit': 'sdxl-base-1', 'image-upscale': 'realesrgan-x4plus', 'image-background': 'birefnet',
  'image-control': 'controlnet-openpose-sdxl', 'image-lora': 'pixel-art-xl',
  'video-ltx': 'ltx-23-distilled-fp8', 'video-ltx-small': 'ltxv-2b-098-fp8',
  'video-lipsync': 'ltx-23-distilled-fp8', 'video-edit': 'ffmpeg-windows',
  'media-export': 'ffmpeg-windows', 'media-composition': 'ffmpeg-windows', singing: 'voicevox-cpu'
};
export function displayAssetName(id, unknownPrecision = '') {
  if (mediaModelAssets.some(asset => asset.id === id)) {
    const asset = resolveManagedMediaAsset(id);
    return asset.entry ?? new URL(asset.url).pathname.split('/').at(-1);
  }
  const parts = mediaNames[id];
  if (!parts) throw new TypeError('Unknown asset name.');
  const [name, version, variant, precision] = parts;
  const suffix = precision || (['comfyui-nvidia', 'ffmpeg-windows', 'voicevox-cpu'].includes(id) ? '' : unknownPrecision);
  return [name, version, variant].filter(Boolean).join(' ') + (suffix ? ' / ' + suffix : '');
}

export function assetDisplayMetadata(id) {
  const parts = mediaNames[id];
  if (!parts) throw new TypeError('Unknown asset name.');
  const [name, version, variant, representation] = parts;
  return { name, version, variant, quantization: /^Q[\d_]/u.test(representation) ? representation : '',
    precision: /^FP/u.test(representation) ? representation : '' };
}
export function setupDisplayRows() {
  const features = setupFeatures.map(feature => ({
    id: feature.id, primary: primary[feature.id], assets: feature.assets
  }));
  const used = new Set(features.map(feature => feature.primary));
  const supporting = [...new Set(features.flatMap(feature => feature.assets))].filter(id => !used.has(id));
  return { features, supporting };
}
export function displayTextModel(model) {
  return model.file;
}
