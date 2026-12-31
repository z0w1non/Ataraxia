import { registerMediaModel, selectMediaModel, validateMediaModel, validateImageComponents } from '../domain/media-model-catalog.js';

// 保存先の操作と許可判定は構成側の Port に委ねる。
export function createMediaModelCatalogApplication({ store, files, authorize, now, curatedModels = [],
  resolveCuratedLocation = async () => null } = {}) {
  if (!store || ['read', 'save'].some(key => typeof store[key] !== 'function')
      || !files || ['inspect', 'copyVerified', 'removeOwned'].some(key => typeof files[key] !== 'function')
      || typeof authorize !== 'function' || typeof now !== 'function' || typeof resolveCuratedLocation !== 'function'
      || !Array.isArray(curatedModels)) throw new TypeError('Media catalog ports are required.');
  const curated = curatedModels.map(validateMediaModel);
  const isCurated = id => curated.some(model => model.id === id);
  function combined(models) {
    const stored = models.map(validateMediaModel);
    const trusted = curated.map(model => {
      const entry = stored.find(item => item.id === model.id);
      if (entry && entry.sha256 !== model.sha256) throw new Error('Conflicting curated model ID.');
      return { ...structuredClone(model), locations: entry?.locations ?? [], ...(entry?.measurements ? { measurements: entry.measurements } : {}),
        ...(entry?.last_used ? { last_used: entry.last_used } : {}) };
    });
    return [...stored.filter(model => !isCurated(model.id)), ...trusted];
  }
  async function allowed(action, target) {
    if (await authorize(action, target) !== true) throw Object.assign(new Error('Catalog approval required.'), { code: 'CATALOG_APPROVAL_REQUIRED' });
  }
  async function change(update) {
    const current = await store.read();
    const next = await update(structuredClone(current.models));
    await store.save(next.models, current.revision);
    return next;
  }
  return Object.freeze({
    async setImageComponents(id, input) {
      const components = validateImageComponents(input);
      await allowed('configure', { id });
      return change(models => {
        const available = combined(models), model = models.find(item => item.id === id);
        if (!model?.capabilities.includes('image-diffusion') || isCurated(id)) throw new Error('Image diffusion model is unknown.');
        const has = (componentId, capability) => available.some(item => item.id === componentId
          && item.backend === model.backend && item.capabilities.includes(capability));
        if (!components.encoderIds.every(componentId => has(componentId, 'media-encoder'))
            || !has(components.vaeId, 'media-vae')) throw new Error('Incompatible image components.');
        model.imageComponents = components;
        return { models };
      });
    },
    async list() {
      const { models } = await store.read();
      return combined(models);
    },
    async select(request) {
      const { models } = await store.read();
      const available = [];
      for (const raw of models) {
        const model = validateMediaModel(raw), locations = [];
        const relevant = model.capabilities.includes(request.capability) && model.platforms.includes(request.platform)
          && request.backends.includes(model.backend) && (request.modelId === undefined || model.id === request.modelId);
        // 選択に参加しないモデルの大容量ファイルは読み込まない。
        for (const location of relevant ? model.locations : []) {
          const observed = await files.inspect(location.ref);
          if (observed?.sha256 === model.sha256 && observed.bytes === model.bytes) locations.push({ ...location, owned: observed.owned === true });
        }
        available.push({ ...model, locations });
      }
      const selection = selectMediaModel(combined(available), request);
      if (selection.model?.source_asset_id && isCurated(selection.model.id) && selection.requiresAcquisition) {
        const location = await resolveCuratedLocation(selection.model.source_asset_id);
        if (location) {
          selection.model.locations = [{ ref: location, owned: false }];
          selection.requiresAcquisition = false;
        }
      }
      return selection;
    },
    async register(metadata, ref) {
      if (isCurated(metadata?.id)) throw new Error('Curated model ID is reserved.');
      await allowed('register', ref);
      const observed = await files.inspect(ref);
      if (!observed) throw new Error('Model file is unavailable.');
      const known = curated.find(model => model.sha256 === observed.sha256 && model.bytes === observed.bytes);
      if (known) return change(models => {
        let entry = models.find(model => model.id === known.id);
        if (!entry) { entry = structuredClone(known); models.push(entry); }
        if (!entry.locations.some(location => location.ref === observed.ref)) {
          entry.locations.push({ ref: observed.ref, owned: observed.owned === true });
        }
        return { models, id: known.id, duplicate: true };
      });
      return change(models => registerMediaModel(models, { ...metadata, sha256: observed.sha256, bytes: observed.bytes,
        locations: [{ ref: observed.ref, owned: observed.owned === true }] }));
    },
    async recordMeasurement(id, measurement) {
      await allowed('measure', { id });
      return change(models => {
        let model = models.find(item => item.id === id);
        if (!model && isCurated(id)) { model = structuredClone(curated.find(item => item.id === id)); models.push(model); }
        if (!model) throw new Error('Model is unknown.');
        const next = { ...model, measurements: [...(model.measurements ?? []), measurement].slice(-100) };
        Object.assign(model, validateMediaModel(next));
        return { models };
      });
    },
    async removeLocation(id, ref, { deleteFile = false } = {}) {
      await allowed(deleteFile ? 'delete' : 'unregister', { id, ref });
      let owned = false;
      const result = await change(models => {
        const model = models.find(item => item.id === id);
        const location = model?.locations.find(item => item.ref === ref);
        if (!location) throw new Error('Model location is unknown.');
        owned = location.owned;
        if (deleteFile && !owned) throw new Error('External model files cannot be deleted.');
        model.locations = model.locations.filter(item => item.ref !== ref);
        return { models };
      });
      // 保存競合時はファイル削除に進まない。削除 Port も所有権を再検証する。
      if (deleteFile && owned) await files.removeOwned(ref);
      return result;
    },
    async copyLocation(id, ref, destination) {
      await allowed('copy', { id, ref, destination });
      const current = await store.read();
      const model = current.models.find(item => item.id === id);
      if (!model?.locations.some(item => item.ref === ref)) throw new Error('Model location is unknown.');
      const copied = await files.copyVerified(ref, destination, { sha256: model.sha256, bytes: model.bytes });
      if (!copied?.owned || copied.ref !== destination) throw new Error('Copied location is invalid.');
      try {
        if (!model.locations.some(item => item.ref === copied.ref)) model.locations.push(copied);
        await store.save(current.models, current.revision);
      } catch (error) { await files.removeOwned(copied.ref); throw error; }
      return copied;
    },
    async moveLocation(id, ref, destination) {
      await allowed('move', { id, ref, destination });
      const current = await store.read(), model = current.models.find(item => item.id === id);
      const location = model?.locations.find(item => item.ref === ref);
      if (!location?.owned || model.locations.some(item => item.ref === destination)) throw new Error('Only owned locations can be moved.');
      const copied = await files.copyVerified(ref, destination, { sha256: model.sha256, bytes: model.bytes });
      if (!copied?.owned || copied.ref !== destination) throw new Error('Copied location is invalid.');
      try {
        model.locations = model.locations.map(item => item.ref === ref ? copied : item);
        await store.save(current.models, current.revision);
      } catch (error) { await files.removeOwned(copied.ref); throw error; }
      // 旧ファイルの削除失敗時も新しい検証済みファイルを保持する。
      try { await files.removeOwned(ref); return { location: copied, sourceRemoved: true }; }
      catch { return { location: copied, sourceRemoved: false }; }
    },
    async markUsed(id) {
      await allowed('use', { id });
      return change(models => {
        let model = models.find(item => item.id === id);
        if (!model && isCurated(id)) {
          model = structuredClone(curated.find(item => item.id === id));
          models.push(model);
        }
        if (!model) throw new Error('Model is unknown.');
        model.last_used = now();
        return { models };
      });
    },
    async unregister(id) {
      if (isCurated(id)) throw new Error('Curated models cannot be unregistered.');
      await allowed('unregister', { id });
      return change(models => {
        if (!models.some(item => item.id === id)) throw new Error('Model is unknown.');
        return { models: models.filter(item => item.id !== id) };
      });
    }
  });
}
