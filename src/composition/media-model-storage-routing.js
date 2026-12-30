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

// 既存の管理資産はその場で利用する。新しいモデルだけをモデル保存先へ導入する。
export function createMediaModelStorageRouting({ legacy, createModels, resolveDirectory }) {
  if (![legacy, legacy?.inspect, legacy?.partial, createModels, resolveDirectory].every(value => typeof value === 'function')) {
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
  async function locate(id, signal) {
    const target = current();
    const result = target && await target.inspect(id, { signal });
    if (result) return { installer: target, result };
    const previous = await legacy.inspect(id, { signal });
    if (previous) return { installer: legacy, result: previous };
    return null;
  }
  async function install(id, options = {}) {
    if (!modelIds.has(id)) return legacy(id, options);
    const target = await locate(id, options.signal);
    let destination = target?.installer ?? current();
    if (!target && options.resumeId && await legacy.partial(id, options) === options.resumeId) destination = legacy;
    if (!destination) throw Object.assign(new Error('Model storage directory is required.'), { code: 'MODEL_STORAGE_DIRECTORY_UNSET' });
    return destination(id, options);
  }
  install.inspect = async (id, options = {}) => {
    if (!modelIds.has(id)) return legacy.inspect(id, options);
    return (await locate(id, options.signal))?.result ?? null;
  };
  install.partial = async (id, options = {}) => {
    if (!modelIds.has(id)) return legacy.partial(id, options);
    return await current()?.partial(id, options) ?? await legacy.partial(id, options);
  };
  return Object.freeze(install);
}
