import { mediaModelAssets, resolveMediaModelAsset } from '../domain/media-backend-assets.js';
import { modelStorageSegments } from '../domain/model-storage-layout.js';

// 共通の探索先にある取得済みモデルを、用途の異なる一覧へ混入させない。
export function filterManagedModelInventory(entries, kind, modelsDirectory, pathApi) {
  if (!modelsDirectory) return entries;
  const root = modelsDirectory;
  const kinds = new Map(mediaModelAssets.map(model => [resolveMediaModelAsset(model.id).entry.toLowerCase(), model.kind]));
  return entries.filter(entry => {
    const relative = pathApi.relative(root, entry.path);
    if (!relative || relative === '..' || relative.startsWith('..' + pathApi.sep) || pathApi.isAbsolute(relative)) return true;
    const managed = relative.split(pathApi.sep).includes('.ataraxia-managed');
    if (!managed) {
      // 標準配置の用途が明確なファイルを別用途の候補へ混ぜない。
      const parts = relative.split(pathApi.sep).map(part => part.toLowerCase());
      const storageKind = Object.entries(modelStorageSegments).find(([, segments]) =>
        segments.every((segment, index) => parts[index] === segment.toLowerCase()))?.[0];
      return !storageKind || storageKind === kind;
    }
    const modelKind = kinds.get(pathApi.basename(entry.path).toLowerCase());
    return modelKind === undefined || modelKind === kind;
  });
}

export function createMediaModelStorageRouting({ assets, createModels, resolveDirectory, resolveModelDirectory, inspectPublicModel }) {
  if (![assets, assets?.inspect, assets?.partial, createModels, resolveDirectory, resolveModelDirectory, inspectPublicModel].every(value => typeof value === 'function')) {
    throw new TypeError('Media storage routing ports are required.');
  }
  const modelIds = new Set(mediaModelAssets.map(model => model.id));
  const models = new Map();
  function current(id) {
    const root = resolveDirectory();
    if (!root) return null;
    const directory = resolveModelDirectory(root, id);
    if (!models.has(directory)) models.set(directory, createModels(directory));
    return models.get(directory);
  }
  async function publicModel(id, options) {
    const root = resolveDirectory();
    return root ? inspectPublicModel(id, resolveModelDirectory(root, id), options) : null;
  }
  async function install(id, options = {}) {
    if (!modelIds.has(id)) return assets(id, options);
    const destination = current(id);
    if (!destination) throw Object.assign(new Error('Model storage directory is required.'), { code: 'MODEL_STORAGE_DIRECTORY_UNSET' });
    if (options.repair) return destination(id, options);
    return await destination.inspect(id, options) ?? await publicModel(id, options) ?? destination(id, options);
  }
  install.inspect = async (id, options = {}) => {
    if (!modelIds.has(id)) return assets.inspect(id, options);
    return await current(id)?.inspect(id, options) ?? await publicModel(id, options);
  };
  install.reconcile = async (id, options = {}) => {
    if (!modelIds.has(id)) return assets.reconcile?.(id, options) ?? null;
    return await current(id)?.reconcile?.(id, options) ?? await publicModel(id, options);
  };
  install.partial = async (id, options = {}) => {
    if (!modelIds.has(id)) return assets.partial(id, options);
    return await current(id)?.partial(id, options) ?? null;
  };
  return Object.freeze(install);
}
