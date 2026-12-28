import test from 'node:test';
import assert from 'node:assert/strict';
import { registerTemporarySessionIpc } from '../../src/electron/temporary-session-ipc.js';

test('一時セッションIPCは信頼済み画面だけに操作を許可する', async () => {
  const handlers = new Map(), calls = [];
  const window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  const app = Object.fromEntries(['open', 'turn', 'stop', 'close'].map(name => [name, (...args) => calls.push([name, ...args])]));
  let available = false;
  const dispose = registerTemporarySessionIpc({ ipcMain: { handle: (name, fn) => handlers.set(name, fn),
    removeHandler: name => handlers.delete(name) }, getMainWindow: () => window, application: app, isModelAvailable: async () => available });
  const turn = handlers.get('ataraxia:temporary-session:turn');
  await assert.rejects(turn({ ...event, sender: { id: 2 } }, 'id', 'text'));
  await assert.rejects(turn(event, 'id', 'text'), /Model is unavailable/u);
  assert.deepEqual(calls, []);
  available = true;
  await turn(event, 'id', 'text', true); assert.deepEqual(calls, [['turn', 'id', 'text', { regenerate: true }]]);
  dispose(); assert.equal(handlers.size, 0);
});
