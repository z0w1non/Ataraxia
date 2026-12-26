import test from 'node:test';
import assert from 'node:assert/strict';
import { registerManagedMediaAssetsIpc } from '../../src/electron/managed-media-assets-ipc.js';

test('固定資産の IPC は信頼済み画面、許可、取消と再開 ID を検証する', async () => {
  const handlers = new Map(), messages = [];
  const window = { isDestroyed: () => false, webContents: { id: 4, getURL: () => 'file:///app',
    send: (_channel, value) => messages.push(value) } };
  const event = { sender: { id: 4 }, senderFrame: { parent: null, url: 'file:///app' } };
  let authorize, calls = 0, finish;
  const dispose = registerManagedMediaAssetsIpc({
    ipcMain: { handle: (name, fn) => handlers.set(name, fn), removeHandler: name => handlers.delete(name) },
    getMainWindow: () => window, confirm: async () => false,
    createInstaller: ports => {
      authorize = ports.authorize;
      const install = async (_id, options) => {
        calls++;
        options.onProgress({ phase: 'acquisition', bytes: 1, total: 2 });
        return new Promise((_resolve, reject) => {
          finish = () => reject(Object.assign(new Error('stopped'), { resumeId: '12345678-1234-4234-8234-123456789abc' }));
          options.signal.addEventListener('abort', finish, { once: true });
        });
      };
      install.inspect = async () => null;
      return install;
    }
  });
  const handle = name => handlers.get('ataraxia:media-assets:' + name);
  assert.equal(await authorize({}), false);
  assert.equal((await handle('status')(event)).installed, false);
  await assert.rejects(handle('install')({ ...event, sender: { id: 5 } }));
  await assert.rejects(handle('install')(event, '../other'), TypeError);
  assert.equal(calls, 0);
  const pending = handle('install')(event);
  assert.equal((await handle('install')(event)).code, 'ASSET_BUSY');
  assert.equal((await handle('status')(event)).busy, true);
  await handle('cancel')(event);
  assert.deepEqual(await pending, { ok: false, code: 'CANCELLED', resumeId: '12345678-1234-4234-8234-123456789abc' });
  assert.equal(messages.length, 1);
  dispose();
  assert.equal(handlers.size, 0);
});
