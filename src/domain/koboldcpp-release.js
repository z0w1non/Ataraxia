const assetsByTarget = Object.freeze({
  'win32:x64': Object.freeze({ cuda: 'koboldcpp.exe', nocuda: 'koboldcpp-nocuda.exe', oldpc: 'koboldcpp-oldpc.exe' }),
  'linux:x64': Object.freeze({ cuda: 'koboldcpp-linux-x64', nocuda: 'koboldcpp-linux-x64-nocuda', oldpc: 'koboldcpp-linux-x64-oldpc' }),
  'darwin:arm64': Object.freeze({ auto: 'koboldcpp-mac-arm64', cuda: 'koboldcpp-mac-arm64', nocuda: 'koboldcpp-mac-arm64', oldpc: 'koboldcpp-mac-arm64' }),
});
const sha256Pattern = /^sha256:([a-f\d]{64})$/iu;

export function isKoboldCppReleaseAssetName(name) {
  return typeof name === 'string' && Object.values(assetsByTarget).some(target => Object.values(target).includes(name));
}

export function resolveKoboldCppReleaseAsset(release, { platform, arch, build } = {}) {
  if (!release || typeof release !== 'object' || typeof release.tag_name !== 'string' || !release.tag_name.trim()
      || !Array.isArray(release.assets) || typeof platform !== 'string' || typeof arch !== 'string'
      || typeof build !== 'string') throw new TypeError('KoboldCpp release selection input is invalid.');
  const target = assetsByTarget[`${platform}:${arch}`];
  if (!target) throw new TypeError('No official KoboldCpp release binary is available for this platform and architecture.');
  const name = target[build];
  if (!name) throw new TypeError('The requested KoboldCpp build is not available for this platform.');
  const matches = release.assets.filter((asset) => asset && asset.name === name);
  if (matches.length !== 1) throw new TypeError('The official KoboldCpp release does not contain one unambiguous matching binary.');
  const asset = matches[0];
  let url;
  try { url = new URL(asset.browser_download_url); } catch { throw new TypeError('KoboldCpp release asset URL is invalid.'); }
  const checksum = typeof asset.digest === 'string' ? sha256Pattern.exec(asset.digest) : null;
  if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.username || url.password
      || !url.pathname.startsWith('/LostRuins/koboldcpp/releases/download/') || url.search || url.hash || !checksum) {
    throw new TypeError('KoboldCpp release asset must use an official HTTPS URL and published SHA-256 checksum.');
  }
  return Object.freeze({ name, url: url.href, sha256: checksum[1].toLowerCase(), tagName: release.tag_name });
}
