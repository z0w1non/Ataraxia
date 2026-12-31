import path from 'node:path';
import { open } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { validateMediaCheckpoint, validateMediaOriginSession } from '../domain/media-checkpoint.js';
import { describeVideoRecord } from '../domain/video-edit.js';

// 画面には選択済み素材の識別子だけを渡す。
export function registerVideoEditIpc({ ipcMain, getMainWindow, getRuntime, chooseFile, revealFile, confirmQuality = async () => false,
  confirmRevoke = async () => false, makeThumbnail, authorizeOrigin = async () => false } = {}) {
  if (![getMainWindow, getRuntime, chooseFile, revealFile].every(port => typeof port === 'function')) {
    throw new TypeError('Video editing IPC ports are required.');
  }
  const references = new Map();
  const origins = new Map();
  let active = null;
  let thumbnail = null;
  function trusted(event) {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted video sender.');
    return window;
  }
  function reference(value) {
    const ref = references.get(value?.id);
    if (!ref || ref.sha256 !== value.sha256 || value.kind !== 'video') throw new Error('Video is not authorized.');
    return ref;
  }
  function remember(value, name) {
    const ref = validateMediaCheckpoint('video', value);
    if (ref.kind !== 'video') throw new TypeError('Invalid video result.');
    references.set(ref.id, ref);
    const originSession = validateMediaOriginSession(value.originSession);
    if (originSession) origins.set(ref.id, originSession); else origins.delete(ref.id);
    // 生成条件は一覧に表示し、参照画像や音声の識別子は渡さない。
    const generation = value.generation ? { modelId: value.generation.modelId,
      modelSha256: value.generation.modelSha256, encoderSha256: value.generation.encoderSha256,
      settings: value.generation.settings, ...(value.generation.transform ? { transform: value.generation.transform } : {}),
      ...(value.generation.lipSync ? { lipSync: true } : {}) } : null;
    return { ...ref, name, ...(originSession ? { originSession } : {}), ...(typeof value.created === 'string' ? { created: value.created } : {}),
      favorite: value.favorite === true, ...describeVideoRecord(value), ...(generation ? { generation } : {}),
      ...(value.parent?.kind === 'video' ? { parent: value.parent } : {}) };
  }
  async function run(operation) {
    if (active) throw new Error('Video editing is busy.');
    const controller = new AbortController(); active = controller;
    try { return await operation(controller.signal); }
    catch (error) { if (controller.signal.aborted) return null; throw error; }
    finally { if (active === controller) active = null; }
  }
  ipcMain.handle('ataraxia:video-edit:list', (event, offset, preserveReferences = false) => {
    trusted(event);
    if (typeof preserveReferences !== 'boolean') throw new TypeError('Invalid video list mode.');
    if (offset !== undefined && (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000)) throw new TypeError('Invalid video page.');
    return run(async signal => {
      const runtime = await getRuntime(ref => references.get(ref.id)?.sha256 === ref.sha256, { storageOnly: true });
      const page = offset === undefined ? null : await runtime.storage.list({ signal, offset, limit: 50, withNextOffset: true });
      const records = page ? page.records : await runtime.storage.list({ signal });
      if (!preserveReferences && (offset === undefined || offset === 0)) { references.clear(); origins.clear(); }
      const result = records.map(record => remember(record, record.created + '（' + record.id.slice(0, 8) + '）'));
      return page ? { records: result, nextOffset: page.nextOffset } : result;
    });
  });
  async function checkedOrigin(value) {
    const origin = validateMediaOriginSession(value);
    if (origin && !await authorizeOrigin(origin)) throw new Error('Video origin is not authorized.');
    return origin;
  }
  ipcMain.handle('ataraxia:video-edit:select', async (event, requestedOrigin) => {
    const window = trusted(event);
    const originSession = await checkedOrigin(requestedOrigin);
    return run(async signal => {
      const file = await chooseFile(window);
      signal.throwIfAborted();
      if (!file) return null;
      if (!path.isAbsolute(file) || path.extname(file).toLowerCase() !== '.mp4') throw new TypeError('An MP4 file is required.');
      const runtime = await getRuntime(ref => references.get(ref.id)?.sha256 === ref.sha256);
      return remember({ ...await runtime.importVideo(file, { signal, originSession }), originSession }, path.basename(file));
    });
  });
  ipcMain.handle('ataraxia:video-edit:run', async (event, request) => {
    trusted(event);
    const source = reference(request?.source);
    const originSession = await checkedOrigin(request?.originSession);
    return run(async signal => {
      const runtime = await getRuntime(ref => references.get(ref.id)?.sha256 === ref.sha256);
      const result = await runtime.edit({ source, edit: request.edit, originSession }, { signal });
      return remember({ ...result, parent: source, edit: request.edit, originSession: originSession ?? origins.get(source.id) }, 'MP4');
    });
  });
  ipcMain.handle('ataraxia:video-edit:quality', (event, request) => {
    const window = trusted(event), source = reference(request?.source);
    if (typeof request.description !== 'string' || !request.description.trim() || request.description.length > 2000
        || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(request.description)) throw new TypeError('Invalid video description.');
    return run(async signal => {
      const choice = await confirmQuality(window);
      if (!choice) return null;
      signal.throwIfAborted();
      const runtime = await getRuntime(ref => references.get(ref.id)?.sha256 === ref.sha256);
      if (typeof runtime.assess !== 'function') throw new Error('Video quality is unavailable.');
      return runtime.assess({ source, description: request.description, compareSubtitles: ['subtitles', 'both'].includes(choice),
        compareMotion: ['motion', 'both'].includes(choice) }, { signal });
    });
  });
  ipcMain.handle('ataraxia:video-edit:favorite', (event, request) => {
    trusted(event);
    const source = reference(request?.source);
    if (typeof request.favorite !== 'boolean') throw new TypeError('Invalid video favorite.');
    return run(async signal => {
      const runtime = await getRuntime(ref => references.get(ref.id)?.sha256 === ref.sha256, { storageOnly: true });
      return runtime.storage.setFavorite(source, request.favorite, { signal });
    });
  });
  ipcMain.handle('ataraxia:video-edit:revoke', (event, value) => {
    const window = trusted(event), source = reference(value);
    return run(async signal => {
      if (!await confirmRevoke(window)) return false;
      signal.throwIfAborted();
      const runtime = await getRuntime(ref => references.get(ref.id)?.sha256 === ref.sha256, { storageOnly: true });
      await runtime.storage.revoke(source, { signal }); references.delete(source.id); origins.delete(source.id); return true;
    });
  });
  ipcMain.handle('ataraxia:video-edit:thumbnail', async (event, value) => {
    trusted(event); const source = reference(value);
    thumbnail?.abort(); const controller = new AbortController(); thumbnail = controller;
    try {
      if (typeof makeThumbnail !== 'function') throw new Error('Video thumbnail unavailable.');
      const runtime = await getRuntime(ref => references.get(ref.id)?.sha256 === ref.sha256);
      const bytes = await runtime.thumbnail(source, { signal: controller.signal });
      controller.signal.throwIfAborted(); reference(source);
      return makeThumbnail(bytes);
    } catch (error) { if (controller.signal.aborted) return null; throw error; }
    finally { if (thumbnail === controller) thumbnail = null; }
  });
  ipcMain.handle('ataraxia:video-edit:reveal', async (event, value) => {
    trusted(event);
    const ref = reference(value);
    const runtime = await getRuntime(item => references.get(item.id)?.sha256 === item.sha256, { storageOnly: true });
    const source = await runtime.storage.read(ref);
    await revealFile(source.path);
  });
  ipcMain.handle('ataraxia:video-edit:preview', async (event, value) => {
    trusted(event);
    const ref = reference(value);
    const runtime = await getRuntime(item => references.get(item.id)?.sha256 === item.sha256, { storageOnly: true });
    const source = await runtime.storage.read(ref);
    const file = await open(source.path, 'r');
    try {
      const stat = await file.stat();
      if (!stat.isFile() || stat.size < 16 || stat.size > 64 * 1024 * 1024) throw new RangeError('Video preview exceeds size limit.');
      const bytes = Buffer.alloc(stat.size);
      let offset = 0;
      while (offset < bytes.length) {
        const read = await file.read(bytes, offset, bytes.length - offset, offset);
        if (!read.bytesRead) throw new Error('Video changed during preview.');
        offset += read.bytesRead;
      }
      if (createHash('sha256').update(bytes).digest('hex') !== ref.sha256) throw new Error('Video integrity failed.');
      reference(ref);
      return 'data:video/mp4;base64,' + bytes.toString('base64');
    } finally { await file.close(); }
  });
  ipcMain.handle('ataraxia:video-edit:cancel', event => { trusted(event); active?.abort(); });
  return () => {
    active?.abort(); thumbnail?.abort(); references.clear();
    for (const channel of ['list', 'select', 'run', 'quality', 'favorite', 'revoke', 'thumbnail', 'reveal', 'preview', 'cancel']) ipcMain.removeHandler('ataraxia:video-edit:' + channel);
  };
}
