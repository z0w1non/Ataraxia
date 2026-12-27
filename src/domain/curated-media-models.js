import { resolveMediaModelAsset } from './media-backend-assets.js';

// 資源量と順位は初期選択用の見積り。実測結果として扱わない。
export function curatedMediaModels() {
  const asset = resolveMediaModelAsset('sdxl-base-1');
  return [{ id: 'sdxl-base-1', label: 'SDXL 1.0', version: asset.version,
    backend: 'comfyui-nvidia', capabilities: ['image'], platforms: ['win32'], sha256: asset.sha256,
    bytes: asset.bytes, ram_bytes: 4 * 1024 ** 3, vram_bytes: 6 * 1024 ** 3,
    quality: 70, speed: 50, license: asset.license, locations: [], source_asset_id: asset.id }];
}
