import test from 'node:test';
import assert from 'node:assert/strict';
import { registerSetupAcquisitionQueue } from '../../src/electron/setup-acquisition-queue-ipc.js';
import { createAcquisitionRecovery } from '../../src/application/acquisition-recovery.js';
import { curatedTextModels } from '../../src/domain/curated-text-models.js';

test('セットアップの待機取得は信頼済み候補だけを記録し、送信元と取消を検証する', async () => {
  const handlers = new Map(); let data = null;
  const recovery = createAcquisitionRecovery({ read: async () => data, write: async value => { data = value; } });
  const window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  const dispose = registerSetupAcquisitionQueue({
    ipcMain: { handle: (name, fn) => handlers.set(name, fn), removeHandler: name => handlers.delete(name) },
    getMainWindow: () => window, recovery, getDirectory: () => 'models', getDestination: () => 'media',
    getBackendDestination: () => 'runtime', inspectBackend: async () => false, installBackend: async () => {},
    acquireText: async () => {}, acquireAsset: async () => {}, createId: () => 'token',
  });
  const stage = handlers.get('ataraxia:setup-queue:stage');
  await assert.rejects(stage({ ...event, sender: { id: 2 } }, []));
  await assert.rejects(stage(event, [{ type: 'asset', value: 'unknown', job: 'x' }]));
  const token = await stage(event, [{ type: 'model', value: 0, select: true, job: 'model:0' },
    { type: 'library', value: 'llama-cpp', job: 'library:llama-cpp' }]);
  assert.equal(data.records[0].key, 'setup:model:' + curatedTextModels[0].sha256);
  await handlers.get('ataraxia:setup-queue:finish')(event, token, 'model:0');
  assert.equal(data.records.length, 1);
  await handlers.get('ataraxia:setup-queue:release')(event, token, true);
  assert.deepEqual(data.records, []);
  dispose(); assert.equal(handlers.size, 0);
});
