import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createKoboldCppConfiguredBackendRuntime } from '../../src/composition/koboldcpp-configured-backend-runtime.js';

function fixture({ installation = { executablePath: 'C:/runtime/koboldcpp.exe' }, allowed = true } = {}) {
  const events = [];
  const app = createKoboldCppConfiguredBackendRuntime({
    pathApi: path.win32,
    inspectInstallation: async () => installation,
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'C:/models/model.gguf', model_directories: ['C:/models'] },
      request_parameters: { context_size: 8192 }, startup_parameters: [] }),
    getModelDirectory: async () => 'C:/models',
    authorize: (request) => { events.push(request); return allowed; },
    writeLog: async () => {},
    processPort: {
      ensurePortAvailable: async () => { events.push('port'); },
      startProcess: async () => { events.push('start'); return { pid: 42, onExit() {} }; },
      waitUntilReady: async () => { events.push('ready'); return { probes: [] }; },
      stopProcess: async () => { events.push('stop'); },
    },
  });
  return { app, events };
}

test('指定済み環境を承認後に起動し所有プロセスだけを停止する', async () => {
  const { app, events } = fixture();
  const inspected = await app.inspect();
  assert.equal(inspected.mode, 'configured');
  assert.equal(inspected.storageRef, 'koboldcpp-configured-installation');
  assert.equal(inspected.condition, 'available');
  assert.deepEqual(await app.start(), { state: 'running', pid: 42, port: 5001 });
  await app.stop();
  assert.deepEqual(events, [
    { id: 'koboldcpp', mode: 'configured', action: 'start' }, 'port', 'start', 'ready',
    { id: 'koboldcpp', mode: 'configured', action: 'stop' }, 'stop',
  ]);
});

test('承認拒否、未指定、相対パスでは導入や起動を行わない', async () => {
  const denied = fixture({ allowed: false });
  await assert.rejects(denied.app.start(), { code: 'BACKEND_APPROVAL_REQUIRED' });
  assert.equal(denied.events.length, 1);
  const missing = fixture({ installation: null });
  assert.equal((await missing.app.inspect()).condition, 'uninstalled');
  await assert.rejects(missing.app.start());
  assert.equal(missing.events.includes('start'), false);
  const relative = fixture({ installation: { executablePath: 'koboldcpp.exe' } });
  await assert.rejects(relative.app.inspect(), /absolute path/);
  await assert.rejects(relative.app.start());
  assert.equal(relative.events.includes('start'), false);
});
