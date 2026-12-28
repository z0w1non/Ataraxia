import test from 'node:test';
import assert from 'node:assert/strict';
import { registerRemoteMediaIpc } from '../../src/electron/remote-media-ipc.js';

test('外部媒体 IPC は送信元と内容の上限を検査する', async () => {
  const handlers = new Map(), window = { webContents: { id: 1, getURL: () => 'app://local' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'app://local' } };
  let calls = 0;
  const dispose = registerRemoteMediaIpc({ ipcMain: { handle: (name, fn) => handlers.set(name, fn),
    removeHandler: name => handlers.delete(name) }, getMainWindow: () => window,
    createRuntime: authorize => ({ async start(input) { calls++; return authorize(input); }, async inspect() {} }),
    confirm: async (_window, details) => details.operation === 'submit' });
  const submit = handlers.get('ataraxia:remote-media:submit');
  await assert.rejects(submit({ ...event, sender: { id: 2 } }, { payload: {} }));
  await assert.rejects(submit(event, { payload: { text: 'x'.repeat(16001) } }));
  assert.equal(calls, 0);
  assert.equal(await submit(event, { payload: {} }), true);
  dispose(); assert.equal(handlers.size, 0);
});
