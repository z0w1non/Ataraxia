import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createElectronRestart, registerElectronApplicationLifecycle, installWindowCloseGuard } from '../../src/electron/app-lifecycle.js';

function createApp() {
  const app = new EventEmitter();
  app.quitCalls = 0;
  app.exitCodes = [];
  app.singleInstanceLock = true;
  app.hasSingleInstanceLock = () => app.singleInstanceLock;
  app.quit = () => { app.quitCalls += 1; };
  app.exit = (code) => { app.exitCodes.push(code); };
  return app;
}

test('未保存の順番待ちは破棄を確認した場合だけウィンドウ終了を許可する', () => {
  const contents = new EventEmitter();
  let discard = false;
  const remove = installWindowCloseGuard(contents, { confirmDiscard: () => discard });
  let allowed = false;
  contents.emit('will-prevent-unload', { preventDefault() { allowed = true; } });
  assert.equal(allowed, false);
  discard = true;
  contents.emit('will-prevent-unload', { preventDefault() { allowed = true; } });
  assert.equal(allowed, true);
  remove();
  assert.equal(contents.listenerCount('will-prevent-unload'), 0);
});

test('終了要求はウィンドウの確認取消後に実行資源を破棄しない', async () => {
  const app = createApp();
  const contents = new EventEmitter();
  const window = new EventEmitter();
  window.webContents = contents;
  window.close = () => contents.emit('will-prevent-unload', { defaultPrevented: false, preventDefault() {} });
  let windows = [window];
  let stopped = 0;
  const relaunches = [];
  app.relaunch = () => relaunches.push('relaunch');
  const restart = createElectronRestart(app);
  registerElectronApplicationLifecycle({ app, BrowserWindow: { getAllWindows: () => windows }, platform: 'win32',
    ready: Promise.resolve(), start: async () => {}, stopOwnedProcess: async () => { stopped += 1; },
    disposeWindowResources() {}, onQuitCancelled: () => restart.cancel(), logger: { writeError() {} } });
  await flushAsyncCallbacks();
  restart();
  let prevented = false;
  app.emit('before-quit', { preventDefault() { prevented = true; } });
  await flushAsyncCallbacks();
  assert.equal(prevented, true);
  assert.equal(stopped, 0);
  assert.equal(window.listenerCount('closed'), 0);
  app.emit('will-quit', { preventDefault() {} });
  assert.deepEqual(relaunches, []);
  windows = [];
});

test('終了済みウィンドウの破棄済みWebContentsを参照せず終了を再開する', async () => {
  const app = createApp();
  const contents = new EventEmitter();
  const window = new EventEmitter();
  let destroyed = false;
  Object.defineProperty(window, 'webContents', {
    get() {
      if (destroyed) throw new Error('Object has been destroyed');
      return contents;
    },
  });
  let windows = [window];
  window.close = () => {
    destroyed = true;
    windows = [];
    window.emit('closed');
  };
  registerElectronApplicationLifecycle({ app, BrowserWindow: { getAllWindows: () => windows }, platform: 'win32',
    ready: Promise.resolve(), start: async () => {}, stopOwnedProcess: async () => {},
    disposeWindowResources() {}, logger: { writeError() {} } });
  await flushAsyncCallbacks();
  assert.doesNotThrow(() => app.emit('before-quit', { preventDefault() {} }));
  assert.equal(app.quitCalls, 1);
  assert.equal(contents.listenerCount('will-prevent-unload'), 0);
});

async function flushAsyncCallbacks() {
  await new Promise((resolve) => setImmediate(resolve));
}

test('非同期の再起動予約が完了するまで終了を待つ', async () => {
  const app = createApp();
  let finish, prevented = false;
  app.relaunch = () => {};
  const restart = createElectronRestart(app, { relaunch: () => new Promise(resolve => { finish = resolve; }) });
  restart();
  app.emit('will-quit', { preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.deepEqual(app.exitCodes, []);
  finish();
  await flushAsyncCallbacks();
  assert.deepEqual(app.exitCodes, [0]);
});

test('再起動は引数と作業ディレクトリのElectron既定を保ち、所有プロセス停止後に終了する', async () => {
  const app = createApp();
  const calls = [];
  let finishStop;
  const stopped = new Promise((resolve) => { finishStop = resolve; });
  app.relaunch = (...args) => calls.push(['relaunch', ...args]);
  app.quit = () => {
    let prevented = false;
    app.emit('before-quit', { preventDefault() { prevented = true; } });
    if (!prevented) { app.emit('will-quit', { preventDefault() {} }); calls.push(['exited']); }
  };
  registerElectronApplicationLifecycle({ app, BrowserWindow: { getAllWindows: () => [] }, platform: 'win32',
    ready: Promise.resolve(), start: async () => {}, stopOwnedProcess: () => { calls.push(['stop']); return stopped; },
    disposeWindowResources: () => {}, logger: { writeError() {} } });
  await flushAsyncCallbacks();
  const restart = createElectronRestart(app);
  restart();
  restart();
  assert.deepEqual(calls, [['stop']]);
  finishStop();
  await flushAsyncCallbacks();
  assert.deepEqual(calls, [['stop'], ['relaunch'], ['exited']]);
  assert.deepEqual(app.exitCodes, []);
});

test('終了直前の再起動予約失敗は失敗終了として記録する', () => {
  const app = createApp();
  app.relaunch = () => { throw new Error('relaunch failed'); };
  const errors = [];
  const restart = createElectronRestart(app, { onError: (error) => errors.push(error.message) });
  restart();
  let prevented = false;
  app.emit('will-quit', { preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.deepEqual(errors, ['relaunch failed']);
  assert.deepEqual(app.exitCodes, [1]);
});

test('再起動を取り消した後の通常終了では再起動を予約しない', () => {
  const app = createApp();
  const calls = [];
  app.relaunch = () => calls.push('relaunch');
  const restart = createElectronRestart(app);
  restart();
  restart.cancel();
  app.emit('will-quit', { preventDefault() {} });
  assert.deepEqual(calls, []);
  restart();
  app.emit('will-quit', { preventDefault() {} });
  assert.deepEqual(calls, ['relaunch']);
});

test('設定変更の再起動は共通の終了処理へ接続する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /restartApplication,\s*$/mu);
  assert.match(main, /onQuitCancelled: \(\) => restartApplication\.cancel\(\)/u);
});

test('starts after Electron readiness and records startup failure before quitting', async () => {
  const app = createApp();
  let resolveReady;
  const ready = new Promise((resolve) => { resolveReady = resolve; });
  let starts = 0;
  const errors = [];
  registerElectronApplicationLifecycle({ app, BrowserWindow: { getAllWindows: () => [] }, platform: 'win32', ready,
    start: async () => { starts += 1; }, stopOwnedProcess: async () => {}, disposeWindowResources: () => {},
    logger: { writeError: (...args) => errors.push(args) } });

  assert.equal(starts, 0);
  resolveReady();
  await flushAsyncCallbacks();
  assert.equal(starts, 1);
  assert.equal(app.quitCalls, 0);

  const failedApp = createApp();
  const failure = new Error('startup failed');
  const failedErrors = [];
  registerElectronApplicationLifecycle({ app: failedApp, BrowserWindow: { getAllWindows: () => [] }, platform: 'linux',
    ready: Promise.resolve(), start: async () => { throw failure; }, stopOwnedProcess: async () => {},
    disposeWindowResources: () => {}, logger: { writeError: (...args) => failedErrors.push(args) } });
  await flushAsyncCallbacks();
  failedApp.emit('before-quit', { preventDefault() {} });
  await flushAsyncCallbacks();
  assert.deepEqual(failedErrors, [['application-start-failed', failure]]);
  assert.equal(failedApp.quitCalls, 1);
  assert.deepEqual(failedApp.exitCodes, [1]);
});

test('intercepts quit until the managed local process stops, then permits the resumed quit', async () => {
  const app = createApp();
  let resolveStop;
  const stopped = new Promise((resolve) => { resolveStop = resolve; });
  let stopCalls = 0;
  const preventCalls = [];
  registerElectronApplicationLifecycle({ app, BrowserWindow: { getAllWindows: () => [] }, platform: 'win32',
    ready: Promise.resolve(), start: async () => {}, stopOwnedProcess: () => { stopCalls += 1; return stopped; },
    disposeWindowResources: () => {}, logger: { writeError() {} } });
  await flushAsyncCallbacks();

  const firstEvent = { preventDefault: () => preventCalls.push('first') };
  app.emit('before-quit', firstEvent);
  assert.deepEqual(preventCalls, ['first']);
  assert.equal(stopCalls, 1);
  assert.equal(app.quitCalls, 0);
  app.emit('before-quit', { preventDefault: () => preventCalls.push('duplicate') });
  assert.deepEqual(preventCalls, ['first']);

  resolveStop();
  await flushAsyncCallbacks();
  assert.equal(app.quitCalls, 1);
  app.emit('before-quit', { preventDefault: () => preventCalls.push('resumed') });
  assert.deepEqual(preventCalls, ['first']);
  assert.equal(stopCalls, 1);
});

test('waits for runtime adapter disposal before allowing a normal application quit', async () => {
  const app = createApp();
  const calls = [];
  let resolveDispose;
  const disposed = new Promise((resolve) => { resolveDispose = resolve; });
  registerElectronApplicationLifecycle({ app, BrowserWindow: { getAllWindows: () => [] }, platform: 'win32',
    ready: Promise.resolve(), start: async () => {}, stopOwnedProcess: async () => { calls.push('stop'); },
    disposeRuntimeResources: () => { calls.push('dispose-start'); return disposed.then(() => calls.push('dispose-finish')); },
    disposeWindowResources: () => {}, logger: { writeError() {} } });
  await flushAsyncCallbacks();
  app.emit('before-quit', { preventDefault() {} });
  await flushAsyncCallbacks();
  assert.deepEqual(calls, ['stop', 'dispose-start']);
  assert.equal(app.quitCalls, 0);
  resolveDispose();
  await flushAsyncCallbacks();
  assert.deepEqual(calls, ['stop', 'dispose-start', 'dispose-finish']);
  assert.equal(app.quitCalls, 1);
});

test('logs a process shutdown failure and still allows the application to exit', async () => {
  const app = createApp();
  const failure = new Error('process stop failed');
  const errors = [];
  registerElectronApplicationLifecycle({ app, BrowserWindow: { getAllWindows: () => [] }, platform: 'win32',
    ready: Promise.resolve(), start: async () => {}, stopOwnedProcess: async () => { throw failure; },
    disposeWindowResources: () => {}, logger: { writeError: (...args) => errors.push(args) } });
  await flushAsyncCallbacks();
  app.emit('before-quit', { preventDefault() {} });
  await flushAsyncCallbacks();
  assert.deepEqual(errors, [['koboldcpp-shutdown-failed', failure]]);
  assert.equal(app.quitCalls, 1);
});

test('disposes window-scoped resources on close and quits only off macOS', async () => {
  for (const [platform, expectedQuitCalls] of [['win32', 1], ['linux', 1], ['darwin', 0]]) {
    const app = createApp();
    const disposed = [];
    const runtimeDisposed = [];
    registerElectronApplicationLifecycle({ app, BrowserWindow: { getAllWindows: () => [] }, platform,
      ready: Promise.resolve(), start: async () => {}, stopOwnedProcess: async () => {},
      disposeWindowResources: () => disposed.push('disposed'),
      disposeRuntimeResources: () => runtimeDisposed.push('disposed'), logger: { writeError() {} } });
    await flushAsyncCallbacks();
    app.emit('window-all-closed');
    await flushAsyncCallbacks();
    assert.deepEqual(disposed, ['disposed'], `${platform} disposes window resources`);
    assert.deepEqual(runtimeDisposed, ['disposed'], `${platform} disposes runtime resources`);
    assert.equal(app.quitCalls, expectedQuitCalls, `${platform} applies its window-close policy`);
  }
});

test('reopens a window on macOS activation only when no window remains', async () => {
  const app = createApp();
  let windowCount = 0;
  let starts = 0;
  const errors = [];
  registerElectronApplicationLifecycle({ app, BrowserWindow: { getAllWindows: () => Array(windowCount).fill({}) },
    platform: 'darwin', ready: Promise.resolve(), start: async () => { starts += 1; }, stopOwnedProcess: async () => {},
    disposeWindowResources: () => {}, logger: { writeError: (...args) => errors.push(args) } });
  await flushAsyncCallbacks();

  windowCount = 1;
  app.emit('activate');
  await flushAsyncCallbacks();
  assert.equal(starts, 1);
  windowCount = 0;
  app.emit('activate');
  await flushAsyncCallbacks();
  assert.equal(starts, 2);
  assert.deepEqual(errors, []);
});

test('does not start a secondary instance when the composition root did not acquire the Electron lock', async () => {
  const app = createApp();
  app.singleInstanceLock = false;
  let starts = 0;
  const lifecycle = registerElectronApplicationLifecycle({ app, BrowserWindow: { getAllWindows: () => [] }, platform: 'win32',
    ready: Promise.resolve(), start: async () => { starts += 1; }, stopOwnedProcess: async () => {},
    disposeWindowResources: () => {}, logger: { writeError() {} } });
  await flushAsyncCallbacks();
  assert.equal(lifecycle, false);
  assert.equal(starts, 0);
  assert.equal(app.quitCalls, 1);
});

test('restores and focuses the existing window after a second-instance notification', async () => {
  const app = createApp();
  const calls = [];
  const window = Object.assign(new EventEmitter(), {
    isMinimized: () => true,
    isVisible: () => true,
    restore: () => calls.push('restore'),
    show: () => calls.push('show'),
    focus: () => calls.push('focus'),
  });
  registerElectronApplicationLifecycle({ app, BrowserWindow: { getAllWindows: () => [window] }, platform: 'win32',
    ready: Promise.resolve(), start: async () => {}, stopOwnedProcess: async () => {},
    disposeWindowResources: () => {}, logger: { writeError() {} } });
  await flushAsyncCallbacks();
  app.emit('second-instance');
  assert.deepEqual(calls, ['restore', 'show', 'focus']);
});

test('retains a second-instance notification received while the primary window is initializing', async () => {
  const app = createApp();
  let window;
  let resolveStart;
  const started = new Promise((resolve) => { resolveStart = resolve; });
  const calls = [];
  registerElectronApplicationLifecycle({ app, BrowserWindow: { getAllWindows: () => window ? [window] : [] }, platform: 'linux',
    ready: Promise.resolve(), start: async () => { await started; }, stopOwnedProcess: async () => {},
    disposeWindowResources: () => {}, logger: { writeError() {} } });
  await flushAsyncCallbacks();
  app.emit('second-instance');
  window = Object.assign(new EventEmitter(), {
    isMinimized: () => false,
    isVisible: () => false,
    restore: () => calls.push('restore'),
    show: () => calls.push('show'),
    focus: () => calls.push('focus'),
  });
  resolveStart();
  await flushAsyncCallbacks();
  assert.deepEqual(calls, []);
  window.emit('ready-to-show');
  assert.deepEqual(calls, ['show', 'focus']);
});

test('起動中の補助ウィンドウを二重起動の活性化先にしない', async () => {
  const app = createApp();
  let primary;
  let finishStart;
  const starting = new Promise((resolve) => { finishStart = resolve; });
  const calls = [];
  const splash = { show() { calls.push('splash'); }, focus() { calls.push('splash-focus'); } };
  registerElectronApplicationLifecycle({ app, BrowserWindow: { getAllWindows: () => [splash, ...(primary ? [primary] : [])] },
    getPrimaryWindow: () => primary, platform: 'win32', ready: Promise.resolve(), start: () => starting,
    stopOwnedProcess: async () => {}, disposeWindowResources() {}, logger: { writeError() {} } });
  await flushAsyncCallbacks();
  app.emit('second-instance');
  assert.deepEqual(calls, []);
  primary = { show() { calls.push('main'); }, focus() { calls.push('main-focus'); } };
  finishStart();
  await flushAsyncCallbacks();
  assert.deepEqual(calls, ['main', 'main-focus']);
});

