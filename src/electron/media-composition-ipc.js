import { validateMediaCheckpoint, validateMediaOriginSession } from '../domain/media-checkpoint.js';
import { validateMediaComposition } from '../domain/media-composition.js';

export function registerMediaCompositionIpc({ ipcMain, getMainWindow, getRuntime, prepareStoryboard, authorizeOrigin = async () => false } = {}) {
  if (![getMainWindow, getRuntime, authorizeOrigin].every(fn => typeof fn === 'function')) throw new TypeError('Composition ports required.');
  const references = new Map();
  let active;
  const key = ref => ref.kind + ':' + ref.id;
  const canRead = ref => references.get(key(ref)) === ref.sha256;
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
      references.clear();
      return records.map(record => {
        const ref = validateMediaCheckpoint('source', record);
        references.set(key(ref), ref.sha256);
        return { ...ref, label: String(record.label ?? ref.id).slice(0, 200) };
      });
    });
  });
  ipcMain.handle('ataraxia:media-composition:prepare', (event, request) => {
    trusted(event);
    if (typeof prepareStoryboard !== 'function') throw new Error('Storyboard preparation is unavailable.');
    const originSession = validateMediaOriginSession(request?.originSession);
    return run(async signal => {
      if (originSession && !await authorizeOrigin(originSession)) throw new Error('Storyboard origin is not authorized.');
      return prepareStoryboard(request?.script, { signal, originSession, canRead });
    });
  });
  ipcMain.handle('ataraxia:media-composition:run', (event, request) => {
    trusted(event);
    const plan = validateMediaComposition(request?.plan);
    for (const { source } of [...plan.scenes, ...plan.audio]) if (!canRead(source)) throw new Error('Composition source is not authorized.');
    const originSession = validateMediaOriginSession(request.originSession);
    return run(async signal => {
      if (originSession && !await authorizeOrigin(originSession)) throw new Error('Composition origin is not authorized.');
      signal.throwIfAborted();
      return (await getRuntime(canRead)).render(request.plan, { signal, originSession });
    });
  });
  ipcMain.handle('ataraxia:media-composition:cancel', event => { trusted(event); active?.abort(); });
  return () => {
    active?.abort(); references.clear();
    for (const channel of ['list', 'prepare', 'run', 'cancel']) ipcMain.removeHandler('ataraxia:media-composition:' + channel);
  };
}
