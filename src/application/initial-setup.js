import { planSetupAssets, setupFeatures, setupCompanionAssets, describeSetupAsset } from '../domain/initial-setup-plan.js';
import { requiredSetupLibraries, requiredSetupModelIndex } from '../domain/required-setup-items.js';
import { curatedTextModels } from '../domain/curated-text-models.js';
import { resolveManagedMediaAsset } from '../domain/media-backend-assets.js';

// 同じ配布元は一件ずつ、全体は最大三件まで進める。
export async function runSetupAssetQueue(ids, action, { signal, originOf = id => new URL(resolveManagedMediaAsset(id).url).origin } = {}) {
  const pending = [...new Set(ids)].map(id => ({ id, origin: originOf(id) }));
  const origins = new Set();
  const running = new Set();
  try { while (pending.length || running.size) {
    signal?.throwIfAborted();
    while (running.size < 3) {
      const index = pending.findIndex(item => !origins.has(item.origin));
      if (index < 0) break;
      const [{ id, origin }] = pending.splice(index, 1);
      origins.add(origin);
      const task = Promise.resolve().then(() => action(id)).finally(() => {
        origins.delete(origin); running.delete(task);
      });
      running.add(task);
    }
    if (running.size) await Promise.race(running);
  } } finally { await Promise.allSettled(running); }
}

// 表示順の先頭を代表とし、既存の有効な設定は保持する。
export async function runSetupSelection({ libraries, models, assets, configureLibrary, configureModel, startBackend }, ports, options = {}) {
  const { signal, onStep = () => {}, onJob = () => {} } = options;
  const step = async (name, action) => {
    signal?.throwIfAborted(); onStep(name);
    const result = await action(); signal?.throwIfAborted(); return result;
  };
  if (!Array.isArray(libraries) || libraries.some(l => !['llama-cpp', 'koboldcpp'].includes(l.backend))
      || !Array.isArray(models) || models.some(m => !(typeof m.path === 'string' && m.path.length)
        && !(Number.isSafeInteger(m.index) && m.index >= 0)) || !Array.isArray(assets)
      || (startBackend && !(configureLibrary && configureModel && libraries.length && models.length))) {
    throw new TypeError('Invalid setup selection.');
  }
  const requiredIndex = requiredSetupModelIndex(curatedTextModels);
  libraries = [...requiredSetupLibraries, ...libraries.filter(l => !requiredSetupLibraries.some(r => r.backend === l.backend))];
  models = [models.find(m => m.index === requiredIndex) ?? { index: requiredIndex },
    ...models.filter(m => m.index !== requiredIndex)];
  const failures = [];
  const attempt = async (kind, id, action) => {
    try { await action(); return true; }
    catch (error) { signal?.throwIfAborted(); failures.push({ kind, id, code: error?.code }); return false; }
  };
  const readyLibraries = new Set();
  const jobs = new Map();
  const addJob = (key, origin, action) => jobs.set(key, { origin, action });
  for (const library of libraries) {
    addJob('library:' + library.backend, 'https://github.com', async () => {
      const ok = await attempt('library', library.backend, async () => {
      const status = await step('backend-check', () => ports.inspectBackend(library.backend));
      if (!status.installed) await step('backend-install', () => ports.installBackend(library.backend));
      });
      if (ok) readyLibraries.add(library.backend);
      return ok;
    });
  }
  for (const [index, model] of models.entries()) {
    addJob('model:' + index, 'https://huggingface.co', () => attempt('model', model.index ?? model.path, () => step('text-model:' + index, async () => {
      const select = configureModel && index === 0;
      if (model.path) return select ? ports.selectText(model.path) : undefined;
      const preview = await ports.previewText(model.index);
      if (!preview.sha256) throw new Error('A verified model is required.');
      signal?.throwIfAborted();
      return ports.acquireText(preview.id, select, model);
    })));
  }
  for (const id of assets) addJob('asset:' + id, new URL(resolveManagedMediaAsset(id).url).origin,
    () => attempt('asset', id, () => runInitialSetup({ mode: 'features', assets: [id] }, ports, options)));
  await runSetupAssetQueue([...jobs.keys()], async key => {
    onJob(key, 'running');
    try { const ok = await jobs.get(key).action(); onJob(key, ok ? 'complete' : 'failed'); }
    catch (error) { onJob(key, 'failed'); throw error; }
  },
    { signal, originOf: key => jobs.get(key).origin });
  if (configureLibrary && libraries.length && readyLibraries.has(libraries[0].backend)) {
    await attempt('library', libraries[0].backend, () => step('backend-select', () => ports.selectBackend(libraries[0].backend, libraries[0].id)));
  }
  if (startBackend && !failures.length) await attempt('library', libraries[0].backend, () => step('backend-start', () => ports.startBackend(libraries[0].backend)));
  return failures;
}

// 操作開始後は各資産の既存の取得・検証経路を使用する。
export async function runInitialSetup({ mode = 'setup', backend, profileId, modelIndex, modelPath, assets, startBackend = false }, ports, { signal, onStep = () => {} } = {}) {
  const knownAssets = new Set(planSetupAssets(setupFeatures.map(feature => feature.id)).map(item => item.id));
  const validBackend = ['llama-cpp', 'koboldcpp'].includes(backend)
    && (profileId === undefined || (typeof profileId === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(profileId)));
  const validModel = (Number.isSafeInteger(modelIndex) && modelIndex >= 0 && modelPath === undefined)
    || (typeof modelPath === 'string' && modelPath.length > 0 && modelIndex === undefined);
  const hasBackend = backend !== undefined || profileId !== undefined;
  const hasModel = modelIndex !== undefined || modelPath !== undefined;
  if (!['setup', 'features', 'items'].includes(mode)
      || (mode === 'items' && ((hasBackend && !validBackend) || (hasModel && !validModel)
        || (startBackend && !(hasBackend && hasModel)) || (!hasBackend && !hasModel && !assets?.length)))
      || (mode === 'setup' && (!['llama-cpp', 'koboldcpp'].includes(backend)
      || (profileId !== undefined && (typeof profileId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(profileId)))
      || !((Number.isSafeInteger(modelIndex) && modelIndex >= 0 && modelPath === undefined)
        || (typeof modelPath === 'string' && modelPath.length > 0 && modelIndex === undefined))))
      || (mode === 'features' && (startBackend || !assets?.length))
      || !Array.isArray(assets) || assets.some(id => !knownAssets.has(id))
      || new Set(assets).size !== assets.length) throw new TypeError('Invalid setup plan.');
  const step = async (name, action) => {
    signal?.throwIfAborted();
    onStep(name);
    const result = await action();
    signal?.throwIfAborted();
    return result;
  };
  const observations = new Map();
  for (const id of assets) {
    const status = await step('asset:' + id, () => ports.inspectAsset(id));
    if (status.busy) throw Object.assign(new Error('An asset operation is in progress.'), { code: 'ASSET_BUSY' });
    if (['repair', 'unknown'].includes(describeSetupAsset(id, status))) {
      throw Object.assign(new Error('Asset requires a separate inspection or repair.'), {
        code: status.needsRepair ? 'ASSET_INTEGRITY_FAILED' : 'ASSET_STATUS_UNAVAILABLE'
      });
    }
    observations.set(id, status);
  }
  if (mode === 'setup' || (mode === 'items' && hasBackend)) {
    const status = await step('backend-check', () => ports.inspectBackend(backend));
    if (!status.installed) await step('backend-install', () => ports.installBackend(backend));
  }
  if (mode === 'setup' || (mode === 'items' && hasModel)) {
    await step('text-model', async () => {
      if (modelPath) return ports.selectText(modelPath);
      const preview = await ports.previewText(modelIndex);
      if (!preview.sha256) throw new Error('A verified model is required.');
      signal?.throwIfAborted();
      await ports.installText(preview.id);
    });
  }
  if (mode === 'setup' || (mode === 'items' && hasBackend)) {
    await step('backend-select', () => ports.selectBackend(backend, profileId));
  }
  for (const id of assets) {
    await step('asset:' + id, async () => {
      const status = observations.get(id);
      signal?.throwIfAborted();
      if (!status.installed) {
        const result = await ports.installAsset(id, status.resumeId ?? undefined);
        if (!result.ok) throw Object.assign(new Error('Asset installation did not complete.'), { code: result.code });
      }
      if (setupCompanionAssets.includes(id) && (mode === 'setup' || status.registered !== true)) {
        await ports.registerAsset(id, mode === 'setup' && backend === 'koboldcpp' ? 'setup' : 'features');
      }
    });
  }
  if ((mode === 'setup' || mode === 'items') && startBackend) await step('backend-start', () => ports.startBackend(backend));
  return true;
}
