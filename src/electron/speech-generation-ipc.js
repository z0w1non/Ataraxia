import { splitSpeechPlan, validateSpeechProcessing, speechResourceUnits } from '../domain/speech-plan.js';
import { resolveMediaQualityResourceLimit } from '../domain/media-quality.js';
import { authorizeAudioOrigin } from './media-origin-authorization.js';

export function registerSpeechGenerationIpc({ ipcMain, getMainWindow, generate, chooseDestination, writeOutput, listSpeakers,
  qualityGenerate = null, confirmQuality = async () => false, registerGenerated = null, authorizeOrigin } = {}) {
  if (![getMainWindow, generate, chooseDestination, writeOutput, listSpeakers].every(port => typeof port === 'function')) {
    throw new TypeError('Speech IPC ports are required.');
  }
  let active = null;
  function galleryChoice(input) {
    if (input?.saveToGallery !== undefined && typeof input.saveToGallery !== 'boolean') throw new TypeError('Invalid gallery choice.');
    if (input?.saveToGallery && typeof registerGenerated !== 'function') throw new Error('Audio gallery is unavailable.');
    return input?.saveToGallery === true;
  }
  async function recordGallery(bytes, segments, processing, signal, originSession) {
    try {
      const backend = segments.every(segment => segment.backend === 'windows') ? 'Windows SAPI' : 'VOICEVOX';
      await registerGenerated(bytes, { kind: 'audio', label: backend, source: 'speech', modelId: backend,
        ...(originSession ? { originSession } : {}), prompt: segments.map(segment => segment.text).join(''), settings: {
          segments: JSON.stringify(segments.map(({ text, speaker, pauseMs, settings, morph, backend }) =>
            ({ length: text.length, speaker, pauseMs, settings, ...(morph ? { morph } : {}), ...(backend ? { backend } : {}) }))),
          processing: JSON.stringify(processing)
        } }, { signal });
      return true;
    } catch { return false; }
  }
  function trusted(event) {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted speech sender.');
    return window;
  }
  ipcMain.handle('ataraxia:speech:generate', async (event, input) => {
    const window = trusted(event), segments = splitSpeechPlan(input?.segments), processing = validateSpeechProcessing(input?.processing);
    const saveToGallery = galleryChoice(input);
    const origin = saveToGallery ? await authorizeAudioOrigin(input.originSession, authorizeOrigin) : null;
    if (active) throw new Error('Speech generation is busy.');
    const controller = new AbortController(); active = controller;
    try {
      const destination = await chooseDestination(window);
      controller.signal.throwIfAborted();
      if (!destination) return { cancelled: true };
      const output = await generate(segments, { signal: controller.signal, processing });
      controller.signal.throwIfAborted();
      const name = await writeOutput(destination, output.bytes, { signal: controller.signal });
      return { cancelled: false, name, ...(saveToGallery ? { gallerySaved: await recordGallery(output.bytes, segments, processing, controller.signal, origin) } : {}) };
    } catch (error) {
      if (controller.signal.aborted) return { cancelled: true };
      throw error;
    } finally { if (active === controller) active = null; }
  });
  ipcMain.handle('ataraxia:speech:quality', async (event, input) => {
    const window = trusted(event), segments = splitSpeechPlan(input?.segments), processing = validateSpeechProcessing(input?.processing);
    const saveToGallery = galleryChoice(input);
    const origin = saveToGallery ? await authorizeAudioOrigin(input.originSession, authorizeOrigin) : null;
    const { maxAttempts, maxElapsedMs, maxResourceUnits } = input?.policy ?? {};
    if (typeof qualityGenerate !== 'function' || !Number.isSafeInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 4
        || !Number.isSafeInteger(maxElapsedMs) || maxElapsedMs < 1000 || maxElapsedMs > 1200000) {
      throw new TypeError('Invalid speech quality budget.');
    }
    const policy = { maxAttempts, maxElapsedMs, maxResourceUnits: resolveMediaQualityResourceLimit(maxResourceUnits,
      speechResourceUnits(segments) * maxAttempts) };
    if (active) throw new Error('Speech generation is busy.');
    const controller = new AbortController(); active = controller;
    try {
      if (!await confirmQuality(window, policy)) return { cancelled: true };
      const destination = await chooseDestination(window);
      controller.signal.throwIfAborted();
      if (!destination) return { cancelled: true };
      const result = await qualityGenerate({ segments, processing }, policy, { signal: controller.signal });
      controller.signal.throwIfAborted();
      const name = result.best ? await writeOutput(destination, result.best.artifact.bytes, { signal: controller.signal }) : null;
      const request = result.best?.artifact?.request;
      const checks = (result.best ?? result.candidates?.at(-1))?.evaluation?.checks;
      const evidence = [checks?.technical?.evidence, checks?.semantic?.evidence].filter(Boolean).join(' ');
      return { cancelled: false, name, status: result.status, evidence,
        ...(saveToGallery && request ? { gallerySaved: await recordGallery(result.best.artifact.bytes, request.segments, request.processing, controller.signal, origin) } : {}) };
    } catch (error) {
      if (controller.signal.aborted) return { cancelled: true };
      throw error;
    } finally { if (active === controller) active = null; }
  });
  ipcMain.handle('ataraxia:speech:cancel', event => { trusted(event); active?.abort(); });
  ipcMain.handle('ataraxia:speech:speakers', (event, backend = 'voicevox') => {
    trusted(event);
    if (!['voicevox', 'windows'].includes(backend)) throw new TypeError('Invalid speech backend.');
    return listSpeakers(backend);
  });
  return () => {
    active?.abort();
    ipcMain.removeHandler('ataraxia:speech:generate'); ipcMain.removeHandler('ataraxia:speech:cancel');
    ipcMain.removeHandler('ataraxia:speech:quality');
    ipcMain.removeHandler('ataraxia:speech:speakers');
  };
}
