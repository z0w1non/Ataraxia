import { parseTextModelSource, recommendTextModels } from '../domain/text-model-acquisition.js';

export function createTextModelAcquisition({ inspect, download, getDirectory, checkSpace, observeResources,
  catalog = [], now = Date.now, createId } = {}) {
  if (![inspect, download, getDirectory, checkSpace, observeResources, now, createId].every(port => typeof port === 'function')) {
    throw new TypeError('Text model acquisition ports are required.');
  }
  const previews = new Map();
  let active = null;
  function remember(model) {
    const directory = getDirectory();
    if (typeof directory !== 'string' || !directory) throw new Error('モデル保存先がありません。');
    const id = createId();
    for (const [key, value] of previews) if (now() >= value.expires) previews.delete(key);
    if (previews.size >= 16) previews.delete(previews.keys().next().value);
    previews.set(id, { model, directory, expires: now() + 600000 });
    return { id, ...model, directory };
  }
  return Object.freeze({
    list: () => structuredClone(catalog),
    async preview(repository, file) {
      const source = parseTextModelSource(repository, file);
      return remember(await inspect(source.repository, source.file));
    },
    previewCatalog(index) {
      if (!Number.isSafeInteger(index) || !catalog[index]) throw new Error('モデル候補がありません。');
      return remember(catalog[index]);
    },
    link(id, kind) {
      const entry = previews.get(id);
      if (!entry || entry.expires <= now() || !['page', 'license', 'base'].includes(kind)) throw new Error('確認情報が無効です。');
      if (kind === 'base') {
        if (typeof entry.model.base !== 'string' || !/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/u.test(entry.model.base)
            || entry.model.base.includes('..')) throw new Error('派生元が不明です。');
        return 'https://huggingface.co/' + entry.model.base;
      }
      return kind === 'page' ? entry.model.pageUrl : entry.model.licenseUrl;
    },
    async recommend(options) {
      const resources = await observeResources();
      const evaluate = (freeVram, gpuFamily) => recommendTextModels(catalog, { ...options, freeVram,
        freeRam: resources.freeRam, gpuFamily });
      return { resources, results: evaluate(resources.freeVram, resources.gpuFamily),
        byGpuFamily: Object.fromEntries((resources.gpus ?? []).map(gpu => [gpu.family, evaluate(gpu.freeVram, gpu.family)])) };
    },
    async install(id, { allowUnverified = false, onProgress = () => {}, onInstalled = null } = {}) {
      const entry = previews.get(id);
      if (!entry || entry.expires <= now() || active || getDirectory() !== entry.directory
          || (!entry.model.sha256 && allowUnverified !== true)) throw new Error('取得確認が無効です。');
      const controller = new AbortController();
      active = controller;
      try {
        if (!await checkSpace(entry.directory, entry.model.bytes * 2)) throw new Error('モデル保存先の空き容量が不足しています。');
        controller.signal.throwIfAborted();
        const result = await download(entry.model, entry.directory, { signal: controller.signal, onProgress,
          validateGguf: true, allowUnverified });
        controller.signal.throwIfAborted();
        if (onInstalled) await onInstalled({ directory: entry.directory, file: entry.model.file });
        previews.delete(id);
        return result;
      } finally { if (active === controller) active = null; }
    },
    cancel() { active?.abort(); },
  });
}
