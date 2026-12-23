import test from 'node:test';
import { createBackgroundProcessOptions } from '../../src/platform/background-process-options.js';
import assert from 'node:assert/strict';

test('background processes cannot inherit a terminal or open a Windows console', () => {
  const options = createBackgroundProcessOptions({ platform: 'win32', cwd: 'C:\\work', stdio: ['pipe', 'pipe', 'pipe'] });
  assert.deepEqual(options, { cwd: 'C:\\work', shell: false, windowsHide: true, detached: false,
    stdio: ['pipe', 'pipe', 'pipe'] });
  assert.equal(createBackgroundProcessOptions({ platform: 'linux', stdio: 'ignore' }).detached, true);
  for (const stdio of ['inherit', ['ignore', 'inherit', 'pipe'], [0, 1, 2]]) {
    assert.throws(() => createBackgroundProcessOptions({ platform: 'win32', stdio }));
  }
});
import { EventEmitter } from 'node:events';
import { readFile } from 'node:fs/promises';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import { createNodeProcessRunner } from '../../src/platform/node-process-runner.js';

function childFixture({ closeOnKill = true } = {}) {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.killSignals = [];
  child.kill = (signal) => {
    child.killSignals.push(signal);
    if (closeOnKill) queueMicrotask(() => child.emit('close', null, signal));
    return true;
  };
  return child;
}

test('process adapters obtain OS path rules from the shared Node Path Adapter', async () => {
  for (const file of ['node-process-runner.js', 'process-tree-termination.js']) {
    const source = await readFile(new URL(`../../src/platform/${file}`, import.meta.url), 'utf8');
    assert.match(source, /createNodePathAdapter\(\{\s*platform\s*\}\)/u, file);
    assert.doesNotMatch(source, /node:path|path\.(?:win32|posix)/u, file);
  }
});

test('runs an approved command without a shell in the assigned workspace and bounds sanitized output', async () => {
  const child = childFixture();
  const calls = [];
  const runner = createNodeProcessRunner({ spawnProcess: (...args) => { calls.push(args); return child; } });
  const running = runner.run({ id: 'git_status', executable: 'git', arguments: ['status'], timeout_seconds: 5 }, 'C:\\workspace');
  child.stdout.write(`ok\u001b[31m red\u001b[0m\0${'x'.repeat(300_000)}TAIL_SUMMARY`);
  child.stderr.write('warning\u0007');
  child.emit('close', 2, null);
  const result = await running;
  assert.deepEqual(calls, [['git', ['status'], { cwd: 'C:\\workspace', shell: false, windowsHide: true, detached: false, stdio: ['ignore', 'pipe', 'pipe'] }]]);
  assert.equal(result.command_id, 'git_status');
  assert.equal(result.exit_code, 2);
  assert.equal(result.timed_out, false);
  assert.equal(result.stdout.includes('\u001b'), false);
  assert.equal(result.stdout.includes('\0'), false);
  assert.equal(result.stdout.length <= 20_000, true);
  assert.equal(result.stdout.endsWith('TAIL_SUMMARY'), true, 'bounded output must retain the command summary at EOF');
  assert.equal(result.stderr, 'warning');
});

test('停止信号は実行中の子ツリーを終了し、終了を待ってから拒否する', async () => {
  const child = childFixture();
  const controller = new AbortController();
  const terminated = [];
  const runner = createNodeProcessRunner({ platform: 'linux', spawnProcess: () => child,
    terminateProcessTree: async (target) => { terminated.push(target); queueMicrotask(() => child.emit('close', null, 'SIGTERM')); } });
  const running = runner.run({ id: 'slow', executable: 'tool', arguments: [], timeout_seconds: 5 }, '/workspace', { signal: controller.signal });
  const rejected = assert.rejects(running, { name: 'AbortError' });
  controller.abort();
  await rejected;
  assert.deepEqual(terminated, [child]);
  let spawned = false;
  const neverStart = createNodeProcessRunner({ platform: 'linux', spawnProcess: () => { spawned = true; return child; } });
  await assert.rejects(neverStart.run({ id: 'slow', executable: 'tool', arguments: [], timeout_seconds: 5 }, '/workspace',
    { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(spawned, false);
});

test('終了できない子プロセスは未確認として報告する', async () => {
  const child = childFixture();
  const controller = new AbortController();
  const runner = createNodeProcessRunner({ platform: 'linux', spawnProcess: () => child,
    terminateProcessTree: async () => { throw new Error('termination failed'); } });
  const running = runner.run({ id: 'slow', executable: 'tool', arguments: [], timeout_seconds: 5 }, '/workspace',
    { signal: controller.signal });
  controller.abort();
  await assert.rejects(running, { code: 'PROCESS_TERMINATION_UNCONFIRMED' });
  child.emit('close', null, 'SIGTERM');
});

test('親が先に終了しても子ツリーの停止確認を待つ', async () => {
  const child = childFixture();
  const controller = new AbortController();
  let failTermination;
  const runner = createNodeProcessRunner({ platform: 'linux', spawnProcess: () => child,
    terminateProcessTree: () => new Promise((_, reject) => { failTermination = reject; }) });
  const running = runner.run({ id: 'slow', executable: 'tool', arguments: [], timeout_seconds: 5 }, '/workspace',
    { signal: controller.signal });
  controller.abort();
  await Promise.resolve();
  child.emit('close', null, 'SIGTERM');
  failTermination(new Error('descendant still running'));
  await assert.rejects(running, { code: 'PROCESS_TERMINATION_UNCONFIRMED' });
});

test('設定期限までは停止せず期限に達したコマンドを停止してタイムアウトを報告する', async (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const child = childFixture();
  const terminated = [];
  const runner = createNodeProcessRunner({ spawnProcess: () => child, platform: 'linux',
    terminateProcessTree: async (target) => { terminated.push(target); child.emit('close', null, 'SIGTERM'); } });
  const running = runner.run({ id: 'slow', executable: 'tool', arguments: [], timeout_seconds: 1 }, '/workspace');
  context.mock.timers.tick(999);
  await Promise.resolve();
  assert.deepEqual(terminated, []);
  context.mock.timers.tick(1);
  const result = await running;
  assert.deepEqual(terminated, [child]);
  assert.equal(result.timed_out, true);
  assert.equal(result.exit_code, null);
});

test('starts commands in an isolated process group on POSIX platforms', async () => {
  const child = childFixture();
  let options;
  const runner = createNodeProcessRunner({ platform: 'linux', spawnProcess: (_executable, _args, selected) => { options = selected; return child; },
    terminateProcessTree: async (target) => target.emit('close', 0, null) });
  const running = runner.run({ id: 'git_status', executable: 'git', arguments: ['status'], timeout_seconds: 5 }, '/workspace');
  child.emit('close', 0, null);
  await running;
  assert.equal(options.detached, true);
});

test('validates the workspace using the selected platform path grammar before spawning', async () => {
  let spawnCount = 0;
  const runner = createNodeProcessRunner({ platform: 'linux', pathApi: path.posix,
    spawnProcess: () => {
      spawnCount += 1;
      const child = childFixture();
      queueMicrotask(() => child.emit('close', 0, null));
      return child;
    } });

  await assert.rejects(runner.run({ id: 'git_status', executable: 'git', arguments: [], timeout_seconds: 5 }, 'C:\\workspace'),
    /invalid approved command or workspace/u);
  assert.equal(spawnCount, 0);
});

test('reports process start failure without returning exception details as command output', async () => {
  const runner = createNodeProcessRunner({ spawnProcess: () => { throw new Error('private path detail'); } });
  await assert.rejects(runner.run({ id: 'missing', executable: 'no-such-tool', arguments: [], timeout_seconds: 1 }, '/workspace'), {
    code: 'PROCESS_START_FAILED',
    message: 'Approved command could not be started.',
  });
});

test('rejects unsupported process platforms even when a custom terminator is injected', () => {
  assert.throws(() => createNodeProcessRunner({ platform: 'freebsd', terminateProcessTree: async () => {} }), /supported platform/u);
});
