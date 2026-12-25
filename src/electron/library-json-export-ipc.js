export function registerLibraryJsonExportIpc({ ipcMain, getMainWindow, exportLibrary }) {
  const channel = 'ataraxia:library:export-json';
  ipcMain.handle(channel, async (event, input) => {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted library sender.');
    return exportLibrary(input);
  });
  return () => ipcMain.removeHandler(channel);
}
