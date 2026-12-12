import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createKoboldCppProcessApplication } from '../../src/application/koboldcpp-process-application.js';

function fixture({ ready = true } = {}) {
  const events = []; const logs = []; let exits;
  const app = createKoboldCppProcessApplication({
    pathApi: path.win32,
    getInstallation: async () => ({ executablePath: 'C:\\runtime\\koboldcpp.exe' }),
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'model.gguf' }, request_parameters: { context_size: 8192 }, startup_parameters: [] }),
    getModelDirectory: async () => 'C:\\models',
    startProcess: async (plan) => { events.push(['start', plan]); return { pid: 42, onExit: (handler) => { exits = handler; } }; },
    waitUntilReady: async () => { events.push(['ready']); if (!ready) throw new Error('private readiness detail'); },
    stopProcess: async () => { events.push(['stop']); },
    writeLog: async (entry) => logs.push(entry),
  });
  return { app, events, logs, exit: (...args) => exits?.(...args) };
}

test('KoboldCpp process starts once after a launch plan and readiness, then stops', async () => {
  const f = fixture();
  assert.deepEqual(await f.app.getStatus(), { state: 'stopped' });
  assert.deepEqual(await f.app.start(), { state: 'running', pid: 42, port: 5001 });
  assert.deepEqual(await f.app.start(), { state: 'running', pid: 42 });
  assert.deepEqual(f.events.map(([event]) => event), ['start', 'ready']);
  assert.deepEqual(await f.app.stop(), { state: 'stopped' });
  assert.deepEqual(f.events.map(([event]) => event), ['start', 'ready', 'stop']);
  assert.equal(f.logs.at(-1).event, 'koboldcpp-stopped');
});

test('KoboldCpp launch acquires the official runtime when missing before starting its process', async () => {
  const events = []; const logs = [];
  const app = createKoboldCppProcessApplication({
    pathApi: path.win32,
    getInstallation: async () => { events.push('installation-missing'); return null; },
    ensureInstallation: async () => { events.push('install-latest'); return { executablePath: 'C:\\runtime\\koboldcpp.exe' }; },
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'model.gguf' }, request_parameters: { context_size: 8192 }, startup_parameters: [] }),
    getModelDirectory: async () => 'C:\\models',
    startProcess: async () => { events.push('spawn'); return { pid: 47 }; },
    waitUntilReady: async () => { events.push('ready'); },
    stopProcess: async () => {}, writeLog: async (entry) => logs.push(entry),
  });

  assert.deepEqual(await app.start(), { state: 'running', pid: 47, port: 5001 });
  assert.deepEqual(events, ['installation-missing', 'install-latest', 'spawn', 'ready']);
  assert.equal(logs.some(({ event }) => event === 'koboldcpp-start-failed'), false);
});

test('KoboldCpp install failure is logged and never starts a process', async () => {
  const events = []; const logs = [];
  const app = createKoboldCppProcessApplication({
    pathApi: path.win32,
    getInstallation: async () => null,
    ensureInstallation: async () => { events.push('install-latest'); throw new Error('private download failure'); },
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'model.gguf' }, request_parameters: { context_size: 8192 }, startup_parameters: [] }),
    getModelDirectory: async () => 'C:\\models',
    startProcess: async () => { events.push('spawn'); return { pid: 48 }; },
    waitUntilReady: async () => {}, stopProcess: async () => {}, writeLog: async (entry) => logs.push(entry),
  });

  await assert.rejects(app.start(), /See the application log/u);
  assert.deepEqual(events, ['install-latest']);
  assert.equal(logs[0].event, 'koboldcpp-start-failed');
  assert.equal(JSON.stringify(logs).includes('private download failure'), false);
});

test('KoboldCpp readiness failure stops child, records sanitized failure and allows retry', async () => {
  const f = fixture({ ready: false });
  await assert.rejects(f.app.start(), /See the application log/u);
  assert.deepEqual(await f.app.getStatus(), { state: 'stopped' });
  assert.deepEqual(f.events.map(([event]) => event), ['start', 'ready', 'stop']);
  assert.equal(f.logs[0].event, 'koboldcpp-start-failed');
  assert.equal(JSON.stringify(f.logs).includes('private readiness detail'), false);
});

test('KoboldCpp child exit is logged without model or user content', async () => {
  const f = fixture(); await f.app.start(); f.exit(17, null);
  assert.deepEqual(await f.app.getStatus(), { state: 'stopped' });
  assert.deepEqual(f.logs.at(-1), { event: 'koboldcpp-exit', pid: 42, exitCode: 17, signal: null });
});

test('KoboldCpp child exit while readiness is pending cannot be reported as running', async () => {
  const logs = []; let onExit;
  const app = createKoboldCppProcessApplication({
    pathApi: path.win32,
    getInstallation: async () => ({ executablePath: 'C:\\runtime\\koboldcpp.exe' }),
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'model.gguf' }, request_parameters: { context_size: 8192 }, startup_parameters: [] }),
    getModelDirectory: async () => 'C:\\models',
    startProcess: async () => ({ pid: 43, onExit: (handler) => { onExit = handler; } }),
    waitUntilReady: async () => { onExit(9, null); },
    stopProcess: async () => {}, writeLog: async (entry) => logs.push(entry),
  });
  await assert.rejects(app.start(), /See the application log/u);
  assert.deepEqual(await app.getStatus(), { state: 'stopped' });
  assert.deepEqual(logs.map(({ event }) => event), ['koboldcpp-exit', 'koboldcpp-start-failed']);
});

test('KoboldCpp startup can be cancelled from the stop action before readiness completes', async () => {
  const events = []; const logs = []; let onExit; let readinessStarted;
  const readyStarted = new Promise((resolve) => { readinessStarted = resolve; });
  const child = { pid: 44, onExit(handler) { onExit = handler; } };
  const app = createKoboldCppProcessApplication({
    pathApi: path.win32,
    getInstallation: async () => ({ executablePath: 'C:\\runtime\\koboldcpp.exe' }),
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'model.gguf' }, request_parameters: { context_size: 8192 }, startup_parameters: [] }),
    getModelDirectory: async () => 'C:\\models',
    startProcess: async () => { events.push('start'); return child; },
    waitUntilReady: ({ signal }) => new Promise((resolve, reject) => {
      events.push('readiness'); readinessStarted();
      signal.addEventListener('abort', () => reject(Object.assign(new Error('cancelled'), { name: 'AbortError' })), { once: true });
    }),
    stopProcess: async (target) => { events.push('stop'); onExit?.(null, 'SIGTERM'); assert.equal(target, child); },
    writeLog: async (entry) => logs.push(entry),
  });

  const starting = app.start();
  await readyStarted;
  assert.deepEqual(await app.getStatus(), { state: 'starting', pid: 44 });
  const stopping = app.stop();
  assert.deepEqual(await stopping, { state: 'stopped' });
  assert.deepEqual(await starting, { state: 'stopped', cancelled: true });
  assert.deepEqual(events, ['start', 'readiness', 'stop']);
  assert.deepEqual(logs.map(({ event }) => event), ['koboldcpp-exit', 'koboldcpp-start-cancelled', 'koboldcpp-stopped']);
  assert.deepEqual(await app.getStatus(), { state: 'stopped' });
});

test('KoboldCpp startup cancellation before spawn prevents process and readiness side effects', async () => {
  let starts = 0; let readinessChecks = 0; const logs = [];
  const app = createKoboldCppProcessApplication({
    pathApi: path.win32,
    getInstallation: async () => ({ executablePath: 'C:\\runtime\\koboldcpp.exe' }),
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'model.gguf' }, request_parameters: { context_size: 8192 }, startup_parameters: [] }),
    getModelDirectory: async () => 'C:\\models',
    startProcess: async () => { starts += 1; return { pid: 45 }; },
    waitUntilReady: async () => { readinessChecks += 1; },
    stopProcess: async () => {},
    writeLog: async (entry) => logs.push(entry),
  });
  const starting = app.start();
  const stopping = app.stop();
  assert.deepEqual(await stopping, { state: 'stopped' });
  assert.deepEqual(await starting, { state: 'stopped', cancelled: true });
  assert.equal(starts, 0);
  assert.equal(readinessChecks, 0);
  assert.deepEqual(logs, [{ event: 'koboldcpp-start-cancelled', pid: null }]);
});

test('KoboldCpp startup cancellation reports a stop failure and does not claim the process stopped', async () => {
  const logs = []; let readinessStarted;
  const readyStarted = new Promise((resolve) => { readinessStarted = resolve; });
  const app = createKoboldCppProcessApplication({
    pathApi: path.win32,
    getInstallation: async () => ({ executablePath: 'C:\\runtime\\koboldcpp.exe' }),
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'model.gguf' }, request_parameters: { context_size: 8192 }, startup_parameters: [] }),
    getModelDirectory: async () => 'C:\\models',
    startProcess: async () => ({ pid: 46 }),
    waitUntilReady: ({ signal }) => new Promise((_resolve, reject) => {
      readinessStarted(); signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }),
    stopProcess: async () => { throw Object.assign(new Error('private process detail'), { code: 'PROCESS_TREE_STOP_TIMEOUT' }); },
    writeLog: async (entry) => logs.push(entry),
  });
  const starting = app.start();
  await readyStarted;
  await assert.rejects(app.stop(), /could not be stopped/u);
  await assert.rejects(starting, /could not be stopped/u);
  assert.deepEqual(await app.getStatus(), { state: 'running', pid: 46 });
  assert.equal(logs.some(({ event }) => event === 'koboldcpp-stop-failed'), true);
  assert.equal(logs.some(({ event }) => event === 'koboldcpp-stopped'), false);
  assert.equal(JSON.stringify(logs).includes('private process detail'), false);
});
