import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { registerElectronApplicationLifecycle } from '../../src/electron/app-lifecycle.js';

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

async function flushAsyncCallbacks() {
  await new Promise((resolve) => setImmediate(resolve));
}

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

