import test from 'node:test';
import assert from 'node:assert/strict';
import { registerGuiBackgroundIpc } from '../../src/electron/gui-background-ipc.js';
import { createGuiBackgroundPicker } from '../../src/electron/gui-background-picker.js';

test('背景ピッカーはファイルとフォルダを分け、取消を空の選択にする', async () => {
  const calls = [];
  const results = [{ canceled: false, filePaths: ['a.png', 'b.jpg'] }, { canceled: true, filePaths: [] },
    { canceled: false, filePaths: ['folder'] }];
  const picker = createGuiBackgroundPicker({ dialog: { showOpenDialog: async (owner, options) => {
    calls.push({ owner, options }); return results.shift();
  } }, getMainWindow: () => 'window', realpath: async (value) => `resolved:${value}` });
  assert.deepEqual(await picker.selectFiles(), ['a.png', 'b.jpg']);
  assert.equal(await picker.selectFolder(), '');
  assert.equal(await picker.selectFolder(), 'resolved:folder');
  assert.deepEqual(calls.map(({ options }) => options.properties), [['openFile', 'multiSelections'], ['openDirectory'], ['openDirectory']]);
  assert.ok(calls.every(({ owner }) => owner === 'window'));
});

test('背景IPCはメインウィンドウのトップフレームだけを許可する', () => {
  const handlers = new Map();
  const ipcMain = { handle: (key, fn) => handlers.set(key, fn), removeHandler: (key) => handlers.delete(key) };
  const dispose = registerGuiBackgroundIpc({ ipcMain, getMainWindow: () => ({ webContents: { id: 1, getURL: () => 'file:///app' } }),
    application: { selectImage: (id) => id } });
  const select = handlers.get('ataraxia:gui-background:selectImage');
  assert.equal(select({ sender: { id: 1 }, senderFrame: { url: 'file:///app', parent: null } }, 'one'), 'one');
  assert.throws(() => select({ sender: { id: 2 }, senderFrame: { url: 'file:///app', parent: null } }, 'one'));
  assert.throws(() => select({ sender: { id: 1 }, senderFrame: { url: 'file:///app', parent: {} } }, 'one'));
  dispose();
  assert.equal(handlers.size, 0);
});
