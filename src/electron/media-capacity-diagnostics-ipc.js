export function registerMediaCapacityDiagnosticsIpc({ ipcMain, getMainWindow, observe, getPaths }) {
  if (![getMainWindow, observe, getPaths].every(port => typeof port === 'function')) {
    throw new TypeError('Media capacity diagnostic ports are required.');
  }
  const channel = 'ataraxia:diagnostics:media-capacity';
  ipcMain.handle(channel, async (event, ...args) => {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) {
      throw Object.assign(new Error('Untrusted diagnostic sender.'), { code: 'IPC_UNTRUSTED_SENDER' });
    }
    if (args.length) throw new TypeError('Diagnostic paths are determined by the application.');
    return observe(getPaths());
  });
  return () => ipcMain.removeHandler(channel);
}
