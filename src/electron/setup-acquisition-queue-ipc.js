import { curatedTextModels } from '../domain/curated-text-models.js';
import { managedMediaAssetIds, resolveManagedMediaAsset } from '../domain/media-backend-assets.js';

// 画面が順番待ちの間に終了しても、選択済みの取得を復元できるようにする。
export function registerSetupAcquisitionQueue({ ipcMain, getMainWindow, recovery, getDirectory, getDestination,
  getBackendDestination, inspectBackend, installBackend, acquireText, acquireAsset, createId }) {
  const groups = new Map();
  const backends = ['llama-cpp', 'koboldcpp'];
  function describe(type, value, select = false) {
    if (type === 'library' && backends.includes(value)) {
      return { key: 'setup:library:' + value, kind: 'setup-library',
        identity: JSON.stringify([value, getBackendDestination(value)]), origin: 'https://github.com',
        payload: { value, dependsOn: value === 'llama-cpp' ? 'llama:*' : 'koboldcpp:*' } };
    }
    if (type === 'model' && Number.isSafeInteger(value) && curatedTextModels[value]) {
      const model = curatedTextModels[value];
      return { key: 'setup:model:' + model.sha256, kind: 'setup-model',
        identity: JSON.stringify([model.url, model.sha256, getDirectory(), select]), origin: 'https://huggingface.co',
        payload: { value, select, dependsOn: 'text:' + model.sha256 } };
    }
    if (type === 'asset' && managedMediaAssetIds.includes(value)) {
      const asset = resolveManagedMediaAsset(value);
      return { key: 'setup:asset:' + value, kind: 'setup-asset',
        identity: JSON.stringify([asset.url, asset.sha256, getDestination(value)]), origin: new URL(asset.url).origin,
        payload: { value, dependsOn: 'media:' + value } };
    }
    throw new Error('Invalid setup acquisition.');
  }
  for (const type of ['library', 'model', 'asset']) recovery?.register('setup-' + type, async record => {
    const { value, select } = record.payload ?? {};
    const current = describe(type, value, select === true);
    if (record.key !== current.key || record.identity !== current.identity) throw new Error('Setup acquisition changed.');
    if (type === 'library') {
      if (!(await inspectBackend(value))) await installBackend(value);
    } else if (type === 'model') await acquireText(value, select === true);
    else await acquireAsset(value);
  });
  const trusted = event => {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted setup sender.');
  };
  const channels = ['stage', 'finish', 'release'];
  ipcMain.handle('ataraxia:setup-queue:stage', async (event, input) => {
    trusted(event);
    if (!recovery) return null;
    if (!Array.isArray(input) || input.length > 256) throw new Error('Invalid setup queue.');
    const specs = input.map(item => describe(item.type, item.value, item.select === true));
    const keys = specs.map(spec => spec.key);
    if (new Set(keys).size !== keys.length) throw new Error('Duplicate setup acquisition.');
    await recovery.stage(specs);
    const token = createId(); groups.set(token, new Map(input.map((item, index) => [item.job, keys[index]])));
    return token;
  });
  ipcMain.handle('ataraxia:setup-queue:finish', async (event, token, job) => {
    trusted(event);
    const group = groups.get(token), key = group?.get(job);
    if (!key) return;
    await recovery.finishStage(key); group.delete(job);
  });
  ipcMain.handle('ataraxia:setup-queue:release', async (event, token, cancelled) => {
    trusted(event);
    const group = groups.get(token); if (!group) return;
    groups.delete(token); await recovery.releaseStages([...group.values()], cancelled === true);
  });
  return () => { for (const channel of channels) ipcMain.removeHandler('ataraxia:setup-queue:' + channel); };
}
