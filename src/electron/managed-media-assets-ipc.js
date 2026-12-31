import { managedMediaAssetIds, mediaModelAssets, resolveManagedMediaAsset } from '../domain/media-backend-assets.js';
import { setupCompanionAssets } from '../domain/initial-setup-plan.js';

const id = 'comfyui-nvidia';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
const channels = ['status', 'install', 'repair', 'cancel', 'cancel-asset', 'register'];
function assetId(value = id) {
  if (!managedMediaAssetIds.includes(value)) throw new TypeError('Unknown media asset.');
  return value;
}

// 配布元と保存先は Main が固定し、画面からの URL やコマンドを受け取らない。
export function registerManagedMediaAssetsIpc({ ipcMain, getMainWindow, createInstaller, registerModel, isRegistered, recovery, getDestination }) {
  if (![getMainWindow, createInstaller].every(port => typeof port === 'function')) {
    throw new TypeError('Managed media IPC ports are required.');
  }
  const active = new Map();
  const origin = id => new URL(resolveManagedMediaAsset(id).url).origin;
  // 明示的な取得・修復操作の対象だけを許可する。生成処理からの暗黙の取得は許可しない。
  const installer = createInstaller({ authorize: asset => active.has(asset.id) });
  const identityOf = asset => JSON.stringify([asset.version, asset.sha256, asset.url, getDestination?.(asset.id) ?? null]);
  function trusted(event) {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted media sender.');
    return window;
  }
  ipcMain.handle('ataraxia:media-assets:status', async (event, requestedId) => {
    trusted(event);
    const selected = assetId(requestedId);
    const asset = resolveManagedMediaAsset(selected);
    const metadata = { availableVersion: asset.version, bytes: asset.bytes, expandedBytes: asset.expandedBytes, license: asset.license };
    if (active.has(selected)) return { ...metadata, busy: true, progress: active.get(selected).progress ?? null };
    try {
      const result = await installer.reconcile?.(selected, { statusOnly: true })
        ?? await installer.inspect(selected, { reportIntegrity: true, statusOnly: true });
      const model = mediaModelAssets.find(item => item.id === selected && ['transcription', 'embedding'].includes(item.kind));
      const registered = result && model && isRegistered ? await isRegistered(model.kind, result.directory, asset.entry) : null;
      const resumeId = result ? null : await installer.partial?.(selected) ?? null;
      return { ...metadata, busy: false, installed: Boolean(result), registered, version: result?.version ?? null, resumeId };
    } catch (error) {
      return { ...metadata, busy: false, installed: false,
        ...(error?.code === 'ASSET_INTEGRITY_FAILED' || error instanceof SyntaxError ? { needsRepair: true } : { unavailable: true }) };
    }
  });
  const installAsset = async (event, resumeId, requestedId, token, repair = false, restoring = false, registerCompanion = false) => {
    const window = restoring ? getMainWindow() : trusted(event);
    const selected = assetId(requestedId);
    if (resumeId !== undefined && (typeof resumeId !== 'string' || !uuid.test(resumeId))) throw new TypeError('Invalid resume ID.');
    if (token !== undefined && (typeof token !== 'string' || !uuid.test(token))) throw new TypeError('Invalid operation token.');
    if (active.has(selected) || (!restoring && (active.size >= 3 || [...active.keys()].some(id => origin(id) === origin(selected))))) return { ok: false, code: 'ASSET_BUSY' };
    const controller = new AbortController();
    const entry = { controller, token, selected, progress: null };
    active.set(selected, entry);
    const sendProgress = progress => {
      if (!window.isDestroyed()) {
        try { window.webContents.send('ataraxia:media-assets:progress', { ...progress, assetId: selected }); }
        catch { /* 進捗通知先は既に閉じている場合がある。 */ }
      }
    };
    try {
      const asset = resolveManagedMediaAsset(selected);
      const perform = async signal => {
        const result = await installer(selected, { signal, resumeId, repair, keepPartial: true, onProgress: progress => {
        entry.progress = progress;
        if (progress.phase !== 'complete') sendProgress(progress);
        } });
        const model = mediaModelAssets.find(item => item.id === selected && ['transcription', 'embedding'].includes(item.kind));
        if (registerCompanion && setupCompanionAssets.includes(selected) && model && registerModel) {
          await registerModel(model.kind, result.directory, { select: true, companion: true, file: asset.entry });
        }
        return result;
      };
      const result = recovery ? await recovery.run({ key: 'media:' + selected, kind: 'media',
        identity: identityOf(asset), origin: new URL(asset.url).origin, payload: { id: selected, repair, registerCompanion }
      }, perform, { signal: controller.signal }) : await perform(controller.signal);
      sendProgress({ phase: 'complete' });
      return { ok: true, version: result.version };
    } catch (error) {
      sendProgress({ phase: 'failed' });
      return { ok: false, code: controller.signal.aborted ? 'CANCELLED' : error?.code ?? 'ASSET_INSTALL_FAILED',
        resumeId: typeof error?.resumeId === 'string' && uuid.test(error.resumeId) ? error.resumeId : undefined };
    } finally { active.delete(selected); }
  };
  ipcMain.handle('ataraxia:media-assets:install', (event, resumeId, requestedId, token, setup = false) =>
    installAsset(event, resumeId, requestedId, token, false, false, setup === true));
  ipcMain.handle('ataraxia:media-assets:repair', (event, requestedId) => installAsset(event, undefined, requestedId, undefined, true));
  ipcMain.handle('ataraxia:media-assets:cancel', async (event, token) => {
    trusted(event);
    for (const entry of active.values()) if (entry.token === token) {
      await recovery?.cancel('media:' + entry.selected); entry.controller.abort();
    }
  });
  ipcMain.handle('ataraxia:media-assets:cancel-asset', async (event, requestedId) => {
    trusted(event);
    const selected = assetId(requestedId);
    if (!active.has(selected)) return false;
    await recovery?.cancel('media:' + selected); active.get(selected)?.controller.abort();
    return true;
  });
  ipcMain.handle('ataraxia:media-assets:register', async (event, requestedId, select = false) => {
    trusted(event);
    const model = mediaModelAssets.find(item => item.id === requestedId && ['transcription', 'embedding'].includes(item.kind));
    if (!model || typeof registerModel !== 'function') throw new TypeError('Unsupported model registration.');
    if (active.has(requestedId)) throw new Error('Media asset installation is active.');
    const installed = await installer.inspect(model.id);
    if (!installed) throw new Error('Model is not installed.');
    return select === true || select === 'companion'
      ? registerModel(model.kind, installed.directory, { select: true, companion: select === 'companion', file: resolveManagedMediaAsset(model.id).entry })
      : registerModel(model.kind, installed.directory);
  });
  recovery?.register('media', async record => {
    const selected = assetId(record.payload?.id), asset = resolveManagedMediaAsset(selected);
    if (record.key !== 'media:' + selected || record.identity !== identityOf(asset)
        || record.origin !== new URL(asset.url).origin) throw new Error('Acquisition identity changed.');
    const resumeId = await installer.partial?.(selected) ?? undefined;
    return installAsset(null, resumeId, selected, undefined, record.payload?.repair === true, true, record.payload?.registerCompanion === true);
  });
  const dispose = () => {
    for (const entry of active.values()) entry.controller.abort();
    for (const channel of channels) ipcMain.removeHandler('ataraxia:media-assets:' + channel);
  };
  dispose.resumeSetup = async id => {
    const result = await installAsset(null, await installer.partial?.(assetId(id)) ?? undefined, id, undefined, false, true, true);
    if (!result.ok) throw Object.assign(new Error('Setup asset installation failed.'), { code: result.code });
  };
  return dispose;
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
