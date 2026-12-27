// 公式リリースのメタデータに掲載された SHA-256 と取得量を固定する。
const comfyNvidia = Object.freeze({
  id: 'comfyui-nvidia', version: '0.50.0', format: '7z',
  url: 'https://github.com/Comfy-Org/ComfyUI/releases/download/v0.50.0/ComfyUI_windows_portable_nvidia.7z',
  hosts: Object.freeze(['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com', 'github-releases.githubusercontent.com']),
  sha256: 'ee186ed7678eba4ce4afde6c1d4c0ff8eff708043fa7bf926c2bdb28e7b59f1d',
  bytes: 1970315900, downloadTimeoutMs: 10800000,
  // 展開上限は容量予約の保守的な設定値。実測サイズは展開前の一覧で検査する。
  expandedBytes: 32 * 1024 ** 3, platforms: Object.freeze(['win32']), architectures: Object.freeze(['x64']),
  license: 'GPL-3.0 と同梱依存の各ライセンス',
  licenseUrl: 'https://github.com/Comfy-Org/ComfyUI/blob/v0.50.0/LICENSE',
  releaseUrl: 'https://github.com/Comfy-Org/ComfyUI/releases/tag/v0.50.0',
  requiredFiles: Object.freeze(['ComfyUI_windows_portable/python_embeded/python.exe',
    'ComfyUI_windows_portable/ComfyUI/main.py'])
});

// ffmpeg.org が案内する Gyan の固定版 Windows 静的ビルド。
const ffmpeg = Object.freeze({
  id: 'ffmpeg-windows', version: '9.0.2', format: '7z',
  url: 'https://www.gyan.dev/ffmpeg/builds/packages/ffmpeg-9.0.2-essentials_build.7z',
  hosts: Object.freeze(['www.gyan.dev']),
  sha256: '4705843ccaaf54257c16ad90f3e952ece33c17df964ecf7bfdbb0f49c7171077',
  bytes: 35430500, expandedBytes: 512 * 1024 ** 2,
  platforms: Object.freeze(['win32']), architectures: Object.freeze(['x64']),
  license: 'GPL-3.0 と同梱依存の各ライセンス',
  licenseUrl: 'https://www.gyan.dev/ffmpeg/builds/',
  releaseUrl: 'https://www.gyan.dev/ffmpeg/builds/packages/ffmpeg-9.0.2-essentials_build.7z',
  requiredFiles: Object.freeze(['ffmpeg-9.0.2-essentials_build/bin/ffmpeg.exe',
    'ffmpeg-9.0.2-essentials_build/bin/ffprobe.exe'])
});

export const mediaBackendAssetIds = Object.freeze([comfyNvidia.id, ffmpeg.id]);
export function resolveMediaBackendAsset(id) {
  const asset = [comfyNvidia, ffmpeg].find(item => item.id === id);
  if (!asset) throw new TypeError('Unknown media backend asset.');
  return structuredClone(asset);
}

// 明示許可された画像モデル。コミットと LFS のハッシュを固定する。
export function resolveMediaModelAsset(id) {
  if (id !== 'sdxl-base-1') throw new TypeError('Unknown media model asset.');
  return {
    id, version: '462165984030d82259a11f4367a4eed129e94a7b', format: 'file',
    url: 'https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/resolve/462165984030d82259a11f4367a4eed129e94a7b/sd_xl_base_1.0.safetensors',
    hosts: ['huggingface.co', 'us.aws.cdn.hf.co', 'cas-bridge.xethub.hf.co'],
    sha256: '31e35c80fc4829d14f90153f4c74cd59c90b779f6afe05a74cd6120b893f7e5b',
    bytes: 6938078334, expandedBytes: 6938078334, entry: 'sd_xl_base_1.0.safetensors', magic: '04240600',
    downloadTimeoutMs: 10800000, platforms: ['win32'], architectures: ['x64'],
    license: 'CreativeML Open RAIL++-M', licenseUrl: 'https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0',
    releaseUrl: 'https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0'
  };
}

export const managedMediaAssetIds = Object.freeze([...mediaBackendAssetIds, 'sdxl-base-1']);
export function resolveManagedMediaAsset(id) {
  return id === 'sdxl-base-1' ? resolveMediaModelAsset(id) : resolveMediaBackendAsset(id);
}
