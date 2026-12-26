import { registerMediaModel, selectMediaModel, validateMediaModel } from '../domain/media-model-catalog.js';

// 保存先の操作と許可判定は構成側の Port に委ねる。
export function createMediaModelCatalogApplication({ store, files, authorize, now } = {}) {
  if (!store || ['read', 'save'].some(key => typeof store[key] !== 'function')
      || !files || ['inspect', 'copyVerified', 'removeOwned'].some(key => typeof files[key] !== 'function')
      || typeof authorize !== 'function' || typeof now !== 'function') throw new TypeError('Media catalog ports are required.');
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
    async list() {
      const { models } = await store.read();
      return models.map(validateMediaModel);
    },
    async select(request) {
      const { models } = await store.read();
      const available = [];
      for (const raw of models) {
        const model = validateMediaModel(raw), locations = [];
        for (const location of model.locations) {
          const observed = await files.inspect(location.ref);
          if (observed?.sha256 === model.sha256 && observed.bytes === model.bytes) locations.push({ ...location, owned: observed.owned === true });
        }
        available.push({ ...model, locations });
      }
      return selectMediaModel(available, request);
    },
    async register(metadata, ref) {
      await allowed('register', ref);
      const observed = await files.inspect(ref);
      if (!observed) throw new Error('Model file is unavailable.');
      return change(models => registerMediaModel(models, { ...metadata, sha256: observed.sha256, bytes: observed.bytes,
        locations: [{ ref: observed.ref, owned: observed.owned === true }] }));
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
        const model = models.find(item => item.id === id);
        if (!model) throw new Error('Model is unknown.');
        model.last_used = now();
        return { models };
      });
    },
    async unregister(id) {
      await allowed('unregister', { id });
      return change(models => {
        if (!models.some(item => item.id === id)) throw new Error('Model is unknown.');
        return { models: models.filter(item => item.id !== id) };
      });
    }
  });
}
