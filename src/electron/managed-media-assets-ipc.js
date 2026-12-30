import { managedMediaAssetIds, mediaModelAssets, resolveManagedMediaAsset } from '../domain/media-backend-assets.js';

const id = 'comfyui-nvidia';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
const channels = ['status', 'install', 'repair', 'cancel', 'register'];
function assetId(value = id) {
  if (!managedMediaAssetIds.includes(value)) throw new TypeError('Unknown media asset.');
  return value;
}

// 配布元と保存先は Main が固定し、画面からの URL やコマンドを受け取らない。
export function registerManagedMediaAssetsIpc({ ipcMain, getMainWindow, createInstaller, confirm, registerModel }) {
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
  ipcMain.handle('ataraxia:media-assets:status', async (event, requestedId) => {
    trusted(event);
    const selected = assetId(requestedId);
    if (active) return { busy: true };
    const result = await installer.inspect(selected);
    const resumeId = result ? null : await installer.partial?.(selected) ?? null;
    const asset = resolveManagedMediaAsset(selected);
    return { busy: false, installed: Boolean(result), version: result?.version ?? null,
      availableVersion: asset.version, bytes: asset.bytes, expandedBytes: asset.expandedBytes, license: asset.license, resumeId };
  });
  const installAsset = async (event, resumeId, requestedId, token, repair = false) => {
    const window = trusted(event);
    const selected = assetId(requestedId);
    if (resumeId !== undefined && (typeof resumeId !== 'string' || !uuid.test(resumeId))) throw new TypeError('Invalid resume ID.');
    if (token !== undefined && (typeof token !== 'string' || !uuid.test(token))) throw new TypeError('Invalid operation token.');
    if (active) return { ok: false, code: 'ASSET_BUSY' };
    const controller = new AbortController();
    active = { controller, token };
    try {
      const result = await installer(selected, { signal: controller.signal, resumeId, repair, keepPartial: !repair, onProgress: progress => {
        // 画面の破棄と送信が競合しても、取得・検証・切替の結果を変更しない。
        if (!window.isDestroyed()) {
          try { window.webContents.send('ataraxia:media-assets:progress', progress); }
          catch { /* 進捗通知先は既に閉じている場合がある。 */ }
        }
      } });
      return { ok: true, version: result.version };
    } catch (error) {
      return { ok: false, code: controller.signal.aborted ? 'CANCELLED' : error?.code ?? 'ASSET_INSTALL_FAILED',
        resumeId: typeof error?.resumeId === 'string' && uuid.test(error.resumeId) ? error.resumeId : undefined };
    } finally { if (active?.controller === controller) active = null; }
  };
  ipcMain.handle('ataraxia:media-assets:install', (event, resumeId, requestedId, token) => installAsset(event, resumeId, requestedId, token));
  ipcMain.handle('ataraxia:media-assets:repair', (event, requestedId) => installAsset(event, undefined, requestedId, undefined, true));
  ipcMain.handle('ataraxia:media-assets:cancel', async (event, token) => {
    trusted(event);
    if (active && active.token === token) active.controller.abort();
  });
  ipcMain.handle('ataraxia:media-assets:register', async (event, requestedId, select = false) => {
    trusted(event);
    const model = mediaModelAssets.find(item => item.id === requestedId && ['transcription', 'embedding'].includes(item.kind));
    if (!model || typeof registerModel !== 'function') throw new TypeError('Unsupported model registration.');
    if (active) throw new Error('Media asset installation is active.');
    const installed = await installer.inspect(model.id);
    if (!installed) throw new Error('Model is not installed.');
    return select === true
      ? registerModel(model.kind, installed.directory, { select: true, file: resolveManagedMediaAsset(model.id).entry })
      : registerModel(model.kind, installed.directory);
  });
  return () => {
    active?.controller.abort();
    for (const channel of channels) ipcMain.removeHandler('ataraxia:media-assets:' + channel);
  };
}

export function registerComfyManagementIpc({ ipcMain, getMainWindow, manager, confirm }) {
  if (![getMainWindow, confirm, manager?.status, manager?.start, manager?.stop, manager?.restart]
    .every(port => typeof port === 'function')) throw new TypeError('Backend management ports are required.');
  const trusted = event => {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted backend sender.');
    return window;
  };
  ipcMain.handle('ataraxia:comfy-management:status', event => { trusted(event); return manager.status(); });
  ipcMain.handle('ataraxia:comfy-management:action', async (event, action) => {
    const window = trusted(event);
    if (!['start', 'stop', 'restart'].includes(action)) throw new TypeError('Invalid backend action.');
    if (!await confirm(window, action)) return { cancelled: true };
    return { cancelled: false, status: await manager[action]() };
  });
  return () => {
    ipcMain.removeHandler('ataraxia:comfy-management:status');
    ipcMain.removeHandler('ataraxia:comfy-management:action');
  };
}
