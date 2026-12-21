import test from 'node:test';
import assert from 'node:assert/strict';
import { registerRoleplayIpc } from '../../src/electron/roleplay-ipc.js';

test('ロールプレイIPCはメイン画面以外の送信元を拒否する', async () => {
  const handlers = new Map();
  const ipcMain = { handle: (key, handler) => handlers.set(key, handler), removeHandler: (key) => handlers.delete(key) };
  const dispose = registerRoleplayIpc({ ipcMain, getMainWindow: () => ({ webContents: { id: 1, getURL: () => 'file:///app' } }),
    application: { list: () => ['ok'] }, chooseIcon: () => null });
  const handler = handlers.get('ataraxia:roleplay:list');
  assert.throws(() => handler({ sender: { id: 2 }, senderFrame: { url: 'file:///app', parent: null } }));
  assert.deepEqual(handler({ sender: { id: 1 }, senderFrame: { url: 'file:///app', parent: null } }), ['ok']);
  dispose();
  assert.equal(handlers.size, 0);
});
