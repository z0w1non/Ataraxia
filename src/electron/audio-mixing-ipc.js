import path from 'node:path';
import { createAudioMixing } from '../application/audio-mixing.js';
import { createAudioReferenceSeparation, createAudioStemSeparation } from '../application/audio-stem-separation.js';
import { AUDIO_STEMS } from '../domain/audio-stem-separation.js';
import { createSoundEffectGeneration } from '../application/sound-effect-generation.js';
import { inspectAudioOutput } from '../domain/audio-waveform.js';
import { authorizeAudioOrigin } from './media-origin-authorization.js';

export function registerAudioMixingIpc({ ipcMain, getMainWindow, chooseFiles, chooseDestination, readFile, writeFile, createId,
  registerGenerated = null, readGallery = null, authorizeOrigin } = {}) {
  if (![getMainWindow, chooseFiles, chooseDestination, readFile, writeFile, createId].every(port => typeof port === 'function')) {
    throw new TypeError('Audio mixing IPC ports are required.');
  }
  let selected = new Map(), active = null;
  function galleryChoice(value) {
    if (value !== undefined && typeof value !== 'boolean') throw new TypeError('Invalid gallery choice.');
    if (value && typeof registerGenerated !== 'function') throw new Error('Audio gallery is unavailable.');
    return value === true;
  }
  async function recordGallery(bytes, metadata, signal) {
    try { await registerGenerated(bytes, metadata, { signal }); return true; } catch { return false; }
  }
  function trusted(event) {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted audio sender.');
    return window;
  }
  ipcMain.handle('ataraxia:audio-mix:select', async event => {
    const window = trusted(event);
    if (active) throw new Error('Audio mixing is busy.');
    const controller = new AbortController(); active = controller;
    try {
      const files = await chooseFiles(window);
      controller.signal.throwIfAborted();
      if (!files) return null;
      if (!Array.isArray(files) || files.length < 1 || files.length > 8 || files.some(file => typeof file !== 'string'
          || !path.isAbsolute(file) || path.extname(file).toLowerCase() !== '.wav')) throw new TypeError('Invalid audio selection.');
      const next = new Map(files.map(file => [createId(), file]));
      if (next.size !== files.length) throw new Error('Duplicate audio identifier.');
      selected = next;
      return [...selected].map(([id, file]) => ({ id, name: path.basename(file) }));
    } finally { if (active === controller) active = null; }
  });
  ipcMain.handle('ataraxia:audio-mix:gallery', async (event, ref) => {
    trusted(event);
    if (active || typeof readGallery !== 'function' || selected.size >= 8) throw new Error('Audio gallery selection is unavailable.');
    const controller = new AbortController(); active = controller;
    try {
      const record = await readGallery(ref, { signal: controller.signal });
      controller.signal.throwIfAborted();
      const id = createId();
      if (selected.has(id)) throw new Error('Duplicate audio identifier.');
      selected.set(id, { gallery: { kind: 'audio', id: record.id, sha256: record.sha256 } });
      return { id, name: record.metadata.label };
    } finally { if (active === controller) active = null; }
  });
  ipcMain.handle('ataraxia:audio-mix:restore', async (event, refs) => {
    trusted(event);
    if (active || typeof readGallery !== 'function' || !Array.isArray(refs) || !refs.length || refs.length > 8) {
      throw new Error('Audio mix restoration is unavailable.');
    }
    const controller = new AbortController(); active = controller;
    try {
      const next = new Map(), tracks = [];
      for (const ref of refs) {
        const record = await readGallery(ref, { signal: controller.signal });
        controller.signal.throwIfAborted();
        const id = createId(), gallery = { kind: 'audio', id: record.id, sha256: record.sha256 };
        if (next.has(id)) throw new Error('Duplicate audio identifier.');
        next.set(id, { gallery }); tracks.push({ id, name: record.metadata.label, galleryRef: gallery });
      }
      selected = next;
      return tracks;
    } finally { if (active === controller) active = null; }
  });
  ipcMain.handle('ataraxia:audio-mix:forget-gallery', (event, ref) => {
    trusted(event);
    let removed = false;
    for (const [id, source] of selected) {
      if (source?.gallery?.id === ref?.id && source.gallery.sha256 === ref?.sha256) { selected.delete(id); removed = true; }
    }
    if (removed) active?.abort();
    return removed;
  });
  ipcMain.handle('ataraxia:audio-mix:run', async (event, request) => {
    const window = trusted(event);
    const saveToGallery = galleryChoice(request?.saveToGallery);
    if (active || !Array.isArray(request?.tracks) || !request.tracks.length || request.tracks.length > 8
        || request.tracks.some(track => !selected.has(track?.id)) || typeof request.normalize !== 'boolean') {
      throw new TypeError('Invalid audio mix request.');
    }
    const origin = saveToGallery ? await authorizeAudioOrigin(request.originSession, authorizeOrigin) : null;
    if (active) throw new Error('Audio mixing is busy.');
    const controller = new AbortController(); active = controller;
    try {
      const destination = await chooseDestination(window);
      controller.signal.throwIfAborted();
      if (!destination) return { cancelled: true };
      let output;
      const mix = createAudioMixing({ readAuthorized: async (id, options) => {
        const source = selected.get(id);
        if (!source) throw new Error('Audio source is no longer authorized.');
        return typeof source === 'string' ? readFile(source, options) : (await readGallery(source.gallery, options)).bytes;
      }, save: ({ bytes }, options) => { output = bytes; return writeFile(destination, bytes, options); } });
      const name = await mix(request.tracks, { signal: controller.signal, normalize: request.normalize });
      return { cancelled: false, name, ...(saveToGallery ? { gallerySaved: await recordGallery(output, { kind: 'audio',
        label: name, source: 'mix', ...(origin ? { originSession: origin } : {}),
        parents: request.tracks.map(track => selected.get(track.id)?.gallery).filter(Boolean),
          settings: { tracks: JSON.stringify(request.tracks.map(({ id, offsetMs, gain, loopMs }) =>
            ({ source: selected.get(id)?.gallery ?? null, offsetMs: offsetMs ?? 0, gain: gain ?? 1, loopMs: loopMs ?? null }))),
          normalize: request.normalize } }, controller.signal) } : {}) };
    } catch (error) {
      if (controller.signal.aborted) return { cancelled: true };
      throw error;
    } finally { if (active === controller) active = null; }
  });
  ipcMain.handle('ataraxia:audio-mix:separate', async (event, request) => {
    const window = trusted(event);
    const guided = request?.referenceId !== undefined;
    if (active || !request || Object.keys(request).some(key => !['id', 'stem', 'referenceId', 'interferenceId'].includes(key))
        || !selected.has(request.id) || (guided
          ? !selected.has(request.referenceId) || request.id === request.referenceId || !['reference', 'residual'].includes(request.stem)
            || (request.interferenceId !== undefined && (!selected.has(request.interferenceId)
              || [request.id, request.referenceId].includes(request.interferenceId)))
          : request.interferenceId !== undefined || !AUDIO_STEMS.includes(request.stem))) throw new TypeError('Invalid separation request.');
    const controller = new AbortController(); active = controller;
    try {
      const destination = await chooseDestination(window, request.stem);
      controller.signal.throwIfAborted();
      if (!destination) return { cancelled: true };
      const ports = { readAuthorized: async (id, options) => {
        const source = selected.get(id);
        if (!source) throw new Error('Audio source is no longer authorized.');
        return typeof source === 'string' ? readFile(source, options) : (await readGallery(source.gallery, options)).bytes;
      }, save: (bytes, options) => writeFile(destination, bytes, options) };
      const separate = guided ? createAudioReferenceSeparation(ports) : createAudioStemSeparation(ports);
      const name = await separate(request, { signal: controller.signal });
      return { cancelled: false, name };
    } catch (error) {
      if (controller.signal.aborted) return { cancelled: true };
      throw error;
    } finally { if (active === controller) active = null; }
  });
  ipcMain.handle('ataraxia:audio-mix:cancel', event => { trusted(event); active?.abort(); });
  ipcMain.handle('ataraxia:audio-mix:effect', async (event, settings) => {
    const window = trusted(event);
    const { saveToGallery: choice, originSession, ...effect } = settings ?? {};
    const saveToGallery = galleryChoice(choice);
    const origin = saveToGallery ? await authorizeAudioOrigin(originSession, authorizeOrigin) : null;
    if (active) throw new Error('Audio processing is busy.');
    const controller = new AbortController(); active = controller;
    try {
      const destination = await chooseDestination(window);
      controller.signal.throwIfAborted();
      if (!destination) return { cancelled: true };
      let output;
      const generate = createSoundEffectGeneration({ save: (bytes, options) => { output = bytes; return writeFile(destination, bytes, options); } });
      const name = await generate(effect, { signal: controller.signal });
      const observation = inspectAudioOutput(output, { loop: effect.loop });
      return { cancelled: false, name, observation, ...(saveToGallery ? { gallerySaved: await recordGallery(output, { kind: 'audio',
        label: name, source: 'effect', modelId: 'Ataraxia', ...(origin ? { originSession: origin } : {}), settings: effect }, controller.signal) } : {}) };
    } catch (error) {
      if (controller.signal.aborted) return { cancelled: true };
      throw error;
    } finally { if (active === controller) active = null; }
  });
  return () => {
    active?.abort(); selected.clear();
    for (const channel of ['select', 'gallery', 'restore', 'forget-gallery', 'run', 'separate', 'cancel', 'effect']) ipcMain.removeHandler('ataraxia:audio-mix:' + channel);
  };
}
