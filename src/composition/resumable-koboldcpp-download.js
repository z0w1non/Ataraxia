import { createManagedAssetRuntime } from './managed-asset-runtime.js';
import { isKoboldCppReleaseAssetName } from '../domain/koboldcpp-release.js';
import { placeVerifiedKoboldCpp } from '../platform/koboldcpp-download-port.js';

// 公式メタデータで固定した配布物を管理ステージで検証してから実行先へ配置する。
export function createResumableKoboldCppDownload({ root, checkCapacity, serializeExtraction, fetchImpl, pathApi }) {
  return async (asset, destination, { signal } = {}) => {
    if (!isKoboldCppReleaseAssetName(asset.name) || !Number.isSafeInteger(asset.bytes) || asset.bytes < 4) {
      throw new Error('KoboldCpp release size is unavailable.');
    }
    const descriptor = { id: 'koboldcpp-binary', version: asset.tagName, format: 'file',
      bytes: asset.bytes, expandedBytes: asset.bytes, sha256: asset.sha256, url: asset.url,
      magic: process.platform === 'win32' ? '4d5a' : process.platform === 'linux' ? '7f454c46' : 'cffaedfe',
      platforms: [process.platform], architectures: [process.arch], entry: asset.name,
      license: 'KoboldCpp', hosts: ['github.com', 'release-assets.githubusercontent.com',
        'objects.githubusercontent.com', 'github-releases.githubusercontent.com'] };
    const installer = createManagedAssetRuntime({ root, createParent: true, checkCapacity, serializeExtraction, fetchImpl,
      resolveAsset: id => id === descriptor.id ? descriptor : null, authorize: async () => true });
    const resumeId = await installer.partial(descriptor.id, { signal }) ?? undefined;
    const installed = await installer.inspect(descriptor.id, { signal })
      ?? await installer(descriptor.id, { signal, resumeId, keepPartial: true });
    const directory = pathApi.resolve(destination);
    const capacity = await checkCapacity({ phase: 'acquisition', paths: { destination: directory, temporary: directory },
      requirements: { ram_bytes: 0, vram_bytes: 0, storage_bytes: asset.bytes, temporary_bytes: 0 } }, { signal });
    if (capacity.status !== 'available') throw Object.assign(new Error('KoboldCpp destination capacity is unavailable.'), {
      code: 'MEDIA_CAPACITY_UNAVAILABLE',
    });
    return placeVerifiedKoboldCpp({ source: pathApi.join(installed.directory, asset.name), directory, asset, pathApi, signal });
  };
}
