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
    createDestination: () => 'managed', confirmFileAction: async () => true,
    searchFiles: { list: async () => [{ id: 'file-id', name: 'sample' }],
      resolve: async id => { if (id !== 'file-id') throw new Error('Unknown file'); return 'discovered'; } },
    chooseFile: async () => { effects.push('choose'); return 'selected'; },
    inspectFile: async (file, options) => { effects.push('inspect:' + file); if (options) effects.push(options.kind); },
    confirmRemove: async () => { effects.push('confirm'); return false; },
    catalog: { list: async () => [{ ...model, locations: [{ ref: 'external', owned: false }] }],
      copyLocation: async (...args) => effects.push(args), removeLocation: async (...args) => effects.push(args),
      moveLocation: async (...args) => effects.push(args),
      select: async request => ({ model, reason: request.mode }), register: async (metadata, file) => {
        effects.push('register:' + file); if (metadata.capabilities.includes('image-lora')) effects.push('lora');
        return { id: metadata.id, duplicate: false };
    }, unregister: async () => effects.push('unregister') }
  });
  const handle = name => handlers.get('ataraxia:media-models:' + name);
  const input = { label: 'sample', version: '1', license: 'test', ram_bytes: 1, vram_bytes: 1, quality: 50, speed: 50 };
  await assert.rejects(handle('register')({ ...event, sender: { id: 2 } }, input));
  await assert.rejects(handle('register')(event, { ...input, ram_bytes: -1 }), TypeError);
  assert.deepEqual(effects, []);
  assert.equal((await handle('register')(event, input)).id, 'model-123');
  assert.deepEqual(effects, ['choose', 'inspect:selected', 'register:selected']);
  assert.equal((await handle('files')(event))[0].id, 'file-id');
  await assert.rejects(handle('register')(event, { ...input, fileId: 'other' }));
  await handle('register')(event, { ...input, fileId: 'file-id' });
  assert.deepEqual(effects.slice(-2), ['inspect:discovered', 'register:discovered']);
  await assert.rejects(handle('register')(event, { ...input, kind: 'arbitrary' }), TypeError);
  await handle('register')(event, { ...input, kind: 'lora' });
  assert.deepEqual(effects.slice(-5), ['choose', 'inspect:selected', 'lora', 'register:selected', 'lora']);
  assert.equal((await handle('unregister')(event, model.id)).cancelled, true);
  assert.equal(effects.at(-1), 'confirm');
  assert.deepEqual((await handle('list')(event))[0].locations, [{ index: 0, owned: false }]);
  assert.equal((await handle('copy')(event, { id: model.id, index: 0 })).cancelled, false);
  assert.deepEqual(effects.at(-1), [model.id, 'external', 'managed']);
  await assert.rejects(handle('move')(event, { id: model.id, index: 0 }), /External/u);
  await handle('removeLocation')(event, { id: model.id, index: 0 });
  assert.deepEqual(effects.at(-1), [model.id, 'external', { deleteFile: false }]);
  await assert.rejects(handle('select')(event, { mode: 'custom', ram_bytes: 1, vram_bytes: 1 }), TypeError);
  assert.equal((await handle('select')(event, { mode: 'balanced', ram_bytes: 1, vram_bytes: 1 })).model.id, model.id);
  dispose();
  assert.equal(handlers.size, 0);
});
