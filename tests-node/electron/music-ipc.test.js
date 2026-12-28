import test from 'node:test';
import assert from 'node:assert/strict';
import { registerMusicIpc } from '../../src/electron/music-ipc.js';

test('楽曲操作は信頼した画面からだけ受け付け、取消では保存しない', async () => {
  const handlers = new Map(); let writes = 0;
  const ipcMain = { handle: (key, fn) => handlers.set(key, fn), removeHandler: key => handlers.delete(key) };
  const window = { webContents: { id: 1, getURL: () => 'app://test' } };
  const dispose = registerMusicIpc({ ipcMain, getMainWindow: () => window, generate: async () => ({ bytes: new Uint8Array() }),
    listStyles: async () => [], chooseDestination: async () => null, writeOutput: async () => { writes++; }, registerGenerated: async () => {} });
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'app://test' } };
  assert.throws(() => handlers.get('ataraxia:music:styles')({}));
  assert.deepEqual(await handlers.get('ataraxia:music:generate')(event, { music: {}, saveStems: false }), { cancelled: true });
  assert.equal(writes, 0); dispose(); assert.equal(handlers.size, 0);
});
