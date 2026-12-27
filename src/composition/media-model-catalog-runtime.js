import { createMediaModelCatalogApplication } from '../application/media-model-catalog-application.js';
import { createMediaModelCatalogStore, createMediaModelFileStorage } from '../platform/media-model-catalog-storage.js';
import { curatedMediaModels } from '../domain/curated-media-models.js';

export function createMediaModelCatalogRuntime({ directory, managedDirectory, managedDirectories = [], authorize, resolveCuratedLocation,
  now = () => new Date().toISOString() } = {}) {
  return createMediaModelCatalogApplication({
    store: createMediaModelCatalogStore({ directory }),
    files: createMediaModelFileStorage({ managedDirectory, managedDirectories }), authorize, now, curatedModels: curatedMediaModels(), resolveCuratedLocation
  });
}
