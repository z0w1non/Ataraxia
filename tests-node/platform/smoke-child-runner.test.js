import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createSmokeChildRunner } from '../smoke-child-runner.js';

function createChild() {
  const child = new EventEmitter();
  child.pid = 42;
  child.exitCode = null;
  child.signalCode = null;
  return child;
}

function createTimerPort() {
  const calls = [];
  return {
    calls,
    setTimer(callback, duration) { const timer = { callback, duration }; calls.push(['set', timer]); return timer; },
    clearTimer(timer) { calls.push(['clear', timer]); },
  };
}

test('smoke child timeout stops and awaits the process tree before reporting code 124', async () => {
  const child = createChild();
  const calls = [];
  const timers = createTimerPort();
  let now = 100;
  const run = createSmokeChildRunner({ platform: 'linux', spawnProcess: (...args) => { calls.push(['spawn', ...args]); return child; },
    terminateProcessTree: async (target) => {
      calls.push(['terminate', target]);
      target.exitCode = 1;
      target.emit('close', 1, null);
    }, setTimer: timers.setTimer, clearTimer: timers.clearTimer, now: () => now });
  const pending = run('node', ['slow-smoke.js'], { timeoutMs: 50, label: 'synthetic smoke' });
  const timer = timers.calls[0][1];
  now = 155;
  await timer.callback();
  const result = await pending;
  assert.deepEqual(result, { code: 124, signal: null, timedOut: true, timeoutMs: 50, elapsedMs: 55, label: 'synthetic smoke', child });
  assert.equal(calls[0][3].detached, true);
  assert.deepEqual(calls.at(-1), ['terminate', child]);
  assert.deepEqual(timers.calls.map(([kind]) => kind), ['set', 'clear']);
});

test('smoke child normal completion cancels its deadline without terminating the tree', async () => {
  const child = createChild();
  const timers = createTimerPort();
  let now = 500;
  let terminated = false;
  const run = createSmokeChildRunner({ platform: 'win32', spawnProcess: () => child,
    terminateProcessTree: async () => { terminated = true; }, setTimer: timers.setTimer, clearTimer: timers.clearTimer,
    now: () => now });
  const pending = run('node', ['fast-smoke.js'], { timeoutMs: 500, label: 'synthetic smoke' });
  now = 525;
  child.emit('close', 0, null);
  const result = await pending;
  assert.equal(result.code, 0);
  assert.equal(result.elapsedMs, 25);
  assert.equal(result.timedOut, false);
  assert.equal(terminated, false);
  assert.deepEqual(timers.calls.map(([kind]) => kind), ['set', 'clear']);
});

test('シグナル終了と起動後のエラーは子孫終了未確認として伝える', async () => {
  for (const event of ['signal', 'error']) {
    const child = createChild();
    const timers = createTimerPort();
    const run = createSmokeChildRunner({ spawnProcess: () => child,
      terminateProcessTree: async () => {}, setTimer: timers.setTimer, clearTimer: timers.clearTimer });
    const pending = run('node', [], { timeoutMs: 50, label: 'synthetic' });
    if (event === 'signal') child.emit('close', null, 'SIGTERM');
    else child.emit('error', new Error('起動後の失敗'));
    await assert.rejects(pending, (error) => error.code === 'PROCESS_TREE_TERMINATION_UNCONFIRMED');
    assert.deepEqual(timers.calls.map(([kind]) => kind), ['set', 'clear']);
  }
});

test('起動前の失敗は元の原因を保ち終了未確認と区別する', async () => {
  const child = createChild();
  child.pid = undefined;
  const timers = createTimerPort();
  const run = createSmokeChildRunner({ spawnProcess: () => child,
    terminateProcessTree: async () => {}, setTimer: timers.setTimer, clearTimer: timers.clearTimer });
  const pending = run('node', [], { timeoutMs: 50, label: 'synthetic' });
  const failure = Object.assign(new Error('not found'), { code: 'ENOENT' });
  child.emit('error', failure);
  await assert.rejects(pending, (error) => error === failure);
});

test('smoke child exposes its process immediately so pipe consumers can drain output before close', async () => {
  const child = createChild();
  const timers = createTimerPort();
  let observed = null;
  const run = createSmokeChildRunner({ spawnProcess: () => child,
    terminateProcessTree: async () => {}, setTimer: timers.setTimer, clearTimer: timers.clearTimer });
  const pending = run('node', ['output.js'], { timeoutMs: 50, label: 'output smoke',
    stdio: 'pipe', onSpawn: (processChild) => { observed = processChild; } });
  assert.equal(observed, child);
  child.emit('close', 0, null);
  assert.equal((await pending).code, 0);
});


test('smoke child does not report timeout success when the process tree survives termination', async () => {
  const child = createChild();
  const timers = createTimerPort();
  const run = createSmokeChildRunner({ spawnProcess: () => child,
    terminateProcessTree: async () => { throw Object.assign(new Error('still running'), { code: 'PROCESS_TREE_STOP_TIMEOUT' }); },
    setTimer: timers.setTimer, clearTimer: timers.clearTimer });
  const pending = run('node', ['hung-smoke.js'], { timeoutMs: 10, label: 'synthetic smoke' });
  await timers.calls[0][1].callback();
  await assert.rejects(pending, (error) => error.code === 'PROCESS_TREE_TERMINATION_UNCONFIRMED'
    && /not confirmed/u.test(error.message));
  assert.deepEqual(timers.calls.map(([kind]) => kind), ['set', 'clear']);
});

test('実子プロセスの停止確認が失敗したら125を返し、終了後まで待つ', async () => {
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'],
    { stdio: 'ignore', windowsHide: true });
  const timers = createTimerPort();
  const run = createSmokeChildRunner({ spawnProcess: () => child,
    terminateProcessTree: async () => { throw Object.assign(new Error('合成停止失敗'), { code: 'STOP_UNCONFIRMED' }); },
    setTimer: timers.setTimer, clearTimer: timers.clearTimer });
  try {
    await once(child, 'spawn');
    const pending = run('synthetic-node', [], { timeoutMs: 10, label: 'synthetic child' });
    await timers.calls[0][1].callback();
    await assert.rejects(pending, (error) => error.code === 'PROCESS_TREE_TERMINATION_UNCONFIRMED');
    assert.equal(child.exitCode, null);
    assert.equal(child.signalCode, null);
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    if (child.exitCode === null && child.signalCode === null) await once(child, 'close');
  }
  assert.ok(child.exitCode !== null || child.signalCode !== null);
});

test('出力監視の開始失敗でも起動済みプロセスの終了確認を行う', async () => {
  const child = createChild();
  const timers = createTimerPort();
  let terminated = false;
  const run = createSmokeChildRunner({ spawnProcess: () => child,
    terminateProcessTree: async () => { terminated = true; }, setTimer: timers.setTimer, clearTimer: timers.clearTimer });
  await assert.rejects(run('node', [], { timeoutMs: 10, label: 'synthetic',
    onSpawn() { throw new Error('observer failed'); } }), /observer failed/u);
  assert.equal(terminated, true);
});

test('smoke child receives an explicit isolated environment without mutating the runner environment', async () => {
  const child = createChild();
  const timers = createTimerPort();
  let launchOptions;
  const isolatedEnvironment = { LOCALAPPDATA: 'C:\\synthetic-root', XDG_CONFIG_HOME: '/tmp/synthetic-config' };
  const run = createSmokeChildRunner({ spawnProcess: (...args) => { launchOptions = args[2]; return child; },
    terminateProcessTree: async () => {}, setTimer: timers.setTimer, clearTimer: timers.clearTimer });
  const pending = run('node', ['cli.js'], { timeoutMs: 100, label: 'isolated cli', env: isolatedEnvironment });
  assert.equal(launchOptions.env, isolatedEnvironment);
  child.emit('close', 0, null);
  assert.equal((await pending).code, 0);
});
