// 実行環境の検査と接続選択は Main の既存サービスに委ねる。
export function registerInitialSetupIpc({ ipcMain, getMainWindow, inspectBackends, quoteBackends, selectBackend, getDirectory,
  listStoredModels, selectTextModel, getStandardMediaDirectories, installBackends, getRevisions }) {
  const installations = new Map();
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
  ipcMain.handle('ataraxia:initial-setup:revisions', event => { trusted(event); return getRevisions?.() ?? {}; });
  ipcMain.handle('ataraxia:initial-setup:install', async (event, backend, token) => {
    trusted(event);
    if (!Object.hasOwn(installBackends ?? {}, backend) || typeof token !== 'string'
        || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(token)) throw new TypeError('Invalid setup installation.');
    if (installations.size) throw new Error('A backend installation is in progress.');
    const controller = new AbortController(); installations.set(token, controller);
    try { return await installBackends[backend]({ signal: controller.signal }); }
    finally { installations.delete(token); }
  });
  ipcMain.handle('ataraxia:initial-setup:cancel-install', (event, token) => {
    trusted(event); installations.get(token)?.abort();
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
  ipcMain.handle('ataraxia:initial-setup:stored-models', async event => {
    trusted(event);
    return listStoredModels();
  });
  ipcMain.handle('ataraxia:initial-setup:standard-media-directories', event => {
    trusted(event); return getStandardMediaDirectories();
  });
  ipcMain.handle('ataraxia:initial-setup:select-text', async (event, file) => {
    trusted(event);
    if (typeof file !== 'string') throw new TypeError('Invalid model file.');
    return selectTextModel(file);
  });
  return () => {
    ipcMain.removeHandler('ataraxia:initial-setup:revisions');
    for (const controller of installations.values()) controller.abort();
    ipcMain.removeHandler('ataraxia:initial-setup:install');
    ipcMain.removeHandler('ataraxia:initial-setup:cancel-install');
    ipcMain.removeHandler('ataraxia:initial-setup:inspect');
    ipcMain.removeHandler('ataraxia:initial-setup:select');
    ipcMain.removeHandler('ataraxia:initial-setup:quote');
    ipcMain.removeHandler('ataraxia:initial-setup:stored-models');
    ipcMain.removeHandler('ataraxia:initial-setup:standard-media-directories');
    ipcMain.removeHandler('ataraxia:initial-setup:select-text');
  };
}
