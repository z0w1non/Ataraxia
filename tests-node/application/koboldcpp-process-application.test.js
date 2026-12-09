import test from 'node:test';
import assert from 'node:assert/strict';
import { createKoboldCppProcessApplication } from '../../src/application/koboldcpp-process-application.js';

function fixture({ ready = true } = {}) {
  const events = []; const logs = []; let exits;
  const app = createKoboldCppProcessApplication({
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
