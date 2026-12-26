export function registerGuiBackgroundIpc({ ipcMain, getMainWindow, application }) {
  const operations = ['get', 'getThumbnail', 'getMedia', 'importImages', 'addFolder', 'removeFolder', 'selectImage', 'getScoped', 'setScoped',
    'getTags', 'saveTags', 'setAutoTag', 'proposeTags', 'cancelTags', 'chooseTagged'];
  for (const operation of operations) {
    ipcMain.handle(`ataraxia:gui-background:${operation}`, (event, value) => {
      const window = getMainWindow();
      if (!window || event?.sender?.id !== window.webContents.id
          || event?.senderFrame?.url !== window.webContents.getURL() || event?.senderFrame?.parent !== null) {
        throw new Error('Untrusted background IPC sender.');
      }
      return application[operation](value);
    });
  }
  return () => operations.forEach((operation) => ipcMain.removeHandler(`ataraxia:gui-background:${operation}`));
}
