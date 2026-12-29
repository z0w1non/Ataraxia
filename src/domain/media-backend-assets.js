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

const voicevox = Object.freeze({
  id: 'voicevox-cpu', version: '0.26.0', format: '7z',
  url: 'https://github.com/VOICEVOX/voicevox_engine/releases/download/0.26.0/voicevox_engine-windows-cpu-0.26.0.7z.001',
  hosts: Object.freeze(['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com', 'github-releases.githubusercontent.com']),
  sha256: '8684e1aa6b856c9fb51720552b4f2d5068e094bc3d0b104467dee20b76f99992',
  bytes: 1833343628, downloadTimeoutMs: 10800000, expandedBytes: 12 * 1024 ** 3,
  platforms: Object.freeze(['win32']), architectures: Object.freeze(['x64']),
  license: 'LGPL-3.0 と VOICEVOX 各音声ライブラリの利用規約',
  licenseUrl: 'https://voicevox.hiroshiba.jp/term/',
  releaseUrl: 'https://github.com/VOICEVOX/voicevox_engine/releases/tag/0.26.0',
  requiredFiles: Object.freeze(['windows-cpu/run.exe'])
});
export const mediaBackendAssetIds = Object.freeze([comfyNvidia.id, ffmpeg.id, voicevox.id]);
export function resolveMediaBackendAsset(id) {
  const asset = [comfyNvidia, ffmpeg, voicevox].find(item => item.id === id);
  if (!asset) throw new TypeError('Unknown media backend asset.');
  return structuredClone(asset);
}

// 明示許可された画像モデル。コミットと LFS のハッシュを固定する。
export function resolveMediaModelAsset(id) {
  if (id === 'kobold-whisper-small-q5' || id === 'nomic-embed-text-v15-q8') {
    const whisper = id === 'kobold-whisper-small-q5';
    const repo = whisper ? 'koboldcpp/whisper' : 'nomic-ai/nomic-embed-text-v1.5-GGUF';
    const version = whisper ? 'b1c7420e5e1d0789d29c4ce81bbf9fb56a7a2e98' : '0188c9bf409793f810680a5a431e7b899c46104c';
    const entry = whisper ? 'whisper-small-q5_1.bin' : 'nomic-embed-text-v1.5.Q8_0.gguf';
    const bytes = whisper ? 190085487 : 146146432;
    return { id, version, entry, bytes, expandedBytes: bytes, format: 'file', magic: whisper ? '6c6d6767' : '47475546',
      sha256: whisper ? 'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb'
        : '3e24342164b3d94991ba9692fdc0dd08e3fd7362e0aacc396a9a5c54a544c3b7',
      url: 'https://huggingface.co/' + repo + '/resolve/' + version + '/' + entry,
      hosts: ['huggingface.co', 'us.aws.cdn.hf.co', 'cas-bridge.xethub.hf.co'], downloadTimeoutMs: 600000,
      platforms: ['win32'], architectures: ['x64'], license: whisper ? 'MIT' : 'Apache-2.0',
      licenseUrl: whisper ? 'https://github.com/openai/whisper/blob/main/LICENSE' : 'https://huggingface.co/' + repo,
      releaseUrl: 'https://huggingface.co/' + repo + '/tree/' + version };
  }
  if (id === 'controlnet-openpose-sdxl') {
    const version = '23f966cd5cfdd3f7729c903e243d87152162d2b7';
    const repo = 'xinsir/controlnet-openpose-sdxl-1.0', bytes = 2502139104;
    return { id, version, format: 'file', entry: 'controlnet-openpose-sdxl.safetensors', bytes, expandedBytes: bytes,
      signature: 'safetensors', sha256: 'b8524e557a7df60d081f5d4a0eb109967d107df217943bf88c2d99b9ebcc06c5',
      url: 'https://huggingface.co/' + repo + '/resolve/' + version + '/diffusion_pytorch_model.safetensors',
      hosts: ['huggingface.co', 'us.aws.cdn.hf.co', 'cas-bridge.xethub.hf.co'],
      downloadTimeoutMs: 600000, platforms: ['win32'], architectures: ['x64'], license: 'Apache-2.0',
      licenseUrl: 'https://huggingface.co/' + repo, releaseUrl: 'https://huggingface.co/' + repo + '/tree/' + version };
  }
  if (id === 'birefnet') {
    const version = 'b6a20f7d84d5b8740e8443f4153e11376744d182';
    const entry = 'birefnet.safetensors', bytes = 444473596;
    return { id, version, format: 'file', entry, bytes, expandedBytes: bytes, signature: 'safetensors',
      url: 'https://huggingface.co/Comfy-Org/BiRefNet/resolve/' + version + '/background_removal/' + entry,
      hosts: ['huggingface.co', 'us.aws.cdn.hf.co', 'cas-bridge.xethub.hf.co'],
      sha256: '9ab37426bf4de0567af6b5d21b16151357149139362e6e8992021b8ce356a154',
      downloadTimeoutMs: 300000, platforms: ['win32'], architectures: ['x64'], license: 'MIT',
      licenseUrl: 'https://huggingface.co/Comfy-Org/BiRefNet', releaseUrl: 'https://huggingface.co/Comfy-Org/BiRefNet' };
  }
  if (id === 'ltx-23-distilled-fp8' || id === 'gemma-3-12b-fp4') {
    const checkpoint = id === 'ltx-23-distilled-fp8';
    const version = checkpoint ? '1d756cd27fa11c0896c4dfee093cd1bf36c7f7a1' : '101c239b4b64dd1b45d645365339c56e0e7df4c3';
    const entry = checkpoint ? 'ltx-2.3-22b-distilled-fp8.safetensors' : 'gemma_3_12B_it_fp4_mixed.safetensors';
    const repo = checkpoint ? 'Lightricks/LTX-2.3-fp8' : 'Comfy-Org/ltx-2';
    const bytes = checkpoint ? 29531884062 : 9447702218;
    return { id, version, format: 'file', entry, bytes, expandedBytes: bytes, signature: 'safetensors',
      url: 'https://huggingface.co/' + repo + '/resolve/' + version + '/' + (checkpoint ? '' : 'split_files/text_encoders/') + entry,
      hosts: ['huggingface.co', 'us.aws.cdn.hf.co', 'cas-bridge.xethub.hf.co'],
      sha256: checkpoint ? 'd9646b6f2d5c42d337b23671634c43bfeece6989644f51b4a3aa088465ccd3b2'
        : 'aaca463d11e6d8d2a4bdb0d6299214c15ef78a3f73e0ef8113d5a9d0219b3f6d',
      downloadTimeoutMs: 10800000, platforms: ['win32'], architectures: ['x64'],
      license: checkpoint ? 'LTX 2 Community License Agreement' : 'LTX 2 Community License と Gemma 利用条件',
      licenseUrl: 'https://huggingface.co/' + repo, releaseUrl: 'https://huggingface.co/' + repo };
  }
  if (id === 'ltxv-2b-098-fp8') return {
    id, version: 'a71a8c466879b8132b109dee93dbd806e69a47e1', format: 'file',
    url: 'https://huggingface.co/Lightricks/LTX-Video/resolve/a71a8c466879b8132b109dee93dbd806e69a47e1/ltxv-2b-0.9.8-distilled-fp8.safetensors',
    hosts: ['huggingface.co', 'us.aws.cdn.hf.co', 'cas-bridge.xethub.hf.co'],
    sha256: 'd6d8fa8ed3a98346787c2503ac80fb5d7cebcf80e356b79a2ba361fbadf97e15',
    bytes: 4461695684, expandedBytes: 4461695684, entry: 'ltxv-2b-0.9.8-distilled-fp8.safetensors', magic: 'd8340200',
    downloadTimeoutMs: 10800000, platforms: ['win32'], architectures: ['x64'],
    license: 'LTX Video Open Weights License 0.X',
    licenseUrl: 'https://huggingface.co/Lightricks/LTX-Video/blob/a71a8c466879b8132b109dee93dbd806e69a47e1/LTX-Video-Open-Weights-License-0.X.txt',
    releaseUrl: 'https://huggingface.co/Lightricks/LTX-Video'
  };
  if (id === 't5xxl-fp16') return {
    id, version: '82b275cb20a11ec28256a1b68fc2368912cd9b8d', format: 'file',
    url: 'https://huggingface.co/Comfy-Org/Mochi-Preview/resolve/82b275cb20a11ec28256a1b68fc2368912cd9b8d/split_files/text_encoders/t5xxl_fp16.safetensors',
    hosts: ['huggingface.co', 'us.aws.cdn.hf.co', 'cas-bridge.xethub.hf.co'],
    sha256: '6e480b09fae049a72d2a8c5fbccb8d3e92febeb233bbe9dfe7256958a9167635',
    bytes: 9787841024, expandedBytes: 9787841024, entry: 't5xxl_fp16.safetensors', magic: 'f8690000',
    downloadTimeoutMs: 10800000, platforms: ['win32'], architectures: ['x64'],
    license: 'Apache-2.0', licenseUrl: 'https://huggingface.co/Comfy-Org/Mochi-Preview',
    releaseUrl: 'https://huggingface.co/Comfy-Org/Mochi-Preview'
  };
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

// 実行環境とモデルを分け、取得画面と導入処理で同じ一覧を使う。
export const mediaModelAssets = Object.freeze([
  { id: 'sdxl-base-1', label: 'SDXL 1.0', kind: 'image' },
  { id: 'ltxv-2b-098-fp8', label: 'LTX Video 0.9.8 FP8', kind: 'video' },
  { id: 't5xxl-fp16', label: 'T5 XXL FP16', kind: 'encoder' },
  { id: 'ltx-23-distilled-fp8', label: 'LTX 2.3 Distilled FP8', kind: 'video' },
  { id: 'gemma-3-12b-fp4', label: 'Gemma 3 12B FP4', kind: 'encoder' },
  { id: 'birefnet', label: 'BiRefNet', kind: 'image' },
  { id: 'controlnet-openpose-sdxl', label: 'ControlNet OpenPose SDXL', kind: 'image' },
  { id: 'kobold-whisper-small-q5', label: 'Whisper Small Q5_1', kind: 'transcription' },
  { id: 'nomic-embed-text-v15-q8', label: 'Nomic Embed Text v1.5 Q8_0', kind: 'embedding' }
].map(Object.freeze));
export const managedMediaAssetIds = Object.freeze([...mediaBackendAssetIds, ...mediaModelAssets.map(model => model.id)]);
export function resolveManagedMediaAsset(id) {
  return mediaBackendAssetIds.includes(id) ? resolveMediaBackendAsset(id) : resolveMediaModelAsset(id);
}
