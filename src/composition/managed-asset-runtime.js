import { createManagedAssetInstallation, createManagedAssetCapacityGate } from '../application/managed-asset-installation.js';
import { createManagedAssetStorage } from '../platform/managed-asset-storage.js';
import { resolveManagedMediaAsset } from '../domain/media-backend-assets.js';

// カタログと許可判定は信頼済みの構成から渡す。画面入力を配布元として使わない。
export function createManagedAssetRuntime({ root, createParent, resolveAsset = resolveManagedMediaAsset, authorize, checkCapacity, fetchImpl, extract7z } = {}) {
  return createManagedAssetInstallation({ resolveAsset, authorize,
    executePhase: createManagedAssetCapacityGate({ checkCapacity }),
    storage: createManagedAssetStorage({ root, createParent, fetchImpl, extract7z }) });
}
