import test from 'node:test';
import assert from 'node:assert/strict';
import { registerMediaModelCatalogIpc } from '../../src/electron/media-model-catalog-ipc.js';

test('モデル登録 IPC は選択されたファイルだけを検査し、解除時に確認する', async () => {
  const handlers = new Map(), effects = [];
  const window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  const model = { id: 'model-123', label: 'sample', version: '1', license: 'test', sha256: 'a'.repeat(64),
    bytes: 4, ram_bytes: 1, vram_bytes: 1, quality: 50, speed: 50 };
  const dispose = registerMediaModelCatalogIpc({
    ipcMain: { handle: (name, fn) => handlers.set(name, fn), removeHandler: name => handlers.delete(name) },
    getMainWindow: () => window, createId: () => '123',
    chooseFile: async () => { effects.push('choose'); return 'selected'; },
    inspectFile: async file => { effects.push('inspect:' + file); },
    confirmRemove: async () => { effects.push('confirm'); return false; },
    catalog: { list: async () => [model], register: async (metadata, file) => {
      effects.push('register:' + file); return { id: metadata.id, duplicate: false };
    }, unregister: async () => effects.push('unregister') }
  });
  const handle = name => handlers.get('ataraxia:media-models:' + name);
  const input = { label: 'sample', version: '1', license: 'test', ram_bytes: 1, vram_bytes: 1, quality: 50, speed: 50 };
  await assert.rejects(handle('register')({ ...event, sender: { id: 2 } }, input));
  await assert.rejects(handle('register')(event, { ...input, ram_bytes: -1 }), TypeError);
  assert.deepEqual(effects, []);
  assert.equal((await handle('register')(event, input)).id, 'model-123');
  assert.deepEqual(effects, ['choose', 'inspect:selected', 'register:selected']);
  assert.equal((await handle('unregister')(event, model.id)).cancelled, true);
  assert.equal(effects.at(-1), 'confirm');
  assert.equal((await handle('list')(event))[0].locations, undefined);
  dispose();
  assert.equal(handlers.size, 0);
});
