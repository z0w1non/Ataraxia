import { validateMediaModel } from '../domain/media-model-catalog.js';

const channels = ['list', 'register', 'unregister'];
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 160
  && !/[\x00-\x1f\x7f]/u.test(value);

export function registerMediaModelCatalogIpc({ ipcMain, getMainWindow, catalog, chooseFile, inspectFile, confirmRemove, createId }) {
  if (![getMainWindow, chooseFile, inspectFile, confirmRemove, createId, catalog?.list, catalog?.register,
    catalog?.unregister].every(port => typeof port === 'function')) throw new TypeError('Media catalog IPC ports are required.');
  let busy = false;
  function trusted(event) {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted media sender.');
    return window;
  }
  const summary = model => ({ id: model.id, label: model.label ?? model.id, version: model.version,
    sha256: model.sha256, bytes: model.bytes, license: model.license, ram_bytes: model.ram_bytes,
    vram_bytes: model.vram_bytes, quality: model.quality, speed: model.speed });
  ipcMain.handle('ataraxia:media-models:list', async event => {
    trusted(event);
    return (await catalog.list()).map(summary);
  });
  ipcMain.handle('ataraxia:media-models:register', async (event, input) => {
    const window = trusted(event);
    if (busy) throw new Error('Media catalog is busy.');
    if (!input || ![input.label, input.version, input.license].every(text)
        || !['ram_bytes', 'vram_bytes'].every(key => Number.isSafeInteger(input[key]) && input[key] >= 0)
        || !['quality', 'speed'].every(key => Number.isFinite(input[key]) && input[key] >= 0 && input[key] <= 100)) {
      throw new TypeError('Invalid media model metadata.');
    }
    const metadata = validateMediaModel({ id: 'model-' + createId(), label: input.label.trim(), version: input.version.trim(),
      license: input.license.trim(), ram_bytes: input.ram_bytes, vram_bytes: input.vram_bytes,
      quality: input.quality, speed: input.speed, backend: 'comfyui-nvidia', capabilities: ['image'],
      platforms: ['win32'], sha256: '0'.repeat(64), bytes: 1, locations: [] });
    busy = true;
    try {
      const file = await chooseFile(window);
      if (!file) return { cancelled: true };
      await inspectFile(file);
      const result = await catalog.register(metadata, file);
      return { cancelled: false, id: result.id, duplicate: result.duplicate };
    } finally { busy = false; }
  });
  ipcMain.handle('ataraxia:media-models:unregister', async (event, id) => {
    const window = trusted(event);
    if (busy) throw new Error('Media catalog is busy.');
    if (typeof id !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/u.test(id)) throw new TypeError('Invalid model ID.');
    busy = true;
    try {
      const model = (await catalog.list()).find(item => item.id === id);
      if (!model) throw new Error('Model is unknown.');
      if (!await confirmRemove(window, summary(model))) return { cancelled: true };
      await catalog.unregister(id);
      return { cancelled: false };
    } finally { busy = false; }
  });
  return () => { for (const channel of channels) ipcMain.removeHandler('ataraxia:media-models:' + channel); };
}
