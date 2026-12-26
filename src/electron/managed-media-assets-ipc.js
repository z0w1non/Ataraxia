import { resolveMediaBackendAsset } from '../domain/media-backend-assets.js';

const id = 'comfyui-nvidia';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
const channels = ['status', 'install', 'cancel'];

// 配布元と保存先は Main が固定し、画面からの URL やコマンドを受け取らない。
export function registerManagedMediaAssetsIpc({ ipcMain, getMainWindow, createInstaller, confirm }) {
  if (![getMainWindow, createInstaller, confirm].every(port => typeof port === 'function')) {
    throw new TypeError('Managed media IPC ports are required.');
  }
  let active = null;
  const installer = createInstaller({ authorize: asset => confirm(getMainWindow(), asset) });
  function trusted(event) {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted media sender.');
    return window;
  }
  ipcMain.handle('ataraxia:media-assets:status', async event => {
    trusted(event);
    if (active) return { busy: true };
    const result = await installer.inspect(id);
    const asset = resolveMediaBackendAsset(id);
    return { busy: false, installed: Boolean(result), version: result?.version ?? null,
      availableVersion: asset.version, bytes: asset.bytes, expandedBytes: asset.expandedBytes, license: asset.license };
  });
  ipcMain.handle('ataraxia:media-assets:install', async (event, resumeId) => {
    const window = trusted(event);
    if (resumeId !== undefined && (typeof resumeId !== 'string' || !uuid.test(resumeId))) throw new TypeError('Invalid resume ID.');
    if (active) return { ok: false, code: 'ASSET_BUSY' };
    const controller = new AbortController();
    active = controller;
    try {
      const result = await installer(id, { signal: controller.signal, resumeId, keepPartial: true, onProgress: progress => {
        if (!window.isDestroyed()) window.webContents.send('ataraxia:media-assets:progress', progress);
      } });
      return { ok: true, version: result.version };
    } catch (error) {
      return { ok: false, code: controller.signal.aborted ? 'CANCELLED' : error?.code ?? 'ASSET_INSTALL_FAILED',
        resumeId: typeof error?.resumeId === 'string' && uuid.test(error.resumeId) ? error.resumeId : undefined };
    } finally { if (active === controller) active = null; }
  });
  ipcMain.handle('ataraxia:media-assets:cancel', async event => {
    trusted(event);
    active?.abort();
  });
  return () => {
    active?.abort();
    for (const channel of channels) ipcMain.removeHandler('ataraxia:media-assets:' + channel);
  };
}
