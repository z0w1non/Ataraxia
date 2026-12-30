// 実行環境の検査と接続選択は Main の既存サービスに委ねる。
export function registerInitialSetupIpc({ ipcMain, getMainWindow, inspectBackends, quoteBackends, selectBackend, getDirectory }) {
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
  ipcMain.handle('ataraxia:initial-setup:select', async (event, backend, profileId) => {
    trusted(event);
    if (!Object.hasOwn(inspectBackends, backend)) throw new TypeError('Unknown local backend.');
    if (profileId !== undefined && (typeof profileId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(profileId))) throw new TypeError('Invalid connection preset.');
    if (!await inspectBackends[backend]()) throw new Error('Local backend is not installed.');
    return selectBackend(backend, profileId);
  });
  ipcMain.handle('ataraxia:initial-setup:quote', async (event, backend) => {
    trusted(event);
    if (!Object.hasOwn(quoteBackends ?? {}, backend)) throw new TypeError('Unknown local backend.');
    return quoteBackends[backend]();
  });
  return () => {
    ipcMain.removeHandler('ataraxia:initial-setup:inspect');
    ipcMain.removeHandler('ataraxia:initial-setup:select');
    ipcMain.removeHandler('ataraxia:initial-setup:quote');
  };
}
