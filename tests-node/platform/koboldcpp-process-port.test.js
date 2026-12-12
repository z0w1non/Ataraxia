import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createKoboldCppProcessPort } from '../../src/platform/koboldcpp-process-port.js';

test('KoboldCpp process adapter uses executable plus argument array with no shell', async () => {
  const calls = [];
  const child = new EventEmitter(); child.pid = 27; child.exitCode = null; child.signalCode = null;
  child.kill = (signal) => { calls.push(['kill', signal]); child.signalCode = signal; child.emit('exit', null, signal); };
  const port = createKoboldCppProcessPort({ spawnImpl: (...args) => { calls.push(args); queueMicrotask(() => child.emit('spawn')); return child; },
    terminateProcessTree: async (target) => target.kill('SIGTERM') });
  const started = await port.startProcess({ executablePath: 'C:\\runtime\\koboldcpp.exe', args: ['--model', 'C:\\models\\with spaces.gguf'], cwd: 'C:\\runtime' });
  assert.deepEqual(calls[0], ['C:\\runtime\\koboldcpp.exe', ['--model', 'C:\\models\\with spaces.gguf'], {
    cwd: 'C:\\runtime', windowsHide: true, shell: false, detached: false, stdio: 'ignore',
  }]);
  assert.equal(started.pid, 27);
  await port.stopProcess(started);
  assert.deepEqual(calls[1], ['kill', 'SIGTERM']);
});

test('KoboldCpp process adapter creates a POSIX process group on Linux and macOS', async () => {
  for (const platform of ['linux', 'darwin']) {
    const child = new EventEmitter(); child.pid = 28; child.exitCode = null; child.signalCode = null;
    let options;
    const port = createKoboldCppProcessPort({ platform, spawnImpl: (_executable, _args, selected) => {
      options = selected; queueMicrotask(() => child.emit('spawn')); return child;
    }, terminateProcessTree: async () => {} });
    await port.startProcess({ executablePath: '/runtime/koboldcpp', args: [], cwd: '/runtime' });
    assert.equal(options.detached, true, `${platform} starts an isolated process group`);
  }
});

test('KoboldCpp process adapter rejects a child spawn error without exposing it to UI', async () => {
  const child = new EventEmitter(); child.pid = undefined;
  const port = createKoboldCppProcessPort({ spawnImpl: () => { queueMicrotask(() => child.emit('error', Object.assign(new Error('private executable path'), { code: 'ENOENT' }))); return child; } });
  await assert.rejects(port.startProcess({ executablePath: 'missing', args: [], cwd: '.' }), /private executable path/u);
});

test('KoboldCpp readiness requires a loaded-model API response on the configured loopback endpoint', async () => {
  const requests = [];
  const port = createKoboldCppProcessPort({ fetchImpl: async (...args) => {
    requests.push(args); return { ok: true, async json() { return { result: 'synthetic-model' }; } };
  } });
  await port.waitUntilReady({ host: '127.0.0.1', port: 5001, child: { raw: { exitCode: null, signalCode: null } }, timeoutMs: 20 });
  assert.equal(requests[0][0], 'http://127.0.0.1:5001/api/v1/model');
  assert.equal(requests[0][1].method, 'GET');
  assert.equal(requests[0][1].redirect, 'error');
});

test('KoboldCpp readiness retries an unavailable or malformed model endpoint until timeout', async () => {
  let probes = 0;
  const port = createKoboldCppProcessPort({ fetchImpl: async () => { probes += 1; return { ok: true, async json() { return {}; } }; }, delay: async () => {} });
  await assert.rejects(port.waitUntilReady({ host: '127.0.0.1', port: 5001,
    child: { raw: { exitCode: null, signalCode: null } }, timeoutMs: 1 }), /timed out/u);
  assert.ok(probes >= 1);
});

test('KoboldCpp readiness fails immediately on denied local socket access and keeps transient refusal retryable', async () => {
  let probes = 0;
  let delays = 0;
  const denied = Object.assign(new Error('request denied'), {
    cause: Object.assign(new Error('socket denied'), { code: 'EACCES' }),
  });
  const port = createKoboldCppProcessPort({ fetchImpl: async () => { probes += 1; throw denied; },
    delay: async () => { delays += 1; } });
  await assert.rejects(port.waitUntilReady({ host: '127.0.0.1', port: 5001,
    child: { raw: { exitCode: null, signalCode: null } }, timeoutMs: 10_000 }),
  (error) => error.code === 'LOCAL_SOCKET_PERMISSION_DENIED' && /local socket permissions/u.test(error.message));
  assert.equal(probes, 1);
  assert.equal(delays, 0);

  probes = 0;
  const transient = createKoboldCppProcessPort({ fetchImpl: async () => {
    probes += 1;
    if (probes === 1) throw Object.assign(new Error('not listening'), { cause: Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }) });
    return { ok: true, async json() { return { result: 'synthetic-model' }; } };
  }, delay: async () => {} });
  await transient.waitUntilReady({ host: '127.0.0.1', port: 5001,
    child: { raw: { exitCode: null, signalCode: null } }, timeoutMs: 100 });
  assert.equal(probes, 2);
});

test('KoboldCpp readiness aborts its in-flight loopback request when startup is cancelled', async () => {
  const controller = new AbortController(); let requestStarted;
  const started = new Promise((resolve) => { requestStarted = resolve; });
  const port = createKoboldCppProcessPort({ fetchImpl: async (_url, options) => new Promise((_resolve, reject) => {
    requestStarted();
    options.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true });
  }) });
  const readiness = port.waitUntilReady({ host: '127.0.0.1', port: 5001,
    child: { raw: { exitCode: null, signalCode: null } }, timeoutMs: 10_000, signal: controller.signal });
  await started;
  controller.abort();
  await assert.rejects(readiness, { name: 'AbortError' });
});

test('KoboldCpp process adapter escalates termination and verifies child exit', async () => {
  const signals = []; const child = new EventEmitter(); child.pid = 51; child.exitCode = null; child.signalCode = null;
  child.kill = (signal) => { signals.push(signal); if (signal === 'SIGKILL') { child.signalCode = signal; child.emit('exit', null, signal); } };
  const port = createKoboldCppProcessPort({ stopGraceMs: 1, terminateProcessTree: async (target, options) => {
    assert.deepEqual(options, { graceMs: 1, forceWaitMs: 1 }); target.kill('SIGTERM'); await new Promise((resolve) => setTimeout(resolve, options.graceMs));
    if (target.exitCode === null && target.signalCode === null) target.kill('SIGKILL');
  } });
  await port.stopProcess({ raw: child });
  assert.deepEqual(signals, ['SIGTERM', 'SIGKILL']);
});

test('KoboldCpp process adapter reports failure when the child survives both termination signals', async () => {
  const child = new EventEmitter(); child.pid = 52; child.exitCode = null; child.signalCode = null; child.kill = () => {};
  const port = createKoboldCppProcessPort({ stopGraceMs: 1, terminateProcessTree: async () => {
    throw Object.assign(new Error('Process tree did not close after termination.'), { code: 'PROCESS_TREE_STOP_TIMEOUT' });
  } });
  await assert.rejects(port.stopProcess({ raw: child }), (error) => error.code === 'PROCESS_TREE_STOP_TIMEOUT');
});

test('rejects unsupported process platforms even when a custom terminator is injected', () => {
  assert.throws(() => createKoboldCppProcessPort({ platform: 'freebsd', terminateProcessTree: async () => {} }), /supported platform/u);
});
