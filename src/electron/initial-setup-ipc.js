// 実行環境の検査と接続選択は Main の既存サービスに委ねる。
export function registerInitialSetupIpc({ ipcMain, getMainWindow, inspectBackends, selectBackend, getDirectory }) {
  const trusted = event => {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted setup sender.');
  };
  ipcMain.handle('ataraxia:initial-setup:inspect', async (event, backend) => {
    trusted(event);
    if (!Object.hasOwn(inspectBackends, backend)) throw new TypeError('Unknown local backend.');
    const installation = await inspectBackends[backend]();
    return { installed: Boolean(installation), directory: getDirectory() };
  });
  ipcMain.handle('ataraxia:initial-setup:select', async (event, backend) => {
    trusted(event);
    if (!Object.hasOwn(inspectBackends, backend)) throw new TypeError('Unknown local backend.');
    if (!await inspectBackends[backend]()) throw new Error('Local backend is not installed.');
    return selectBackend(backend);
  });
  return () => {
    ipcMain.removeHandler('ataraxia:initial-setup:inspect');
    ipcMain.removeHandler('ataraxia:initial-setup:select');
  };
}
