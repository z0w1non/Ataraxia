export function registerTemporarySessionIpc({ ipcMain, getMainWindow, application, isModelAvailable }) {
  if (typeof isModelAvailable !== 'function') throw new TypeError('Model availability check is required.');
  const owned = new Set();
  function trusted(event) {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted temporary session sender.');
  }
  const channels = {
    open: async (event, input) => {
      trusted(event);
      const result = await application.open(input);
      owned.add(result.id);
      event.sender.once?.('destroyed', () => {
        if (owned.delete(result.id)) void application.close(result.id).catch(() => {});
      });
      return result;
    },
    turn: async (event, id, request, regenerate = false) => {
      trusted(event);
      if (!await isModelAvailable()) throw Object.assign(new Error('Model is unavailable.'), { code: 'MODEL_UNAVAILABLE' });
      return application.turn(id, request, { regenerate });
    },
    stop: (event, id) => { trusted(event); return application.stop(id); },
    details: (event, id) => { trusted(event); return application.details(id); },
    close: (event, id) => { trusted(event); owned.delete(id); return application.close(id); }
  };
  for (const [name, handler] of Object.entries(channels)) ipcMain.handle('ataraxia:temporary-session:' + name, handler);
  return () => { for (const name of Object.keys(channels)) ipcMain.removeHandler('ataraxia:temporary-session:' + name); };
}
