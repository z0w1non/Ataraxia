import { resolveMediaModelAsset } from './media-backend-assets.js';

// 資源量は見積り。品質と速度は実測していないため設定しない。
export function curatedMediaModels() {
  const asset = resolveMediaModelAsset('sdxl-base-1');
  const pose = resolveMediaModelAsset('controlnet-openpose-sdxl');
  return [{ id: 'sdxl-base-1', label: 'SDXL 1.0', version: asset.version,
    backend: 'comfyui-nvidia', capabilities: ['image'], platforms: ['win32'], sha256: asset.sha256,
    bytes: asset.bytes, ram_bytes: 4 * 1024 ** 3, vram_bytes: 6 * 1024 ** 3,
    license: asset.license, locations: [], source_asset_id: asset.id },
  { id: pose.id, label: 'ControlNet OpenPose SDXL', version: pose.version, backend: 'comfyui-nvidia',
    capabilities: ['image-controlnet'], platforms: ['win32'], sha256: pose.sha256, bytes: pose.bytes,
    ram_bytes: 2 * 1024 ** 3, vram_bytes: 2 * 1024 ** 3,
    license: pose.license, locations: [], source_asset_id: pose.id },
  ...[
    ['realesrgan-x4plus', 'RealESRGAN x4plus', 'image-upscale'],
    ['anime-face-detector', 'ADetailer Anime Face', 'image-face-detailer'],
    ['face-yolov8m', 'ADetailer Face YOLOv8m', 'image-face-detailer'],
    ['pixel-art-xl', 'Pixel Art XL LoRA', 'image-lora']
  ].map(([id, label, capability]) => {
    const model = resolveMediaModelAsset(id);
    return { id, label, version: model.version, backend: 'comfyui-nvidia', capabilities: [capability],
      platforms: ['win32'], sha256: model.sha256, bytes: model.bytes, ram_bytes: 1024 ** 3,
      vram_bytes: 1024 ** 3, license: model.license, locations: [], source_asset_id: id };
  })];
}
