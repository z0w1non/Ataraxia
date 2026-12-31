import { parseTextModelSource, recommendTextModels } from '../domain/text-model-acquisition.js';

export function createTextModelAcquisition({ inspect, download, getDirectory, checkSpace, observeResources,
  catalog = [], now = Date.now, createId, recovery, onRecoveredInstalled, isInstalled } = {}) {
  if (![inspect, download, getDirectory, checkSpace, observeResources, now, createId].every(port => typeof port === 'function')) {
    throw new TypeError('Text model acquisition ports are required.');
  }
  const previews = new Map();
  const active = new Set();
  const identityOf = ({ model, directory }) => JSON.stringify([model.url, model.sha256, model.bytes, directory]);
  async function perform(entry, { allowUnverified = false, onProgress = () => {}, onInstalled = null, restoring = false } = {}) {
    const controller = new AbortController();
    active.add(controller);
    const execute = async signal => {
      if (!await isInstalled?.(entry.model, entry.directory)
          && !await checkSpace(entry.directory, entry.model.bytes * 2)) throw new Error('モデル保存先の空き容量が不足しています。');
      signal.throwIfAborted();
      const result = await download(entry.model, entry.directory, { signal, onProgress, validateGguf: true, allowUnverified });
      signal.throwIfAborted();
      if (onInstalled) await onInstalled({ directory: entry.directory, file: entry.model.file });
      return result;
    };
    try {
      if (!recovery || !entry.model.sha256) return await execute(controller.signal);
      return await recovery.run({ key: 'text:' + entry.model.sha256, kind: 'text', identity: identityOf(entry),
        origin: 'https://huggingface.co', payload: { repository: entry.model.repository, file: entry.model.file,
          sha256: entry.model.sha256, select: Boolean(onInstalled) } }, execute, { signal: controller.signal });
    } finally { active.delete(controller); }
  }
  recovery?.register('text', async record => {
    const { repository, file, sha256, select } = record.payload ?? {};
    if (!/^[a-f0-9]{64}$/u.test(sha256 ?? '') || record.key !== 'text:' + sha256) throw new Error('Invalid text recovery.');
    const model = catalog.find(item => item.repository === repository && item.file === file && item.sha256 === sha256)
      ?? await inspect(repository, file);
    const entry = { model, directory: getDirectory() };
    if (identityOf(entry) !== record.identity || model.sha256 !== sha256 || (select && !onRecoveredInstalled)) {
      throw new Error('Text model identity or destination changed.');
    }
    return perform(entry, { onInstalled: select ? onRecoveredInstalled : null, restoring: true });
  });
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
    acquireCatalog: async (index, select = false) => {
      if (!Number.isSafeInteger(index) || !catalog[index] || !catalog[index].sha256 || (select && !onRecoveredInstalled)) {
        throw new Error('Invalid setup model.');
      }
      return perform({ model: catalog[index], directory: getDirectory() }, { onInstalled: select ? onRecoveredInstalled : null });
    },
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
      if (!entry || entry.expires <= now() || active.size || getDirectory() !== entry.directory
          || (!entry.model.sha256 && allowUnverified !== true)) throw new Error('取得確認が無効です。');
      const result = await perform(entry, { allowUnverified, onProgress, onInstalled });
      previews.delete(id);
      return result;
    },
    cancel() { for (const controller of active) controller.abort(); },
  });
}
