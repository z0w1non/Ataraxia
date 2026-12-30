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

import { registerInitialSetupIpc } from '../../src/electron/initial-setup-ipc.js';
test('初期設定の接続選択は信頼済み画面と導入済み実行環境に限定する', async () => {
  const handlers = new Map(), selected = [];
  const window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  const dispose = registerInitialSetupIpc({ ipcMain: { handle: (k, v) => handlers.set(k, v), removeHandler: k => handlers.delete(k) },
    getMainWindow: () => window, getDirectory: () => '/models',
    inspectBackends: { 'llama-cpp': async () => null, koboldcpp: async () => ({}) },
    selectBackend: id => selected.push(id) });
  const inspect = handlers.get('ataraxia:initial-setup:inspect'), select = handlers.get('ataraxia:initial-setup:select');
  await assert.rejects(inspect({ ...event, sender: { id: 2 } }, 'koboldcpp'));
  await assert.rejects(inspect(event, 'unknown'));
  assert.deepEqual(await inspect(event, 'llama-cpp'), { installed: false, directory: '/models' });
  await assert.rejects(select(event, 'llama-cpp'));
  await select(event, 'koboldcpp'); assert.deepEqual(selected, ['koboldcpp']);
  dispose(); assert.equal(handlers.size, 0);
});
