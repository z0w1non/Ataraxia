const hosts = Object.freeze(['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com', 'github-releases.githubusercontent.com']);

export function createLlamaCppReleaseAsset({ tag, build, bytes, sha256 } = {}) {
  if (!/^b\d{1,9}$/u.test(tag ?? '') || !['cpu', 'vulkan'].includes(build)
      || !Number.isSafeInteger(bytes) || bytes < 1 || bytes > 1_073_741_824
      || !/^[a-f\d]{64}$/u.test(sha256 ?? '')) throw new TypeError('Invalid llama.cpp release metadata.');
  const name = `llama-${tag}-bin-win-${build}-x64.zip`;
  return Object.freeze({ id: `llama-cpp-${build}`, version: tag, format: 'zip-inventory', bytes,
    expandedBytes: Math.min(8 * 1024 ** 3, Math.max(64 * 1024 ** 2, bytes * 8)), sha256,
    magic: '504b0304', requiredFiles: ['llama-server.exe'], platforms: ['win32'], architectures: ['x64'],
    license: 'MIT', hosts, url: `https://github.com/ggml-org/llama.cpp/releases/download/${tag}/${name}` });
}

export function selectLlamaCppRelease(releases, build) {
  if (!Array.isArray(releases) || !['cpu', 'vulkan'].includes(build)) throw new TypeError('Invalid llama.cpp release selection.');
  for (const release of releases) {
    if (release?.draft || !/^b\d{1,9}$/u.test(release?.tag_name ?? '') || !Array.isArray(release.assets)) continue;
    const name = `llama-${release.tag_name}-bin-win-${build}-x64.zip`;
    const matches = release.assets.filter(asset => asset?.name === name);
    if (!matches.length) continue;
    if (matches.length !== 1 || !/^sha256:[a-f\d]{64}$/iu.test(matches[0].digest ?? '')) throw new TypeError('Missing or ambiguous llama.cpp checksum.');
    const asset = createLlamaCppReleaseAsset({ tag: release.tag_name, build, bytes: matches[0].size,
      sha256: matches[0].digest.slice(7).toLowerCase() });
    if (matches[0].browser_download_url !== asset.url) throw new TypeError('Invalid llama.cpp release URL.');
    return asset;
  }
  throw new Error('Official llama.cpp Windows release was not found.');
}
