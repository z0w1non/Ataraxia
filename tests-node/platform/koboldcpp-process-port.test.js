import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createKoboldCppProcessPort as createProcessPort } from '../../src/platform/koboldcpp-process-port.js';

// HTTP 応答を試す既存テストでは OS の所有確認を合成する。
const createKoboldCppProcessPort = (options = {}) => createProcessPort({ inspectPortOwnership: async () => 'owned', ...options });

test('Startup diagnostics collect late output until close', async () => {
  const child = new EventEmitter();
  Object.assign(child, { pid: 90, exitCode: null, signalCode: null, stderr: new EventEmitter() });
  const port = createKoboldCppProcessPort({ platform: 'linux', spawnImpl: () => {
    queueMicrotask(() => child.emit('spawn')); return child;
  } });
  const started = await port.startProcess({ executablePath: 'koboldcpp', args: [], cwd: '.' });
  child.exitCode = 2;
  child.emit('exit', 2, null);
  const drained = started.waitForStartupOutput();
  child.stderr.emit('data', Buffer.from('CUDA out of memory'));
  child.emit('close', 2, null);
  await drained;
  assert.deepEqual(started.getStartupDiagnostics(), { reason: 'out_of_memory', exitCode: 2 });
});

test('Startup diagnostics stop waiting when pipes do not close', async (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const child = new EventEmitter();
  Object.assign(child, { pid: 91, exitCode: 2, signalCode: null });
  const port = createKoboldCppProcessPort({ platform: 'linux', spawnImpl: () => {
    queueMicrotask(() => child.emit('spawn')); return child;
  } });
  const started = await port.startProcess({ executablePath: 'koboldcpp', args: [], cwd: '.' });
  const drained = started.waitForStartupOutput();
  context.mock.timers.tick(500);
  await drained;
  assert.deepEqual(started.getStartupDiagnostics(), { reason: 'unknown', exitCode: 2 });
});

test('Unknown failures retain known startup stages without exposing output', async () => {
  const child = new EventEmitter();
  Object.assign(child, { pid: 83, exitCode: 7, signalCode: null, stdout: new EventEmitter(), stderr: new EventEmitter() });
  const port = createKoboldCppProcessPort({ platform: 'win32', spawnImpl: () => {
    queueMicrotask(() => child.emit('spawn')); return child;
  } });
  const started = await port.startProcess({ executablePath: 'koboldcpp', args: [], cwd: '.' });
  child.stdout.emit('data', Buffer.from('Loading mo'));
  child.stdout.emit('data', Buffer.from('del C:\\private\\model.gguf'));
  assert.equal(started.getStartupDiagnostics().lastStage, 'model_loading');
  child.stderr.emit('data', Buffer.from('Starting API server private-token'));
  const diagnostic = started.getStartupDiagnostics();
  assert.deepEqual(diagnostic, { reason: 'unknown', exitCode: 7, observedOutput: 'both', lastStage: 'server_starting' });
  assert.doesNotMatch(JSON.stringify(diagnostic), /private|model\.gguf/u);
  started.clearStartupDiagnostics();
  assert.deepEqual(started.getStartupDiagnostics(), { reason: 'unknown', exitCode: 7 });
});

test('Unknown Windows exit status is normalized and collection stops after exit', async () => {
  for (const code of [0xc0000142, 0xc0000142 | 0]) {
    const child = new EventEmitter();
    Object.assign(child, { pid: 82, exitCode: code, signalCode: null });
    const port = createKoboldCppProcessPort({ platform: 'win32', spawnImpl: () => {
      queueMicrotask(() => child.emit('spawn')); return child;
    } });
    const started = await port.startProcess({ executablePath: 'koboldcpp', args: [], cwd: '.' });
    assert.deepEqual(started.getStartupDiagnostics(), { reason: 'unknown', exitCode: code, windowsStatus: 0xc0000142 });
    started.clearStartupDiagnostics();
    assert.deepEqual(started.getStartupDiagnostics(), { reason: 'unknown', exitCode: code });
  }
});

test('Unknown startup failures report the signal and output source without output text', async () => {
  const child = new EventEmitter();
  Object.assign(child, { pid: 81, exitCode: null, signalCode: 'SIGSEGV',
    stdout: new EventEmitter(), stderr: new EventEmitter() });
  const port = createKoboldCppProcessPort({ platform: 'linux', spawnImpl: () => {
    queueMicrotask(() => child.emit('spawn')); return child;
  } });
  const started = await port.startProcess({ executablePath: 'koboldcpp', args: [], cwd: '.' });
  child.stdout.emit('data', Buffer.from('private model path'));
  child.stderr.emit('data', Buffer.from('private unexpected output'));
  const diagnostics = started.getStartupDiagnostics();
  assert.deepEqual(diagnostics, { reason: 'unknown', exitCode: null, signal: 'SIGSEGV', observedOutput: 'both' });
  assert.doesNotMatch(JSON.stringify(diagnostics), /private/u);
  started.clearStartupDiagnostics();
  assert.deepEqual(started.getStartupDiagnostics(), { reason: 'unknown', exitCode: null });
});

test('Windows startup status distinguishes missing DLLs and invalid executables', async () => {
  for (const [platform, exitCode, reason] of [
    ['win32', 0xc0000135, 'dependency_missing'],
    ['win32', 0xc0000135 | 0, 'dependency_missing'],
    ['win32', 0xc000007b, 'invalid_image'],
    ['win32', 0xc0000005, 'access_violation'],
    ['win32', 0xc000001d | 0, 'illegal_instruction'],
    ['win32', 0xc0000017, 'out_of_memory'],
    ['linux', 0xc0000135, 'unknown'],
    ['win32', 0x1c0000135, 'unknown'],
  ]) {
    const child = new EventEmitter(); child.pid = 35; child.exitCode = exitCode;
    const port = createKoboldCppProcessPort({ platform, spawnImpl: () => {
      queueMicrotask(() => child.emit('spawn')); return child;
    } });
    const started = await port.startProcess({ executablePath: 'koboldcpp', args: [], cwd: '.' });
    assert.deepEqual(started.getStartupDiagnostics(), { reason, exitCode });
    started.clearStartupDiagnostics();
    assert.deepEqual(started.getStartupDiagnostics(), { reason: 'unknown', exitCode });
  }
});

test('KoboldCpp process adapter uses executable plus argument array with no shell', async () => {
  const calls = [];
  const child = new EventEmitter(); child.pid = 27; child.exitCode = null; child.signalCode = null;
  child.kill = (signal) => { calls.push(['kill', signal]); child.signalCode = signal; child.emit('exit', null, signal); };
  const port = createKoboldCppProcessPort({ spawnImpl: (...args) => { calls.push(args); queueMicrotask(() => child.emit('spawn')); return child; },
    terminateProcessTree: async (target) => target.kill('SIGTERM') });
  const started = await port.startProcess({ executablePath: 'C:\\runtime\\koboldcpp.exe', args: ['--model', 'C:\\models\\with spaces.gguf'], cwd: 'C:\\runtime' });
  assert.deepEqual(calls[0], ['C:\\runtime\\koboldcpp.exe', ['--model', 'C:\\models\\with spaces.gguf'], {
    cwd: 'C:\\runtime', windowsHide: true, shell: false, detached: false, stdio: ['ignore', 'pipe', 'pipe'],
  }]);
  assert.equal(started.pid, 27);
  await port.stopProcess(started);
  assert.deepEqual(calls[1], ['kill', 'SIGTERM']);
});

test('Startup output exposes only safe diagnostic categories and exit codes', async () => {
  const child = new EventEmitter();
  child.pid = 29; child.exitCode = null; child.signalCode = null;
  child.stdout = new EventEmitter(); child.stderr = new EventEmitter();
  const port = createKoboldCppProcessPort({ spawnImpl: () => {
    queueMicrotask(() => child.emit('spawn')); return child;
  } });
  const started = await port.startProcess({ executablePath: 'koboldcpp', args: [], cwd: '.' });
  child.stdout.emit('data', Buffer.from('private user path'));
  child.stderr.emit('data', Buffer.from('CUDA out of memory'));
  child.exitCode = 17;
  assert.deepEqual(started.getStartupDiagnostics(), { reason: 'out_of_memory', exitCode: 17 });
  assert.equal(JSON.stringify(started.getStartupDiagnostics()).includes('private user path'), false);
  started.clearStartupDiagnostics();
  assert.deepEqual(started.getStartupDiagnostics(), { reason: 'unknown', exitCode: 17 });
});

test('Startup output classifies known failures without returning unknown text', async () => {
  for (const [output, reason] of [
    ['bind failed: address already in use', 'address_in_use'],
    ['failed to load model C:/private/model.gguf', 'model_unavailable'],
    ['Access is denied', 'permission_denied'],
    ['unrecognized private message', 'unknown'],
  ]) {
    const child = new EventEmitter();
    child.pid = 30; child.exitCode = 2; child.stderr = new EventEmitter();
    const port = createKoboldCppProcessPort({ spawnImpl: () => {
      queueMicrotask(() => child.emit('spawn')); return child;
    } });
    const started = await port.startProcess({ executablePath: 'koboldcpp', args: [], cwd: '.' });
    child.stderr.emit('data', Buffer.from(output));
    assert.deepEqual(started.getStartupDiagnostics(), { reason, exitCode: 2,
      ...(reason === 'unknown' ? { observedOutput: 'stderr' } : {}) });
  }
});

test('Hidden Windows launcher classifies failure codes across output chunks', async () => {
  for (const [code, reason] of [[2, 'executable_missing'], [3, 'executable_missing'],
    [5, 'permission_denied'], [126, 'dependency_missing'], [193, 'invalid_image'], [999, 'unknown']]) {
    const child = new EventEmitter();
    Object.assign(child, { pid: 40, exitCode: 1, signalCode: null, stderr: new EventEmitter() });
    const port = createKoboldCppProcessPort({ platform: 'win32', spawnImpl: () => {
      queueMicrotask(() => child.emit('spawn')); return child;
    } });
    const started = await port.startProcess({ executablePath: 'koboldcpp', args: [], cwd: '.' });
    child.stderr.emit('data', Buffer.from('Hidden console launch failed (Win32 '));
    child.stderr.emit('data', Buffer.from(code + ').\n'));
    assert.deepEqual(started.getStartupDiagnostics(), { reason, exitCode: 1,
      ...(reason === 'unknown' ? { observedOutput: 'stderr' } : {}) });
    assert.doesNotMatch(JSON.stringify(started.getStartupDiagnostics()), /Hidden console/u);
  }
});

test('Startup diagnostics retain classifications when later output displaces failure chunks', async () => {
  const child = new EventEmitter();
  child.pid = 31; child.exitCode = 9; child.stdout = new EventEmitter(); child.stderr = new EventEmitter();
  const port = createKoboldCppProcessPort({ spawnImpl: () => {
    queueMicrotask(() => child.emit('spawn')); return child;
  } });
  const started = await port.startProcess({ executablePath: 'koboldcpp', args: [], cwd: '.' });
  child.stderr.emit('data', Buffer.from('CUDA out of '));
  child.stdout.emit('data', Buffer.from('private output'));
  child.stderr.emit('data', Buffer.from('memory'));
  child.stdout.emit('data', Buffer.from('x'.repeat(8192)));
  assert.deepEqual(started.getStartupDiagnostics(), { reason: 'out_of_memory', exitCode: 9 });
  started.clearStartupDiagnostics();
  assert.deepEqual(started.getStartupDiagnostics(), { reason: 'unknown', exitCode: 9 });
});

test('Separate stdout and stderr fragments do not create false failure classifications', async () => {
  const child = new EventEmitter();
  child.pid = 32; child.exitCode = 3; child.stdout = new EventEmitter(); child.stderr = new EventEmitter();
  const port = createKoboldCppProcessPort({ spawnImpl: () => {
    queueMicrotask(() => child.emit('spawn')); return child;
  } });
  const started = await port.startProcess({ executablePath: 'koboldcpp', args: [], cwd: '.' });
  child.stdout.emit('data', Buffer.from('CUDA out of '));
  child.stderr.emit('data', Buffer.from('memory'));
  assert.deepEqual(started.getStartupDiagnostics(), { reason: 'unknown', exitCode: 3, observedOutput: 'both' });
  child.stderr.emit('data', Buffer.from(' address already in use ' + 'x'.repeat(8192)));
  assert.deepEqual(started.getStartupDiagnostics(), { reason: 'address_in_use', exitCode: 3 });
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

test('KoboldCpp readiness rejects non-launch endpoints before any probe', async () => {
  let requests = 0;
  const port = createKoboldCppProcessPort({ fetchImpl: async () => { requests++; throw new Error('unexpected fetch'); } });
  for (const [host, portNumber] of [['external.example.test', 5001], ['127.0.0.1@external.example.test', 5001],
    ['127.0.0.1', 0], ['127.0.0.1', 65536]]) {
    await assert.rejects(port.waitUntilReady({ host, port: portNumber,
      child: { raw: { exitCode: null, signalCode: null } }, timeoutMs: 1 }), /endpoint/i);
  }
  assert.equal(requests, 0);
});

test('KoboldCpp readiness requires a loaded-model API response on the configured loopback endpoint', async () => {
  const requests = [];
  const port = createKoboldCppProcessPort({ fetchImpl: async (...args) => {
    requests.push(args); return { ok: true, async json() {
      return args[0].endsWith('/api/extra/version') ? { version: '1.0' } : { result: 'synthetic-model' };
    } };
  } });
  await port.waitUntilReady({ host: '127.0.0.1', port: 5001, child: { raw: { exitCode: null, signalCode: null } }, timeoutMs: 20 });
  assert.deepEqual(requests.map(([url]) => url), ['http://127.0.0.1:5001/api/extra/version', 'http://127.0.0.1:5001/api/v1/model']);
  assert.equal(requests[0][1].method, 'GET');
  assert.equal(requests[0][1].redirect, 'error');
});

test('llama.cpp readiness verifies health and model listing only while the listener is owned', async () => {
  const raw = { exitCode: null, signalCode: null }, requests = [], checks = [];
  const port = createProcessPort({ backend: 'llama-cpp', inspectPortOwnership: async ({ pid }) => {
    checks.push(pid); return 'owned';
  }, fetchImpl: async (url, options) => {
    requests.push([url, options.method, options.redirect]);
    return { ok: true, status: 200, json: async () => url.endsWith('/health')
      ? { status: 'ok' } : { data: [{ id: 'local-model' }] } };
  } });
  const result = await port.waitUntilReady({ host: '127.0.0.1', port: 8080,
    child: { pid: 42, raw }, timeoutMs: 100 });
  assert.deepEqual(requests, [['http://127.0.0.1:8080/health', 'GET', 'error'],
    ['http://127.0.0.1:8080/v1/models', 'GET', 'error']]);
  assert.deepEqual(checks, [42, 42, 42]);
  assert.deepEqual(result, { probes: [] });
});

test('llama.cpp readiness does not query models after listener ownership changes', async () => {
  let tick = 0, checks = 0;
  const requests = [];
  const port = createProcessPort({ backend: 'llama-cpp', now: () => ++tick,
    delay: async () => { tick += 100; }, inspectPortOwnership: async () => ++checks === 1 ? 'owned' : 'unknown',
    fetchImpl: async url => { requests.push(url); return { ok: true, json: async () => ({ status: 'ok' }) }; } });
  await assert.rejects(port.waitUntilReady({ host: '127.0.0.1', port: 8080,
    child: { pid: 42, raw: { exitCode: null, signalCode: null } }, timeoutMs: 20 }),
  { code: 'KOBOLDCPP_PORT_OWNERSHIP_UNKNOWN' });
  assert.deepEqual(requests, ['http://127.0.0.1:8080/health']);
});

test('Readiness distinguishes launcher and listener PIDs and rejects unknown ownership', async () => {
  const checked = [], requests = [];
  const port = createProcessPort({ inspectPortOwnership: async ({ pid }) => { checked.push(pid); return 'owned'; },
    fetchImpl: async (url) => { requests.push(url); return { ok: true, json: async () =>
      url.endsWith('/api/extra/version') ? { version: '1' } : { result: 'model' } }; } });
  const raw = { exitCode: null, signalCode: null };
  await port.waitUntilReady({ host: '127.0.0.1', port: 5001, child: { pid: 10, raw, listenerPid: Promise.resolve(20) }, timeoutMs: 100 });
  assert.deepEqual(checked, [20, 20, 20]);
  requests.length = 0;
  await assert.rejects(port.waitUntilReady({ host: '127.0.0.1', port: 5001,
    child: { pid: 10, raw, listenerPid: Promise.resolve(null) }, timeoutMs: 100 }), { code: 'KOBOLDCPP_PORT_OWNERSHIP_UNKNOWN' });
  assert.deepEqual(requests, []);
});

test('Readiness returns only endpoint timing and status without response bodies', async () => {
  let time = 0;
  const port = createKoboldCppProcessPort({ now: () => time, fetchImpl: async (url) => {
    time += 7;
    return { ok: true, status: 200, async json() { return url.endsWith('/api/extra/version')
      ? { version: '1.0', secret: 'private' } : { result: 'private-model' }; } };
  } });
  const result = await port.waitUntilReady({ host: '127.0.0.1', port: 5001,
    child: { raw: { exitCode: null, signalCode: null } }, timeoutMs: 100 });
  assert.deepEqual(result.probes, [
    { route: '/api/extra/version', elapsedMs: 7, statusCode: 200, outcome: 'ready' },
    { route: '/api/v1/model', elapsedMs: 7, statusCode: 200, outcome: 'ready' },
  ]);
  assert.doesNotMatch(JSON.stringify(result), /private/u);
});

test('Readiness timeout includes only the last failure status', async () => {
  let time = 0;
  const port = createKoboldCppProcessPort({ now: () => time, fetchImpl: async () => {
    time += 5; return { ok: false, status: 503 };
  }, delay: async () => { time += 10; } });
  await assert.rejects(port.waitUntilReady({ host: '127.0.0.1', port: 5001,
    child: { raw: { exitCode: null, signalCode: null } }, timeoutMs: 12 }), (error) => {
    assert.deepEqual(error.probes, [{ route: '/api/extra/version', elapsedMs: 5, statusCode: 503, outcome: 'http_error' }]);
    return error.code === 'KOBOLDCPP_READINESS_TIMEOUT';
  });
});

test('Readiness retry delays are capped by the deadline', async () => {
  let time = 0;
  let probes = 0;
  const delays = [];
  const port = createKoboldCppProcessPort({ now: () => time,
    fetchImpl: async () => { probes++; return { ok: false, status: 503 }; },
    delay: async (ms) => { delays.push(ms); time += ms; } });
  await assert.rejects(port.waitUntilReady({ host: '127.0.0.1', port: 5001,
    child: { raw: { exitCode: null, signalCode: null } }, timeoutMs: 600 }), { code: 'KOBOLDCPP_READINESS_TIMEOUT' });
  assert.deepEqual(delays, [250, 250, 100]);
  assert.equal(probes, 3);
  assert.equal(time, 600);
});

test('Cancellation during retry delay prevents further readiness probes', async () => {
  const controller = new AbortController();
  let time = 0;
  let probes = 0;
  const port = createKoboldCppProcessPort({ now: () => time,
    fetchImpl: async () => { probes++; return { ok: false, status: 503 }; },
    delay: async (ms) => { time += ms; controller.abort(); } });
  await assert.rejects(port.waitUntilReady({ host: '127.0.0.1', port: 5001,
    child: { raw: { exitCode: null, signalCode: null } }, timeoutMs: 600, signal: controller.signal }),
  { name: 'AbortError' });
  assert.equal(probes, 1);
});

test('Readiness preserves the last endpoint diagnostic when the child exits', async () => {
  const raw = { exitCode: null, signalCode: null };
  let time = 0;
  const port = createKoboldCppProcessPort({ now: () => time, fetchImpl: async () => {
    time += 3; throw Object.assign(new Error('private path'), { code: 'ECONNREFUSED' });
  }, delay: async () => { time += 5; raw.exitCode = 1; } });
  await assert.rejects(port.waitUntilReady({ host: '127.0.0.1', port: 5001, child: { raw }, timeoutMs: 100 }), (error) => {
    assert.deepEqual(error.probes, [{ route: '/api/extra/version', elapsedMs: 3, statusCode: null, outcome: 'connection_error' }]);
    assert.doesNotMatch(JSON.stringify(error.probes), /private/u);
    return true;
  });
});

test('Unrelated services and protected models cannot satisfy readiness', async () => {
  for (const version of ['', null, {}]) {
    const port = createKoboldCppProcessPort({ fetchImpl: async (url) => ({ ok: true, async json() {
      return url.endsWith('/api/extra/version') ? { version } : { result: 'synthetic-model' };
    } }), delay: async () => {} });
    await assert.rejects(port.waitUntilReady({ host: '127.0.0.1', port: 5001,
      child: { raw: { exitCode: null, signalCode: null } }, timeoutMs: 1 }), { code: 'KOBOLDCPP_READINESS_TIMEOUT' });
  }
  const port = createKoboldCppProcessPort({ fetchImpl: async (url) => ({ ok: true, async json() {
    return url.endsWith('/api/extra/version') ? { version: '1.0' } : { result: 'koboldcpp/protected-model' };
  } }), delay: async () => {} });
  await assert.rejects(port.waitUntilReady({ host: '127.0.0.1', port: 5001,
    child: { raw: { exitCode: null, signalCode: null } }, timeoutMs: 1 }), { code: 'KOBOLDCPP_READINESS_TIMEOUT' });
});

test('KoboldCpp readiness retries an unavailable or malformed model endpoint until timeout', async () => {
  let probes = 0;
  const port = createKoboldCppProcessPort({ fetchImpl: async () => { probes += 1; return { ok: true, async json() { return {}; } }; }, delay: async () => {} });
  await assert.rejects(port.waitUntilReady({ host: '127.0.0.1', port: 5001,
    child: { raw: { exitCode: null, signalCode: null } }, timeoutMs: 1 }),
  { code: 'KOBOLDCPP_READINESS_TIMEOUT', message: /timed out/u });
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
  const transient = createKoboldCppProcessPort({ fetchImpl: async (url) => {
    probes += 1;
    if (probes === 1) throw Object.assign(new Error('not listening'), { cause: Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }) });
    return { ok: true, async json() { return url.endsWith('/api/extra/version')
      ? { version: '1.0' } : { result: 'synthetic-model' }; } };
  }, delay: async () => {} });
  await transient.waitUntilReady({ host: '127.0.0.1', port: 5001,
    child: { raw: { exitCode: null, signalCode: null } }, timeoutMs: 100 });
  assert.equal(probes, 3);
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
    assert.deepEqual(options, { graceMs: 1, forceWaitMs: 1 }); target.kill('SIGTERM'); await Promise.resolve();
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
