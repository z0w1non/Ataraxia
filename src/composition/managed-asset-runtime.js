import { createManagedAssetInstallation, createManagedAssetCapacityGate } from '../application/managed-asset-installation.js';
import { createManagedAssetStorage } from '../platform/managed-asset-storage.js';
import { resolveManagedMediaAsset } from '../domain/media-backend-assets.js';

export function createSerializedAssetExtraction() {
  let tail = Promise.resolve();
  return (gate, request, options) => {
    if (request.phase !== 'extraction') return gate(request, options);
    const result = tail.then(() => gate(request, options));
    tail = result.catch(() => {});
    return result;
  };
}

// カタログと許可判定は信頼済みの構成から渡す。画面入力を配布元として使わない。
export function createManagedAssetRuntime({ root, createParent, resolveAsset = resolveManagedMediaAsset, authorize, checkCapacity, fetchImpl, extract7z, serializeExtraction = createSerializedAssetExtraction() } = {}) {
  const gate = createManagedAssetCapacityGate({ checkCapacity });
  return createManagedAssetInstallation({ resolveAsset, authorize,
    executePhase: (request, options) => serializeExtraction(gate, request, options),
    storage: createManagedAssetStorage({ root, createParent, fetchImpl, extract7z }) });
}
