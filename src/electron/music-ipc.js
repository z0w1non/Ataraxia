import { inspectAudioOutput } from '../domain/audio-waveform.js';
import { authorizeAudioOrigin } from './media-origin-authorization.js';

export function registerMusicIpc({ ipcMain, getMainWindow, generate, listStyles, chooseDestination, writeOutput, registerGenerated, authorizeOrigin } = {}) {
  if (![getMainWindow, generate, listStyles, chooseDestination, writeOutput, registerGenerated].every(p => typeof p === 'function')) {
    throw new TypeError('Music ports are required.');
  }
  let active;
  function trusted(event) {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted music sender.');
    return window;
  }
  ipcMain.handle('ataraxia:music:styles', event => { trusted(event); return listStyles(); });
  ipcMain.handle('ataraxia:music:cancel', event => { trusted(event); active?.abort(); });
  ipcMain.handle('ataraxia:music:generate', async (event, request) => {
    const window = trusted(event);
    const part = request?.part ?? 'mix';
    if (active || !request || typeof request.saveStems !== 'boolean' || Object.keys(request)
      .some(k => !['music', 'vocal', 'part', 'saveStems', 'originSession'].includes(k))
      || !['mix', 'harmony', 'bass', 'melody'].includes(part) || (part !== 'mix' && request.vocal != null)) throw new TypeError('Invalid music request.');
    const origin = request.saveStems ? await authorizeAudioOrigin(request.originSession, authorizeOrigin) : null;
    if (active) throw new Error('Music generation is busy.');
    const controller = new AbortController(); active = controller;
    try {
      const destination = await chooseDestination(window);
      controller.signal.throwIfAborted();
      if (!destination) return { cancelled: true };
      const output = await generate({ music: request.music, vocal: request.vocal }, { signal: controller.signal });
      controller.signal.throwIfAborted();
      const bytes = part === 'mix' ? output.bytes : output.stems[part];
      if (!bytes) throw new Error('Music part is unavailable.');
      const observation = inspectAudioOutput(bytes, { loop: request.music?.loop === true });
      const name = await writeOutput(destination, bytes, { signal: controller.signal });
      let stemsSaved = 0, gallerySaved = false;
      if (request.saveStems) {
        const { prompt, ...settings } = request.music;
        const metadata = { kind: 'music', label: name, source: 'music', modelId: 'Ataraxia', version: '1',
          prompt, ...(origin ? { originSession: origin } : {}),
          settings: { ...settings, ...(part !== 'mix' ? { stem: part } : {}), ...(request.vocal ? { vocal: JSON.stringify(request.vocal) } : {}) } };
        try { await registerGenerated(bytes, metadata, { signal: controller.signal }); gallerySaved = true; } catch { /* 出力ファイルは保持する。 */ }
        if (part !== 'mix') return { cancelled: false, name, stemsSaved, gallerySaved, observation };
        for (const [stem, bytes] of Object.entries(output.stems)) {
          controller.signal.throwIfAborted();
          try {
            await registerGenerated(bytes, { ...metadata, label: name + ' / ' + stem,
              settings: { ...settings, stem } }, { signal: controller.signal });
            stemsSaved++;
          } catch { /* 保存済みの出力と他のパートは保持する。 */ }
        }
      }
      return { cancelled: false, name, stemsSaved, gallerySaved, observation };
    } catch (error) { if (controller.signal.aborted) return { cancelled: true }; throw error; }
    finally { if (active === controller) active = null; }
  });
  return () => { active?.abort(); for (const key of ['styles', 'cancel', 'generate']) ipcMain.removeHandler('ataraxia:music:' + key); };
}
