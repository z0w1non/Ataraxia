import { validateMediaCheckpoint, validateMediaOriginSession } from '../domain/media-checkpoint.js';
import { validateMediaComposition } from '../domain/media-composition.js';
import { validateMediaExportSettings } from '../domain/media-export-settings.js';

export function registerMediaCompositionIpc({ ipcMain, getMainWindow, getRuntime, prepareStoryboard, chooseExport = async () => null, authorizeOrigin = async () => false } = {}) {
  if (![getMainWindow, getRuntime, authorizeOrigin].every(fn => typeof fn === 'function')) throw new TypeError('Composition ports required.');
  const references = new Map();
  let active;
  const key = ref => ref.kind + ':' + ref.id;
  const canRead = ref => {
    const entry = references.get(key(ref));
    return Boolean(entry && entry.sha256 === ref.sha256);
  };
  async function authorizeSource(ref) {
    const entry = references.get(key(ref));
    if (!entry || entry.sha256 !== ref.sha256) return false;
    if (entry.origin && !await authorizeOrigin(entry.origin)) return false;
    return references.get(key(ref)) === entry;
  }
  function trusted(event) {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted composition sender.');
  }
  async function run(operation) {
    if (active) throw new Error('Composition is busy.');
    const controller = new AbortController(); active = controller;
    try { return await operation(controller.signal); }
    catch (error) { if (controller.signal.aborted) return null; throw error; }
    finally { if (active === controller) active = null; }
  }
  ipcMain.handle('ataraxia:media-composition:list', event => {
    trusted(event);
    return run(async signal => {
      const records = await (await getRuntime(canRead, { listOnly: true })).list({ signal });
      const next = new Map(), visible = [];
      for (const record of records) {
        const ref = validateMediaCheckpoint('source', record);
        const origin = validateMediaOriginSession(record.originSession);
        if (origin && !await authorizeOrigin(origin)) continue;
        next.set(key(ref), { sha256: ref.sha256, origin });
        visible.push({ ...ref, label: String(record.label ?? ref.id).slice(0, 200) });
      }
      references.clear();
      for (const [id, entry] of next) references.set(id, entry);
      return visible;
    });
  });
  ipcMain.handle('ataraxia:media-composition:prepare', (event, request) => {
    trusted(event);
    if (typeof prepareStoryboard !== 'function') throw new Error('Storyboard preparation is unavailable.');
    const originSession = validateMediaOriginSession(request?.originSession);
    return run(async signal => {
      if (originSession && !await authorizeOrigin(originSession)) throw new Error('Storyboard origin is not authorized.');
      return prepareStoryboard(request?.script, { signal, originSession, canRead, authorizeSource, authorizeOrigin });
    });
  });
  ipcMain.handle('ataraxia:media-composition:run', (event, request) => {
    trusted(event);
    const plan = validateMediaComposition(request?.plan);
    for (const { source } of [...plan.scenes, ...plan.audio]) if (!canRead(source)) throw new Error('Composition source is not authorized.');
    const originSession = validateMediaOriginSession(request.originSession);
    return run(async signal => {
      if (originSession && !await authorizeOrigin(originSession)) throw new Error('Composition origin is not authorized.');
      for (const { source } of [...plan.scenes, ...plan.audio]) {
        if (!await authorizeSource(source)) throw new Error('Composition source is not authorized.');
      }
      signal.throwIfAborted();
      return (await getRuntime(canRead, { authorizeSource })).render(request.plan, { signal, originSession, authorizeOrigin });
    });
  });
  ipcMain.handle('ataraxia:media-composition:cancel', event => { trusted(event); active?.abort(); });
  ipcMain.handle('ataraxia:media-composition:export', (event, request) => {
    trusted(event);
    const source = validateMediaCheckpoint('source', request?.source);
    const settings = validateMediaExportSettings(source.kind, request?.settings);
    if (!canRead(source)) throw new Error('Export source is not authorized.');
    return run(async signal => {
      if (!await authorizeSource(source)) throw new Error('Export source is not authorized.');
      const destination = await chooseExport(getMainWindow(), settings.format);
      signal.throwIfAborted();
      if (!destination) return null;
      const runtime = await getRuntime(canRead, { authorizeSource });
      return runtime.exportSource(source, settings, destination, { signal });
    });
  });
  return () => {
    active?.abort(); references.clear();
    for (const channel of ['list', 'prepare', 'run', 'cancel', 'export']) ipcMain.removeHandler('ataraxia:media-composition:' + channel);
  };
}
