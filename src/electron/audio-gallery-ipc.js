import path from 'node:path';
import { summarizeAudioWaveform } from '../domain/audio-waveform.js';
import { validateMediaOriginSession } from '../domain/media-checkpoint.js';

export function registerAudioGalleryIpc({ ipcMain, getMainWindow, storage, chooseAudio, readFile, chooseDestination,
  writeFile, confirmRevoke, authorizeOrigin = async () => false } = {}) {
  if (![getMainWindow, storage?.list, storage?.read, storage?.save, storage?.setFavorite, storage?.revoke,
    chooseAudio, readFile, chooseDestination, writeFile, confirmRevoke].every(fn => typeof fn === 'function')) {
    throw new TypeError('Audio gallery ports are required.');
  }
  const references = new Map();
  const thumbnails = new Set();
  let active = null;
  function trusted(event) {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted audio gallery sender.');
    return window;
  }
  function remember(record) {
    references.set(record.id, { kind: 'audio', id: record.id, sha256: record.sha256 });
    const { bytes: _bytes, ...publicRecord } = record;
    return publicRecord;
  }
  function reference(ref) {
    const allowed = references.get(ref?.id);
    if (!allowed || ref.kind !== 'audio' || ref.sha256 !== allowed.sha256) throw new Error('Audio is not authorized.');
    return allowed;
  }
  async function run(operation) {
    if (active) throw new Error('Audio gallery is busy.');
    const controller = new AbortController(); active = controller;
    try { return await operation(controller.signal); }
    catch (error) { if (controller.signal.aborted) return null; throw error; }
    finally { if (active === controller) active = null; }
  }
  async function registerGenerated(bytes, metadata, options) {
    const origin = validateMediaOriginSession(metadata?.originSession);
    if (origin && !await authorizeOrigin(origin)) throw new Error('Media origin is not authorized.');
    const ref = await storage.save(bytes, metadata, options);
    return remember(await storage.read(ref, options));
  }
  ipcMain.handle('ataraxia:audio-gallery:list', (event, offset, preserveReferences = false) => {
    trusted(event);
    if (typeof preserveReferences !== 'boolean') throw new TypeError('Invalid audio list mode.');
    if (offset !== undefined && (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000)) throw new TypeError('Invalid audio page.');
    return run(async signal => {
      const page = offset === undefined ? null : await storage.list({ signal, offset, limit: 100, withNextOffset: true });
      const records = page ? page.records : await storage.list({ signal });
      if (!preserveReferences && (offset === undefined || offset === 0)) references.clear();
      const result = records.map(remember);
      return page ? { records: result, nextOffset: page.nextOffset } : result;
    });
  });
  ipcMain.handle('ataraxia:audio-gallery:import', (event, kind) => {
    const window = trusted(event);
    if (!['audio', 'music'].includes(kind)) throw new TypeError('Invalid audio kind.');
    return run(async signal => {
      const file = await chooseAudio(window);
      signal.throwIfAborted();
      if (!file) return null;
      if (!path.isAbsolute(file) || path.extname(file).toLowerCase() !== '.wav') throw new TypeError('A WAV file is required.');
      const bytes = await readFile(file, { signal });
      return registerGenerated(bytes, { kind, label: path.basename(file), source: 'imported' }, { signal });
    });
  });
  ipcMain.handle('ataraxia:audio-gallery:preview', (event, value) => {
    trusted(event); const ref = reference(value);
    return run(async signal => {
      const { bytes } = await storage.read(ref, { signal });
      return 'data:audio/wav;base64,' + Buffer.from(bytes).toString('base64');
    });
  });
  ipcMain.handle('ataraxia:audio-gallery:thumbnail', (event, value) => {
    trusted(event); const ref = reference(value);
    const controller = new AbortController();
    thumbnails.add(controller);
    return (async () => {
      const { bytes } = await storage.read(ref, { signal: controller.signal });
      controller.signal.throwIfAborted();
      reference(ref);
      return summarizeAudioWaveform(bytes);
    })().finally(() => thumbnails.delete(controller));
  });
  ipcMain.handle('ataraxia:audio-gallery:favorite', (event, value, favorite) => {
    trusted(event); const ref = reference(value);
    if (typeof favorite !== 'boolean') throw new TypeError('Invalid audio favorite.');
    return run(async signal => { await storage.setFavorite(ref, favorite, { signal }); return favorite; });
  });
  ipcMain.handle('ataraxia:audio-gallery:revoke', (event, value) => {
    const window = trusted(event), ref = reference(value);
    return run(async signal => {
      if (!await confirmRevoke(window)) return false;
      signal.throwIfAborted();
      await storage.revoke(ref, { signal }); references.delete(ref.id); return true;
    });
  });
  ipcMain.handle('ataraxia:audio-gallery:export', (event, value) => {
    const window = trusted(event), ref = reference(value);
    return run(async signal => {
      const destination = await chooseDestination(window);
      signal.throwIfAborted();
      if (!destination) return null;
      const { bytes } = await storage.read(ref, { signal });
      return writeFile(destination, bytes, { signal });
    });
  });
  ipcMain.handle('ataraxia:audio-gallery:cancel', event => { trusted(event); active?.abort(); });
  return Object.freeze({ registerGenerated, async read(value, options) { return storage.read(reference(value), options); },
    dispose() {
      active?.abort(); references.clear();
      for (const controller of thumbnails) controller.abort();
      for (const channel of ['list', 'import', 'preview', 'thumbnail', 'favorite', 'revoke', 'export', 'cancel']) {
        ipcMain.removeHandler('ataraxia:audio-gallery:' + channel);
      }
    } });
}
