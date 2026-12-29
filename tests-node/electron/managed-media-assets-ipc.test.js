import test from 'node:test';
import assert from 'node:assert/strict';
import { registerManagedMediaAssetsIpc, registerComfyManagementIpc } from '../../src/electron/managed-media-assets-ipc.js';

test('進捗通知先が閉じても取得処理の結果を失わない', async () => {
  const handlers = new Map();
  const window = { isDestroyed: () => false, webContents: { id: 4, getURL: () => 'file:///app',
    send: () => { throw new Error('WebContents destroyed'); } } };
  const event = { sender: { id: 4 }, senderFrame: { parent: null, url: 'file:///app' } };
  const dispose = registerManagedMediaAssetsIpc({
    ipcMain: { handle: (name, fn) => handlers.set(name, fn), removeHandler: name => handlers.delete(name) },
    getMainWindow: () => window, confirm: async () => true,
    createInstaller: () => async (_id, { onProgress }) => {
      onProgress({ phase: 'complete' });
      return { version: '1' };
    }
  });
  try {
    assert.deepEqual(await handlers.get('ataraxia:media-assets:install')(event), { ok: true, version: '1' });
  } finally { dispose(); }
});

test('取得済み音声認識と埋め込みだけを信頼済みの保存先で登録する', async () => {
  const handlers = new Map(), registrations = [];
  const window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  const dispose = registerManagedMediaAssetsIpc({
    ipcMain: { handle: (name, fn) => handlers.set(name, fn), removeHandler: name => handlers.delete(name) },
    getMainWindow: () => window, confirm: async () => false,
    createInstaller: () => Object.assign(async () => {}, { inspect: async id => id === 'kobold-whisper-small-q5' ? { directory: '/verified' } : null }),
    registerModel: async (...args) => { registrations.push(args); return { status: 'added' }; }
  });
  const register = handlers.get('ataraxia:media-assets:register');
  await assert.rejects(register(event, 'sdxl-base-1'));
  await assert.rejects(register(event, 'nomic-embed-text-v15-q8'));
  await assert.rejects(register({ ...event, sender: { id: 2 } }, 'kobold-whisper-small-q5'));
  assert.deepEqual(await register(event, 'kobold-whisper-small-q5'), { status: 'added' });
  assert.deepEqual(registrations, [['transcription', '/verified']]);
  dispose(); assert.equal(handlers.size, 0);
});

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
  await assert.rejects(handle('status')(event, '../other'), TypeError);
  await assert.rejects(handle('install')(event, undefined, '../other'), TypeError);
  assert.equal((await handle('status')(event, 'ffmpeg-windows')).availableVersion, '9.0.2');
  const model = await handle('status')(event, 'sdxl-base-1');
  assert.equal(model.bytes, 6938078334);
  assert.equal(model.license, 'CreativeML Open RAIL++-M');
  assert.equal(calls, 0);
  const pending = handle('install')(event);
  assert.equal((await handle('install')(event)).code, 'ASSET_BUSY');
  assert.equal((await handle('status')(event)).busy, true);
  await handle('cancel')(event);
  assert.deepEqual(await pending, { ok: false, code: 'CANCELLED', resumeId: '12345678-1234-4234-8234-123456789abc' });
  const token = '12345678-1234-4234-8234-123456789abc';
  await assert.rejects(handle('install')(event, undefined, 'sdxl-base-1', 'invalid'), TypeError);
  const scoped = handle('install')(event, undefined, 'sdxl-base-1', token);
  await handle('cancel')(event);
  await handle('cancel')(event, '87654321-1234-4234-8234-123456789abc');
  assert.equal((await handle('status')(event)).busy, true);
  await handle('cancel')(event, token);
  assert.equal((await scoped).code, 'CANCELLED');
  assert.equal(messages.length, 2);
  dispose();
  assert.equal(handlers.size, 0);
});

test('バックエンド操作は信頼済み画面と確認済みの操作に限定する', async () => {
  const handlers = new Map(), calls = [];
  const window = { webContents: { id: 4, getURL: () => 'file:///app' } };
  const event = { sender: { id: 4 }, senderFrame: { parent: null, url: 'file:///app' } };
  let allowed = false;
  const manager = Object.fromEntries(['status', 'start', 'stop', 'restart'].map(name =>
    [name, () => { calls.push(name); return { state: name }; }]));
  const dispose = registerComfyManagementIpc({
    ipcMain: { handle: (name, fn) => handlers.set(name, fn), removeHandler: name => handlers.delete(name) },
    getMainWindow: () => window, manager, confirm: async () => allowed
  });
  const action = handlers.get('ataraxia:comfy-management:action');
  assert.throws(() => handlers.get('ataraxia:comfy-management:status')({ ...event, sender: { id: 5 } }));
  await assert.rejects(action(event, 'execute'), TypeError);
  assert.deepEqual(await action(event, 'start'), { cancelled: true });
  assert.deepEqual(calls, []);
  allowed = true;
  assert.deepEqual(await action(event, 'restart'), { cancelled: false, status: { state: 'restart' } });
  assert.deepEqual(calls, ['restart']);
  dispose(); assert.equal(handlers.size, 0);
});
