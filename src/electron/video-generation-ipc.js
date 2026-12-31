import { validateLtxVideoRequest } from '../domain/comfy-video-workflow.js';
import { validateMediaCheckpoint, validateMediaOriginSession } from '../domain/media-checkpoint.js';

export function registerVideoGenerationIpc({ ipcMain, getMainWindow, listImages, listVideos = async () => [], listAudio = async () => [], getRuntime, confirm,
  authorizeOrigin = async () => false, verifySources = async () => {}, createQueue } = {}) {
  if (![getMainWindow, listImages, listVideos, listAudio, getRuntime, confirm, authorizeOrigin].every(fn => typeof fn === 'function')) {
    throw new TypeError('Video generation ports are required.');
  }
  const images = new Map(), videos = new Map(), audios = new Map();
  let active, settled = Promise.resolve();
  const canRead = ref => images.get(ref.id) === ref.sha256;
  const canReadVideo = ref => videos.get(ref.id) === ref.sha256;
  const canReadAudio = ref => audios.get(ref.id) === ref.sha256;
  function validateRequest(request) {
    const settings = validateLtxVideoRequest(request), originSession = validateMediaOriginSession(request.originSession);
    const image = request.image == null ? null : validateMediaCheckpoint('image', request.image);
    const endImage = request.endImage == null ? null : validateMediaCheckpoint('end-image', request.endImage);
    const continueVideo = request.continueVideo == null ? null : validateMediaCheckpoint('video', request.continueVideo);
    if ([image, endImage].some(ref => ref && (ref.kind !== 'image' || !canRead(ref)))) throw new Error('Video image is not authorized.');
    if (continueVideo && (continueVideo.kind !== 'video' || !canReadVideo(continueVideo))) throw new Error('Video source is not authorized.');
    if (settings.transform && !canReadVideo(settings.transform.source)) throw new Error('Video source is not authorized.');
    if (settings.lipSync && (!image || !canReadAudio(settings.lipSync.audio))) throw new Error('Lip sync source is not authorized.');
    return { ...settings, image, endImage, continueVideo, originSession };
  }
  async function authorize(request, { signal } = {}) {
    const validated = validateRequest(request);
    if (validated.originSession && !await authorizeOrigin(validated.originSession)) throw new Error('Video origin is not authorized.');
    await verifySources(validated, { signal });
    return validated;
  }
  const execute = async (request, { signal, reportStage, authorized = false } = {}) => {
    const validated = authorized ? validateRequest(request) : await authorize(request, { signal });
    signal?.throwIfAborted();
    return (await getRuntime(canRead, canReadVideo, canReadAudio)).generate(validated, { signal, ...(reportStage ? { reportStage } : {}) });
  };
  const queue = createQueue?.({ execute, authorize });
  function pageOffset(value = 0) {
    if (!Number.isSafeInteger(value) || value < 0 || value > 100000) throw new TypeError('Invalid media page offset.');
    return value;
  }
  function rememberReferences(records, kind, target, limit, offset = 0) {
    if (!offset) target.clear();
    return records.slice(offset, offset + limit).map(record => {
      const ref = validateMediaCheckpoint(kind, { kind, id: record.id, sha256: record.sha256 });
      target.set(ref.id, ref.sha256);
      return ref;
    });
  }
  function trusted(event) {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted video generation sender.');
    return window;
  }
  async function run(operation) {
    if (active) throw new Error('Video generation is busy.');
    const controller = new AbortController(); active = controller;
    let finish;
    settled = new Promise(resolve => { finish = resolve; });
    try { return await operation(controller.signal); }
    catch (error) { if (controller.signal.aborted) return null; throw error; }
    finally { if (active === controller) active = null; finish(); }
  }
  ipcMain.handle('ataraxia:video-generation:images', (event, requestedOffset) => {
    trusted(event); const offset = pageOffset(requestedOffset);
    return run(async signal => {
      const records = await listImages({ signal });
      return rememberReferences(records, 'image', images, 100, offset);
    });
  });
  ipcMain.handle('ataraxia:video-generation:videos', (event, requestedOffset) => {
    trusted(event); const offset = pageOffset(requestedOffset);
    return run(async signal => {
      const [records, imageRecords, audioRecords] = await Promise.all([
        listVideos({ signal, includeRecipeSources: true, limit: 100001 }), listImages({ signal }), listAudio({ signal, limit: 100001 })
      ]);
      signal.throwIfAborted();
      // レシピの派生元は表示ページより古い場合もある。
      for (const [items, kind, target] of [[imageRecords, 'image', images], [audioRecords, 'audio', audios], [records, 'video', videos]]) {
        target.clear();
        for (const item of items) {
          const ref = validateMediaCheckpoint(kind, { kind, id: item.id, sha256: item.sha256 });
          target.set(ref.id, ref.sha256);
        }
      }
      const refs = records.slice(offset, offset + 50).map(record => validateMediaCheckpoint('video', { kind: 'video', id: record.id, sha256: record.sha256 }));
      return records.slice(offset, offset + 50).map((record, index) => {
        const sources = record.recipeSources ?? {};
        const available = (!sources.image || canRead(sources.image)) && (!sources.endImage || canRead(sources.endImage))
          && (!sources.audio || canReadAudio(sources.audio)) && (!sources.video || canReadVideo(sources.video))
          && (!record.generation?.transform || Boolean(sources.video))
          && (!record.generation?.lipSync || Boolean(sources.audio && sources.image));
        return { ...refs[index], ...(record.generation ? { settings: record.generation.settings,
          ...(record.generation.promptComposition ? { promptComposition: record.generation.promptComposition } : {}),
          sourcesAvailable: available, ...(available ? { sources } : {}),
          ...(record.generation.transform ? { transform: record.generation.transform } : {}),
          ...(record.generation.lipSync ? { lipSync: true } : {}) } : {}) };
      });
    });
  });
  ipcMain.handle('ataraxia:video-generation:audios', (event, requestedOffset) => {
    trusted(event); const offset = pageOffset(requestedOffset);
    return run(async signal => {
      const records = await listAudio({ signal, offset, limit: 100 }); if (!offset) audios.clear();
      return records.slice(0, 100).map(record => {
        const ref = validateMediaCheckpoint('audio', { kind: 'audio', id: record.id, sha256: record.sha256 });
        audios.set(ref.id, ref.sha256); return { ...ref, label: String(record.metadata?.label ?? ref.id).slice(0, 200) };
      });
    });
  });
  ipcMain.handle('ataraxia:video-generation:run', (event, request) => {
    const window = trusted(event);
    const settings = validateRequest(request);
    return run(async signal => {
      await authorize(settings);
      if (!await confirm(window, settings)) return null;
      signal.throwIfAborted();
      return queue ? queue.generate(settings, { signal }) : execute(settings, { signal });
    });
  });
  if (queue) {
    ipcMain.handle('ataraxia:video-generation:jobs', event => {
      trusted(event);
      return queue.jobs().then(records => records.map(({ id, status, stage, progress }) => ({ id, status, stage, progress })));
    });
    ipcMain.handle('ataraxia:video-generation:retry', (event, id) => {
      const window = trusted(event);
      return run(async signal => {
        const job = (await queue.jobs()).find(item => item.id === id);
        if (!job || !['failed', 'cancelled', 'interrupted'].includes(job.status)) throw new Error('Video job cannot be retried.');
        const settings = await authorize(job.request);
        if (!await confirm(window, settings)) return null;
        signal.throwIfAborted();
        return queue.retry(id, { signal });
      });
    });
    ipcMain.handle('ataraxia:video-generation:enqueue', (event, request) => {
      const window = trusted(event);
      const settings = validateRequest(request);
      return run(async signal => {
        await authorize(settings, { signal });
        if (!await confirm(window, settings)) return null;
        signal.throwIfAborted();
        const { id, status } = await queue.enqueue(settings);
        return { id, status };
      });
    });
    ipcMain.handle('ataraxia:video-generation:retry-queued', (event, id) => {
      const window = trusted(event);
      return run(async signal => {
        const job = (await queue.jobs()).find(item => item.id === id);
        if (!job || !['failed', 'cancelled', 'interrupted'].includes(job.status)) throw new Error('Video job cannot be retried.');
        const settings = await authorize(job.request, { signal });
        if (!await confirm(window, settings)) return null;
        signal.throwIfAborted();
        const { id: jobId, status } = await queue.retryQueued(id);
        return { id: jobId, status };
      });
    });
    ipcMain.handle('ataraxia:video-generation:cancel-job', eventHandlerCancel);
    async function eventHandlerCancel(event, id) {
      trusted(event);
      const { id: jobId, status } = await queue.cancel(id);
      return { id: jobId, status };
    }
  }
  ipcMain.handle('ataraxia:video-generation:cancel', event => { trusted(event); active?.abort(); });
  return async () => {
    active?.abort(); images.clear(); videos.clear(); audios.clear();
    await settled;
    await queue?.close();
    for (const channel of ['images', 'videos', 'audios', 'run', 'cancel', ...(queue ? ['jobs', 'retry', 'enqueue', 'retry-queued', 'cancel-job'] : [])]) ipcMain.removeHandler('ataraxia:video-generation:' + channel);
  };
}
