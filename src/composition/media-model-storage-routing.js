import { mediaModelAssets, resolveMediaModelAsset } from '../domain/media-backend-assets.js';

// 共通の探索先にある取得済みモデルを、用途の異なる一覧へ混入させない。
export function filterManagedModelInventory(entries, kind, modelsDirectory, pathApi) {
  if (!modelsDirectory) return entries;
  const root = pathApi.join(modelsDirectory, 'ataraxia-managed-media');
  const kinds = new Map(mediaModelAssets.map(model => [resolveMediaModelAsset(model.id).entry.toLowerCase(), model.kind]));
  return entries.filter(entry => {
    const relative = pathApi.relative(root, entry.path);
    if (!relative || relative === '..' || relative.startsWith('..' + pathApi.sep) || pathApi.isAbsolute(relative)) return true;
    const modelKind = kinds.get(pathApi.basename(entry.path).toLowerCase());
    return modelKind === undefined || modelKind === kind;
  });
}

export function createMediaModelStorageRouting({ assets, createModels, resolveDirectory }) {
  if (![assets, assets?.inspect, assets?.partial, createModels, resolveDirectory].every(value => typeof value === 'function')) {
    throw new TypeError('Media storage routing ports are required.');
  }
  const modelIds = new Set(mediaModelAssets.map(model => model.id));
  let directory, models;
  function current() {
    const next = resolveDirectory();
    if (!next) return null;
    if (next !== directory) { models = createModels(next); directory = next; }
    return models;
  }
  async function install(id, options = {}) {
    if (!modelIds.has(id)) return assets(id, options);
    const destination = current();
    if (!destination) throw Object.assign(new Error('Model storage directory is required.'), { code: 'MODEL_STORAGE_DIRECTORY_UNSET' });
    return destination(id, options);
  }
  install.inspect = async (id, options = {}) => {
    if (!modelIds.has(id)) return assets.inspect(id, options);
    return await current()?.inspect(id, options) ?? null;
  };
  install.reconcile = async (id, options = {}) => {
    if (!modelIds.has(id)) return assets.reconcile?.(id, options) ?? null;
    return await current()?.reconcile(id, options) ?? null;
  };
  install.partial = async (id, options = {}) => {
    if (!modelIds.has(id)) return assets.partial(id, options);
    return await current()?.partial(id, options) ?? null;
  };
  return Object.freeze(install);
}
