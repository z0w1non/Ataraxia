export function createGuiBackgroundApplication({ store, getSettings, saveSettings, selectFiles, selectFolder, makeThumbnail = (url) => url }) {
  let writes = Promise.resolve();
  const run = (operation) => {
    const result = writes.then(operation);
    writes = result.catch(() => {});
    return result;
  };
  async function state(settings = getSettings()) {
    const folders = Array.isArray(settings.folders) ? settings.folders : [];
    const images = await store.list(folders);
    let selected = images.some((image) => image.id === settings.image) ? settings.image : '';
    let dataUrl = '';
    if (selected) {
      try { dataUrl = await store.readImage(selected, folders); }
      catch { selected = ''; }
    }
    return { images, selected, folders: folders.map((path) => ({ id: store.folderId(path), name: path })),
      dataUrl };
  }
  async function save(settings) { await saveSettings(settings); return state(settings); }
  return Object.freeze({
    get: () => run(() => state()),
    getMedia: (id) => run(() => store.readImage(id, getSettings().folders)),
    getThumbnail: (id) => run(async () => {
      if (typeof id !== 'string' || !id) throw new TypeError('Invalid background image.');
      return makeThumbnail(await store.readImage(id, getSettings().folders));
    }),
    importImages: () => run(async () => {
      const paths = await selectFiles();
      if (paths?.length) await store.importFiles(paths);
      return state();
    }),
    addFolder: () => run(async () => {
      const folder = await selectFolder();
      const settings = getSettings();
      if (!folder || settings.folders.some((path) => store.folderId(path) === store.folderId(folder))) return state();
      if (settings.folders.length >= 32) throw new RangeError('Too many background folders.');
      await store.list([folder]);
      return save({ ...settings, folders: [...settings.folders, folder] });
    }),
    removeFolder: (id) => run(async () => {
      const settings = getSettings();
      const folders = settings.folders.filter((path) => store.folderId(path) !== id);
      if (folders.length === settings.folders.length) throw new TypeError('Unknown background folder.');
      const images = await store.list(folders);
      return save({ image: images.some((image) => image.id === settings.image) ? settings.image : '', folders });
    }),
    selectImage: (id) => run(async () => {
      const settings = getSettings();
      if (typeof id !== 'string') throw new TypeError('Invalid background image.');
      if (id) {
        const images = await store.list(settings.folders);
        if (!images.some((image) => image.id === id)) throw new TypeError('Unknown background image.');
        await store.readImage(id, settings.folders);
      }
      return save({ ...settings, image: id });
    }),
  });
}
