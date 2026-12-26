// 公式リリースのメタデータに掲載された SHA-256 と取得量を固定する。
const comfyNvidia = Object.freeze({
  id: 'comfyui-nvidia', version: '0.50.0', format: '7z',
  url: 'https://github.com/Comfy-Org/ComfyUI/releases/download/v0.50.0/ComfyUI_windows_portable_nvidia.7z',
  hosts: Object.freeze(['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com', 'github-releases.githubusercontent.com']),
  sha256: 'ee186ed7678eba4ce4afde6c1d4c0ff8eff708043fa7bf926c2bdb28e7b59f1d',
  bytes: 1970315900,
  // 展開上限は容量予約の保守的な設定値。実測サイズは展開前の一覧で検査する。
  expandedBytes: 32 * 1024 ** 3, platforms: Object.freeze(['win32']), architectures: Object.freeze(['x64']),
  license: 'GPL-3.0 と同梱依存の各ライセンス',
  licenseUrl: 'https://github.com/Comfy-Org/ComfyUI/blob/v0.50.0/LICENSE',
  releaseUrl: 'https://github.com/Comfy-Org/ComfyUI/releases/tag/v0.50.0',
  requiredFiles: Object.freeze(['ComfyUI_windows_portable/python_embeded/python.exe',
    'ComfyUI_windows_portable/ComfyUI/main.py'])
});

export function resolveMediaBackendAsset(id) {
  if (id !== comfyNvidia.id) throw new TypeError('Unknown media backend asset.');
  return structuredClone(comfyNvidia);
}
