import test from 'node:test';
import assert from 'node:assert/strict';
import { registerTextModelAcquisitionIpc } from '../../src/electron/text-model-acquisition-ipc.js';
import { connectTextModelAcquisition } from '../../src/electron/text-model-acquisition-ui.js';

test('モデル取得画面は必要な操作要素が欠ける場合に接続しない', () => {
  assert.throws(() => connectTextModelAcquisition({ document: { querySelector: () => null }, api: {} }), TypeError);
});

test('モデル取得IPCは信頼しない送信元を拒否し終了時に登録を解除する', () => {
  const handlers = new Map();
  const window = { webContents: { id: 1, getURL: () => 'app://main' } };
  let cancelled = false;
  const dispose = registerTextModelAcquisitionIpc({ ipcMain: {
    handle: (name, handler) => handlers.set(name, handler), removeHandler: name => handlers.delete(name),
  }, getMainWindow: () => window, acquisition: { list: () => ['model'], cancel: () => { cancelled = true; } } });
  const list = handlers.get('ataraxia:text-models:list');
  assert.throws(() => list({ sender: { id: 2 }, senderFrame: { parent: null, url: 'app://main' } }), /Untrusted/u);
  assert.deepEqual(list({ sender: { id: 1 }, senderFrame: { parent: null, url: 'app://main' } }), ['model']);
  dispose();
  assert.equal(cancelled, true);
  assert.equal(handlers.size, 0);
});
