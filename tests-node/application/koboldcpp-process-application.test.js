import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createKoboldCppProcessApplication } from '../../src/application/koboldcpp-process-application.js';

test('初期化後に既定モデルが存在しなければ子を起動せず取得または選択を案内できる', async () => {
  let starts = 0;
  let model = null;
  const app = createKoboldCppProcessApplication({ pathApi: path.win32,
    getInstallation: async () => ({ executablePath: 'C:/runtime/server.exe' }),
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'C:/models/model.gguf', model_directories: ['C:/models'] },
      request_parameters: { context_size: 8192 }, startup_parameters: [] }),
    getModelDirectory: async () => 'C:/models',
    inspectModelFile: async file => { assert.equal(file, 'C:\\models\\model.gguf'); return model; },
    startProcess: async () => { starts++; return { pid: 42 }; },
    waitUntilReady: async () => {}, stopProcess: async () => {}, writeLog: async () => {},
  });
  await assert.rejects(app.start(), error => error.startupFailure.reason === 'model_unavailable'
    && error.startupFailure.validationIssue === 'MODEL_FILE_MISSING');
  assert.equal(starts, 0);
  model = { isFile: true, isSymbolicLink: false };
  assert.equal((await app.start()).state, 'running');
  assert.equal(starts, 1);
  await app.stop();
});

test('指定ポートが使用中なら子を起動せず競合を通知する', async () => {
  let starts = 0;
  const app = createKoboldCppProcessApplication({ pathApi: path.win32,
    getInstallation: async () => ({ executablePath: 'C:/runtime/koboldcpp.exe' }),
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'C:/models/model.gguf', model_directories: ['C:/models'] },
      request_parameters: { context_size: 8192 }, startup_parameters: [] }), getModelDirectory: async () => 'C:/models',
    ensurePortAvailable: async ({ host, port }) => {
      assert.equal(host, '127.0.0.1'); assert.equal(port, 5001);
      throw Object.assign(new Error('occupied'), { code: 'EADDRINUSE' });
    },
    startProcess: async () => { starts++; }, waitUntilReady: async () => {}, stopProcess: async () => {}, writeLog: async () => {},
  });
  await assert.rejects(app.start(), (error) => error.startupFailure.reason === 'address_in_use');
  assert.equal(starts, 0);
  assert.deepEqual(app.getStatus(), { state: 'stopped' });
});

function fixture({ ready = true, onStatusChanged, readiness, stop } = {}) {
  const events = []; const logs = []; let exits;
  const app = createKoboldCppProcessApplication({
    pathApi: path.win32,
    getInstallation: async () => ({ executablePath: 'C:\\runtime\\koboldcpp.exe' }),
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'C:/models/model.gguf', model_directories: ['C:/models'] }, request_parameters: { context_size: 8192 }, startup_parameters: [] }),
    getModelDirectory: async () => 'C:\\models',
    startProcess: async (plan) => { events.push(['start', plan]); return { pid: 42, onExit: (handler) => { exits = handler; } }; },
    waitUntilReady: async () => { events.push(['ready']); if (readiness) return readiness(); if (!ready) throw new Error('private readiness detail'); },
    stopProcess: async () => { events.push(['stop']); await stop?.(); },
    writeLog: async (entry) => logs.push(entry),
    onStatusChanged,
  });
  return { app, events, logs, exit: (...args) => exits?.(...args) };
}

test('準備済みの所有プロセスだけが起動ファイル名を公開する', async () => {
  const { app, exit } = fixture();
  assert.equal(app.getOwnedModelIdentity(), null);
  await app.start();
  assert.deepEqual(app.getOwnedModelIdentity(), { host: '127.0.0.1', port: 5001, model_id: 'model.gguf' });
  exit(0);
  assert.equal(app.getOwnedModelIdentity(), null);
});

test('実行中の読取検査は所有プロセスの準備確認を再実行し停止中は拒否する', async () => {
  let probes = 0;
  const { app, events } = fixture({ readiness: async () => {
    probes++;
    return { probes: [{ route: '/api/extra/version', elapsedMs: 2, statusCode: 200, outcome: 'ready' }] };
  } });
  await assert.rejects(app.inspectRunning(), { code: 'BACKEND_NOT_RUNNING' });
  await app.start();
  const result = await app.inspectRunning();
  assert.equal(result.pid, 42);
  assert.equal(result.port, 5001);
  assert.equal(result.probes[0].outcome, 'ready');
  assert.equal(probes, 2);
  assert.equal(events.filter(([event]) => event === 'start').length, 1);
  await app.stop();
  await assert.rejects(app.inspectRunning(), { code: 'BACKEND_NOT_RUNNING' });
});

test('検査中に停止した場合は古い応答を成功として返さない', async () => {
  let finish, entered;
  const waiting = new Promise(resolve => { entered = resolve; });
  let probes = 0;
  const { app } = fixture({ readiness: async () => {
    if (++probes === 1) return {};
    entered();
    return new Promise(resolve => { finish = resolve; });
  } });
  await app.start();
  const inspection = app.inspectRunning();
  await waiting;
  await app.stop();
  finish({});
  await assert.rejects(inspection, { code: 'BACKEND_CHANGED' });
});

test('起動失敗の診断は終了後の出力収集を待ってから記録する', async () => {
  const logs = [];
  let drained = false;
  const app = createKoboldCppProcessApplication({
    pathApi: path.win32,
    getInstallation: async () => ({ executablePath: 'C:/runtime/koboldcpp.exe' }),
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'C:/models/model.gguf', model_directories: ['C:/models'] }, request_parameters: { context_size: 8192 }, startup_parameters: [] }),
    getModelDirectory: async () => 'C:/models',
    startProcess: async () => ({ pid: 43, onExit() {},
      async waitForStartupOutput() { await Promise.resolve(); drained = true; },
      getStartupDiagnostics: () => ({ reason: drained ? 'out_of_memory' : 'unknown', exitCode: 2 }),
    }),
    waitUntilReady: async () => { throw new Error('exited'); },
    stopProcess: async () => {}, writeLog: async (entry) => logs.push(entry),
  });
  await assert.rejects(app.start(), (error) => error.startupFailure.reason === 'out_of_memory');
  assert.equal(logs.at(-1).startupFailure.reason, 'out_of_memory');
});

test('起動診断は許可した接続先別の時間と状態だけをログへ渡す', async () => {
  const probes = [{ route: '/api/extra/version', elapsedMs: 12, statusCode: 200, outcome: 'ready', body: 'private' },
    { route: 'https://external/private', elapsedMs: 1, statusCode: 200, outcome: 'ready' }];
  const success = fixture({ readiness: async () => ({ probes }) });
  await success.app.start();
  assert.deepEqual(success.logs.find((entry) => entry.event === 'koboldcpp-ready').readinessProbes,
    [{ route: '/api/extra/version', elapsedMs: 12, statusCode: 200, outcome: 'ready' }]);
  await success.app.stop();
  const failure = fixture({ readiness: async () => { throw Object.assign(new Error('private'), {
    code: 'KOBOLDCPP_READINESS_TIMEOUT', probes,
  }); } });
  await assert.rejects(failure.app.start(), (error) => error.startupFailure.reason === 'startup_timeout');
  assert.deepEqual(failure.logs.at(-1).startupFailure.readinessProbes,
    [{ route: '/api/extra/version', elapsedMs: 12, statusCode: 200, outcome: 'ready' }]);
  assert.doesNotMatch(JSON.stringify(failure.logs), /private|external/u);
});

test('起動前の設定読込失敗を実行ファイル欠落と誤分類しない', async () => {
  const logs = [];
  const app = createKoboldCppProcessApplication({ pathApi: path.win32,
    getInstallation: async () => ({ executablePath: 'C:\\runtime\\koboldcpp.exe' }),
    getSettings: async () => { throw Object.assign(new Error('private config path'), { code: 'ENOENT' }); },
    getModelDirectory: async () => 'C:\\models',
    startProcess: async () => { throw new Error('must not spawn'); },
    waitUntilReady: async () => {}, stopProcess: async () => {}, writeLog: async (entry) => logs.push(entry) });
  await assert.rejects(app.start(), (error) => error.startupFailure.reason === 'unknown');
  assert.equal(logs.at(-1).errorCode, 'ENOENT');
  assert.equal(JSON.stringify(logs).includes('private config path'), false);
});

test('プロセス生成時の実行形式エラーを診断に反映する', async () => {
  const app = createKoboldCppProcessApplication({ pathApi: path.win32,
    getInstallation: async () => ({ executablePath: 'C:\\runtime\\koboldcpp.exe' }),
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'C:/models/model.gguf', model_directories: ['C:/models'] },
      request_parameters: { context_size: 8192 }, startup_parameters: [] }),
    getModelDirectory: async () => 'C:\\models',
    startProcess: async () => { throw Object.assign(new Error('private executable path'), { code: 'ENOEXEC' }); },
    waitUntilReady: async () => { throw new Error('must not wait'); }, stopProcess: async () => {}, writeLog: async () => {} });
  await assert.rejects(app.start(), (error) => error.startupFailure.reason === 'invalid_image');
});

test('起動段階ごとの権限と欠落コードを区別する', async () => {
  for (const [phase, code, reason] of [['spawn', 'ENOENT', 'executable_missing'], ['spawn', 'EACCES', 'permission_denied'],
    ['spawn', 'EPERM', 'permission_denied'], ['ready', 'LOCAL_SOCKET_PERMISSION_DENIED', 'local_socket_denied'],
    ['ready', 'EACCES', 'unknown']]) {
    const failure = () => Object.assign(new Error('private detail'), { code });
    const app = createKoboldCppProcessApplication({ pathApi: path.win32,
      getInstallation: async () => ({ executablePath: 'C:\\runtime\\koboldcpp.exe' }),
      getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'C:/models/model.gguf', model_directories: ['C:/models'] },
        request_parameters: { context_size: 8192 }, startup_parameters: [] }), getModelDirectory: async () => 'C:\\models',
      startProcess: async () => { if (phase === 'spawn') throw failure(); return { pid: 42 }; },
      waitUntilReady: async () => { throw failure(); }, stopProcess: async () => {}, writeLog: async () => {} });
    await assert.rejects(app.start(), (error) => error.startupFailure.reason === reason, `${phase}/${code}`);
  }
});

test('実行中の子プロセス終了を状態購読先へ通知する', async () => {
  const statuses = [];
  const f = fixture({ onStatusChanged: (status) => statuses.push(status) });
  await f.app.start();
  statuses.length = 0;
  f.exit(17, null);
  assert.deepEqual(statuses, [{ state: 'stopped' }]);
  assert.deepEqual(f.app.getStatus(), { state: 'stopped' });
});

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
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'C:/models/model.gguf', model_directories: ['C:/models'] }, request_parameters: { context_size: 8192 }, startup_parameters: [] }),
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
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'C:/models/model.gguf', model_directories: ['C:/models'] }, request_parameters: { context_size: 8192 }, startup_parameters: [] }),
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

test('起動失敗後の停止失敗は所有を保持し、停止の再試行まで再起動を拒否する', async () => {
  let attempts = 0;
  const f = fixture({ ready: false, stop: async () => {
    if (++attempts === 1) throw Object.assign(new Error('private detail'), { code: 'STOP_FAILED' });
  } });
  await assert.rejects(f.app.start(), /See the application log/u);
  assert.deepEqual(f.app.getStatus(), { state: 'running', pid: 42 });
  assert.equal(f.app.getOwnedEndpoint(), null);
  await assert.rejects(f.app.start(), { code: 'BACKEND_RECOVERY_REQUIRED' });
  assert.equal(f.events.filter(([event]) => event === 'start').length, 1);
  assert.equal(f.logs.some(({ event, errorCode }) => event === 'koboldcpp-stop-failed' && errorCode === 'STOP_FAILED'), true);
  assert.equal(JSON.stringify(f.logs).includes('private detail'), false);
  assert.deepEqual(await f.app.stop(), { state: 'stopped' });
  assert.deepEqual(f.app.getStatus(), { state: 'stopped' });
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
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'C:/models/model.gguf', model_directories: ['C:/models'] }, request_parameters: { context_size: 8192 }, startup_parameters: [] }),
    getModelDirectory: async () => 'C:\\models',
    startProcess: async () => ({ pid: 43, onExit: (handler) => { onExit = handler; } }),
    waitUntilReady: async () => { onExit(9, null); },
    stopProcess: async () => {}, writeLog: async (entry) => logs.push(entry),
  });
  await assert.rejects(app.start(), /See the application log/u);
  assert.deepEqual(await app.getStatus(), { state: 'stopped' });
  assert.deepEqual(logs.map(({ event }) => event), ['koboldcpp-exit', 'koboldcpp-start-failed']);
});

test('起動失敗の終了コードと分類を安全な診断として保存し呼び出し元へ返す', async () => {
  const logs = [];
  const app = createKoboldCppProcessApplication({
    pathApi: path.win32,
    getInstallation: async () => ({ executablePath: 'C:\\runtime\\koboldcpp.exe' }),
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'C:/models/model.gguf', model_directories: ['C:/models'] }, request_parameters: { context_size: 8192 }, startup_parameters: [] }),
    getModelDirectory: async () => 'C:\\models',
    startProcess: async () => ({ pid: 43, onExit() {}, getStartupDiagnostics: () => ({ reason: 'dependency_missing', exitCode: 0xc0000135 }) }),
    waitUntilReady: async () => { throw new Error('private output'); },
    stopProcess: async () => {}, writeLog: async (entry) => logs.push(entry),
  });
  await assert.rejects(app.start(), (error) => {
    assert.deepEqual(error.startupFailure, { reason: 'dependency_missing', exitCode: 0xc0000135 });
    assert.equal(error.message.includes('private output'), false);
    return true;
  });
  assert.deepEqual(logs.at(-1).startupFailure, { reason: 'dependency_missing', exitCode: 0xc0000135 });
  assert.equal(JSON.stringify(logs).includes('private output'), false);
});

test('未知の起動失敗は許可された診断値だけを返す', async () => {
  for (const [signal, observedOutput, expected, exitCode = null, windowsStatus, lastStage] of [
    ['SIGSEGV', 'both', { signal: 'SIGSEGV', observedOutput: 'both' }],
    ['private signal', 'private output', {}],
    [null, null, { windowsStatus: 0xc1234567 }, 0xc1234567 | 0, 0xc1234567],
    [null, null, {}, 17, 0xc1234567],
    [null, 'stdout', { observedOutput: 'stdout', lastStage: 'model_loading' }, 7, null, 'model_loading'],
    [null, null, {}, 7, null, 'private stage'],
  ]) {
    const logs = [];
    const app = createKoboldCppProcessApplication({
      pathApi: path.win32,
      getInstallation: async () => ({ executablePath: 'C:\\runtime\\koboldcpp.exe' }),
      getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'C:/models/model.gguf', model_directories: ['C:/models'] }, request_parameters: { context_size: 8192 }, startup_parameters: [] }),
      getModelDirectory: async () => 'C:\\models',
      startProcess: async () => ({ pid: 43, onExit() {}, getStartupDiagnostics: () => ({ reason: 'unknown', exitCode, windowsStatus, signal, observedOutput, lastStage, text: 'private body' }) }),
      waitUntilReady: async () => { throw new Error('private error'); },
      stopProcess: async () => {}, writeLog: async (entry) => logs.push(entry),
    });
    await assert.rejects(app.start(), (error) => {
      assert.deepEqual(error.startupFailure, { reason: 'unknown', exitCode, ...expected });
      return true;
    });
    assert.deepEqual(logs.at(-1).startupFailure, { reason: 'unknown', exitCode, ...expected });
    assert.doesNotMatch(JSON.stringify(logs), /private/u);
  }
});

test('準備待ちの期限切れは分類を返し、既知の起動障害があればそれを優先する', async () => {
  for (const [reason, expected] of [['unknown', 'startup_timeout'], ['out_of_memory', 'out_of_memory'],
    ['access_violation', 'access_violation'], ['illegal_instruction', 'illegal_instruction']]) {
    const app = createKoboldCppProcessApplication({
      pathApi: path.win32,
      getInstallation: async () => ({ executablePath: 'C:\\runtime\\koboldcpp.exe' }),
      getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'C:/models/model.gguf', model_directories: ['C:/models'] }, request_parameters: { context_size: 8192 }, startup_parameters: [] }),
      getModelDirectory: async () => 'C:\\models',
      startProcess: async () => ({ pid: 43, onExit() {}, getStartupDiagnostics: () => ({ reason, exitCode: null }) }),
      waitUntilReady: async () => { throw Object.assign(new Error('private'), { code: 'KOBOLDCPP_READINESS_TIMEOUT' }); },
      stopProcess: async () => {}, writeLog: async () => {},
    });
    await assert.rejects(app.start(), (error) => error.startupFailure.reason === expected);
  }
});

test('KoboldCpp startup can be cancelled from the stop action before readiness completes', async () => {
  const events = []; const logs = []; let onExit; let readinessStarted;
  const readyStarted = new Promise((resolve) => { readinessStarted = resolve; });
  const child = { pid: 44, onExit(handler) { onExit = handler; } };
  const app = createKoboldCppProcessApplication({
    pathApi: path.win32,
    getInstallation: async () => ({ executablePath: 'C:\\runtime\\koboldcpp.exe' }),
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'C:/models/model.gguf', model_directories: ['C:/models'] }, request_parameters: { context_size: 8192 }, startup_parameters: [] }),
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
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'C:/models/model.gguf', model_directories: ['C:/models'] }, request_parameters: { context_size: 8192 }, startup_parameters: [] }),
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
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'C:/models/model.gguf', model_directories: ['C:/models'] }, request_parameters: { context_size: 8192 }, startup_parameters: [] }),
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
