import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createProcessTreeTerminator, waitForClose } from '../../src/platform/process-tree-termination.js';

function childFixture({ pid = 42 } = {}) {
  const child = new EventEmitter();
  child.pid = pid; child.exitCode = null; child.signalCode = null; child.kills = [];
  child.kill = (signal) => { child.kills.push(signal); child.signalCode = signal ?? 'SIGTERM'; queueMicrotask(() => child.emit('close', null, signal)); return true; };
  return child;
}

test('終了待機は終了通知で期限を解除し期限切れでは購読を解除する', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const child = childFixture();
  const closed = waitForClose(child, 2000);
  child.emit('close', 0, null);
  assert.equal(await closed, true);
  assert.equal(child.listenerCount('close'), 0);
  const timedOut = waitForClose(child, 2000);
  t.mock.timers.tick(2000);
  assert.equal(await timedOut, false);
  assert.equal(child.listenerCount('close'), 0);
  child.exitCode = 0;
  assert.equal(await waitForClose(child, 2000), true);
});

test('terminates the detached POSIX process group and waits for its close', async () => {
  const child = childFixture();
  const calls = [];
  const terminate = createProcessTreeTerminator({ platform: 'linux',
    killProcess: (pid, signal) => { calls.push([pid, signal]); if (signal === 'SIGTERM') queueMicrotask(() => child.emit('close', null, signal)); },
    waitForClose: async () => true,
  });
  await terminate(child, { graceMs: 1 });
  assert.deepEqual(calls, [[-42, 'SIGTERM']]);
  assert.deepEqual(child.kills, []);
});

test('uses Windows taskkill tree mode and falls back to the child handle', async () => {
  const child = childFixture({ pid: 76 });
  const calls = [];
  let childCloseChecks = 0;
  const terminate = createProcessTreeTerminator({ platform: 'win32', readEnvironment: (name) => name === 'SystemRoot' ? 'C:\\Windows' : undefined,
    spawnProcess: (...args) => { calls.push(args); const killer = new EventEmitter(); queueMicrotask(() => killer.emit('close', 0)); return killer; },
    waitForClose: async (target) => target !== child || ++childCloseChecks > 1,
  });
  await terminate(child, { graceMs: 1 });
  assert.deepEqual(calls, [['C:\\Windows\\System32\\taskkill.exe', ['/PID', '76', '/T', '/F'], {
    shell: false, windowsHide: true, detached: false, stdio: 'ignore',
  }]]);
  assert.deepEqual(child.kills, ['SIGTERM']);
});

test('uses an injected Node path API for the Windows-only taskkill executable path', async () => {
  const child = childFixture({ pid: 77 });
  const joined = [];
  const spawned = [];
  const pathApi = { join: (...parts) => { joined.push(parts); return 'C:\\Windows\\System32\\taskkill.exe'; } };
  const terminate = createProcessTreeTerminator({ platform: 'win32', pathApi,
    readEnvironment: (name) => name === 'SystemRoot' ? 'C:\\Windows' : undefined,
    spawnProcess: (...args) => { spawned.push(args); const killer = new EventEmitter(); queueMicrotask(() => killer.emit('close', 0)); return killer; },
    waitForClose: async () => true,
  });

  await terminate(child, { graceMs: 1 });

  assert.deepEqual(joined, [['C:\\Windows', 'System32', 'taskkill.exe']]);
  assert.equal(spawned[0][0], 'C:\\Windows\\System32\\taskkill.exe');
});

test('reports a process tree that survives graceful and forced termination', async () => {
  const child = childFixture();
  const calls = [];
  const terminate = createProcessTreeTerminator({ platform: 'linux', killProcess: (pid, signal) => calls.push([pid, signal]),
    waitForClose: async () => false,
  });
  await assert.rejects(terminate(child, { graceMs: 1, forceWaitMs: 1 }), { code: 'PROCESS_TREE_STOP_TIMEOUT' });
  assert.deepEqual(calls, [[-42, 'SIGTERM'], [-42, 'SIGKILL']]);
});

test('rejects unsupported process platforms before selecting a termination strategy', () => {
  assert.throws(() => createProcessTreeTerminator({ platform: 'freebsd' }), /supported platform/u);
});
