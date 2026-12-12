import test from 'node:test';
import assert from 'node:assert/strict';
import { bootstrapElectronMain } from '../../src/electron/bootstrap-runtime.js';

function createRuntimeHarness() {
  const listeners = new Map();
  const calls = [];
  const scheduled = [];
  const harness = {
    listeners,
    calls,
    scheduled,
    logger: {
      write: (...args) => calls.push(['write', ...args]),
      writeError: (...args) => calls.push(['writeError', ...args]),
    },
    processObject: { on: (event, listener) => listeners.set(event, listener) },
    app: { exit: (code) => calls.push(['exit', code]) },
  };
  return harness;
}

test('records an uncaught Main exception without installing a handler that suppresses Node termination', async () => {
  const harness = createRuntimeHarness();
  await bootstrapElectronMain({ ...harness, loadMain: async () => {} });
  const failure = new Error('renderer request content must not be copied into diagnostics');

  harness.listeners.get('uncaughtExceptionMonitor')(failure, 'uncaughtException');

  assert.deepEqual(harness.calls, [
    ['writeError', 'main-process-uncaught', failure],
    ['write', 'main-process-uncaught-origin', { origin: 'uncaughtException' }],
  ]);
  assert.equal(harness.listeners.has('uncaughtException'), false);
});

test('logs an unhandled rejection before rethrowing it on the injected fatal-error queue', async () => {
  const harness = createRuntimeHarness();
  await bootstrapElectronMain({ ...harness, loadMain: async () => {}, queueFatalError: (callback) => harness.scheduled.push(callback) });
  const reason = Object.assign(new Error('private request data'), { code: 'E_SYNTHETIC_FAILURE' });

  harness.listeners.get('unhandledRejection')(reason);

  assert.deepEqual(harness.calls, [['writeError', 'main-process-unhandled-rejection', reason]]);
  assert.equal(harness.scheduled.length, 1);
  assert.throws(harness.scheduled[0], (error) => error === reason);
  assert.equal(harness.calls.length, 1, 'rethrow must not trigger a second UI dialog or duplicate log');
});
