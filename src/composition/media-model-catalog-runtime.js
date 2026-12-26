import { createMediaModelCatalogApplication } from '../application/media-model-catalog-application.js';
import { createMediaModelCatalogStore, createMediaModelFileStorage } from '../platform/media-model-catalog-storage.js';

export function createMediaModelCatalogRuntime({ directory, managedDirectory, authorize, now = () => new Date().toISOString() } = {}) {
  return createMediaModelCatalogApplication({
    store: createMediaModelCatalogStore({ directory }),
    files: createMediaModelFileStorage({ managedDirectory }), authorize, now
  });
}
