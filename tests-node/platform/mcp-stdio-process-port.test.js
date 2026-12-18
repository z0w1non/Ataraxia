import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import os from 'node:os';
import { createMcpStdioProcessPort } from '../../src/platform/mcp-stdio-process-port.js';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';

function fakeSpawnState() {
  const state = { executable: '', args: [], options: null, input: '', child: null, kills: 0 };
  const spawnProcess = (executable, args, options) => {
    const child = new EventEmitter();
    child.pid = 1234; child.exitCode = null; child.signalCode = null;
    child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough();
    child.stdin.on('data', (chunk) => { state.input += chunk.toString('utf8'); });
    state.executable = executable; state.args = args; state.options = options; state.child = child;
    queueMicrotask(() => child.emit('spawn'));
    return child;
  };
  const killProcessTree = async (child) => {
    state.kills += 1; child.exitCode = 0; child.emit('close', 0, null);
  };
  return { state, spawnProcess, killProcessTree };
}

for (const { platform, workingDirectory, wrongGrammarDirectory } of [
  { platform: 'win32', workingDirectory: 'C:\\synthetic\\project', wrongGrammarDirectory: 'synthetic\\project' },
  { platform: 'darwin', workingDirectory: '/synthetic/project', wrongGrammarDirectory: 'C:\\synthetic\\project' },
  { platform: 'linux', workingDirectory: '/synthetic/project', wrongGrammarDirectory: 'C:\\synthetic\\project' },
]) {
  test(`validates MCP stdio working directory with injected ${platform} path grammar`, async () => {
    const fake = fakeSpawnState();
    const port = createMcpStdioProcessPort({ platform, pathApi: createNodePathAdapter({ platform }).pathApi,
      spawnProcess: fake.spawnProcess, killProcessTree: fake.killProcessTree, readEnvironment: () => undefined });
    const session = await port.start({ executable: 'node', arguments: [], timeout_seconds: 2 }, workingDirectory, {});
    assert.equal(fake.state.options.cwd, workingDirectory);
    await port.stop(session);
    await assert.rejects(port.start({ executable: 'node', arguments: [], timeout_seconds: 2 }, wrongGrammarDirectory, {}),
      { code: 'MCP_STDIO_PROCESS_INVALID' });
    assert.equal(fake.state.options.cwd, workingDirectory, 'invalid path grammar must be rejected before spawn');
  });
}

test('starts MCP process without a shell and passes only fixed plus explicitly selected environment values', async () => {
  const fake = fakeSpawnState();
  const port = createMcpStdioProcessPort({ spawnProcess: fake.spawnProcess, platform: 'win32', killProcessTree: fake.killProcessTree,
    readEnvironment: (name) => ({ PATH: 'safe-path', SECRET_NOT_SELECTED: 'hidden' })[name] });
  const session = await port.start({ executable: 'C:\\Program Files\\node.exe', arguments: ['server.js'], timeout_seconds: 12 },
    path.resolve(os.tmpdir(), 'project'), { TOKEN: 'selected-secret' });
  assert.equal(fake.state.options.shell, false);
  assert.equal(fake.state.options.detached, false);
  assert.deepEqual(fake.state.args, ['server.js']);
  assert.deepEqual(fake.state.options.env, { PATH: 'safe-path', TOKEN: 'selected-secret' });
  assert.equal('SECRET_NOT_SELECTED' in fake.state.options.env, false);
  await port.writeLine(session, '{"jsonrpc":"2.0"}');
  assert.equal(fake.state.input, '{"jsonrpc":"2.0"}\n');
  await port.stop(session);
  assert.equal(fake.state.kills, 1);
});

for (const platform of ['darwin', 'linux']) {
  test(`${platform} のMCPプロセスに必要な標準環境だけを渡す`, async () => {
    const fake = fakeSpawnState();
    const environment = { PATH: '/usr/bin', HOME: '/home/example', TMPDIR: '/tmp/example', LANG: 'ja_JP.UTF-8',
      LC_ALL: 'C', LC_CTYPE: 'UTF-8', USERPROFILE: 'windows-only', SECRET: 'private' };
    const port = createMcpStdioProcessPort({ platform, spawnProcess: fake.spawnProcess,
      killProcessTree: fake.killProcessTree, readEnvironment: (name) => environment[name] });
    const session = await port.start({ executable: '/usr/bin/node', arguments: [], timeout_seconds: 2 }, '/project', {});
    assert.deepEqual(fake.state.options.env, { PATH: '/usr/bin', HOME: '/home/example', TMPDIR: '/tmp/example',
      LANG: 'ja_JP.UTF-8', LC_ALL: 'C', LC_CTYPE: 'UTF-8' });
    await port.stop(session);
  });
}

test('reads bounded UTF-8 JSONL records and rejects invalid requests and over-limit output', async () => {
  const fake = fakeSpawnState();
  const port = createMcpStdioProcessPort({ spawnProcess: fake.spawnProcess, killProcessTree: fake.killProcessTree,
    readEnvironment: () => undefined });
  const session = await port.start({ executable: 'node', arguments: [], timeout_seconds: 2 }, path.resolve(os.tmpdir()), {});
  await assert.rejects(port.writeLine(session, 'one\ntwo'), /invalid/i);
  fake.state.child.stdout.write(Buffer.from('{"result":"✓"}\r\n', 'utf8'));
  assert.equal(await port.readLine(session, 64, 1), '{"result":"✓"}');
  fake.state.child.stdout.write(Buffer.from('x'.repeat(128) + '\n'));
  await assert.rejects(port.readLine(session, 32, 1), /byte limit/i);
  await port.stop(session);
});

test('rejects invalid UTF-8 and terminated JSONL output without returning partial data', async () => {
  const fake = fakeSpawnState();
  const port = createMcpStdioProcessPort({ spawnProcess: fake.spawnProcess, killProcessTree: fake.killProcessTree,
    readEnvironment: () => undefined });
  const session = await port.start({ executable: 'node', arguments: [], timeout_seconds: 2 }, path.resolve(os.tmpdir()), {});
  fake.state.child.stdout.write(Buffer.from([0xc3, 0x28, 0x0a]));
  await assert.rejects(port.readLine(session, 32, 1), /invalid UTF-8/i);
  await port.stop(session);
});

test('rejects unsupported process platforms even when a custom terminator is injected', () => {
  const fake = fakeSpawnState();
  assert.throws(() => createMcpStdioProcessPort({ platform: 'freebsd', spawnProcess: fake.spawnProcess,
    killProcessTree: fake.killProcessTree, readEnvironment: () => undefined }), /supported platform/u);
});

test('終了失敗時にストリームと待機要求を整理し終了を再試行できる', async () => {
  const fake = fakeSpawnState();
  let attempts = 0;
  const port = createMcpStdioProcessPort({ spawnProcess: fake.spawnProcess, readEnvironment: () => undefined,
    killProcessTree: async (child) => {
      if (++attempts === 1) throw new Error('termination failed');
      await fake.killProcessTree(child);
    } });
  const session = await port.start({ executable: 'node', arguments: [], timeout_seconds: 2 }, path.resolve(os.tmpdir()), {});
  const waiting = assert.rejects(port.readLine(session, 64, 10), { name: 'AbortError' });
  await assert.rejects(port.stop(session), /termination failed/u);
  await waiting;
  assert.equal(session.child.stdin.destroyed, true);
  assert.equal(session.child.stdout.destroyed, true);
  assert.equal(session.child.stderr.destroyed, true);
  await port.stop(session);
  await port.stop(session);
  assert.equal(attempts, 2);
});

test('同時終了は一つの終了処理を共有する', async () => {
  const fake = fakeSpawnState();
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let attempts = 0;
  const port = createMcpStdioProcessPort({ spawnProcess: fake.spawnProcess, readEnvironment: () => undefined,
    killProcessTree: async (child) => { attempts++; await gate; await fake.killProcessTree(child); } });
  const session = await port.start({ executable: 'node', arguments: [], timeout_seconds: 2 }, path.resolve(os.tmpdir()), {});
  const first = port.stop(session);
  const second = port.stop(session);
  let secondCompleted = false;
  void second.then(() => { secondCompleted = true; });
  await Promise.resolve();
  assert.equal(secondCompleted, false);
  release();
  await Promise.all([first, second]);
  assert.equal(attempts, 1);
});

test('起動中の取消と書込み待機の取消で処理を残さない', async () => {
  const fake = fakeSpawnState();
  const port = createMcpStdioProcessPort({ spawnProcess: fake.spawnProcess, killProcessTree: fake.killProcessTree,
    readEnvironment: () => undefined });
  const command = { executable: 'node', arguments: [], timeout_seconds: 2 };
  const starting = new AbortController();
  const start = port.start(command, path.resolve(os.tmpdir()), {}, starting.signal);
  starting.abort();
  await assert.rejects(start, { name: 'AbortError' });
  assert.equal(fake.state.kills, 1);

  const session = await port.start(command, path.resolve(os.tmpdir()), {});
  session.child.stdin.write = () => false;
  const writing = new AbortController();
  const write = port.writeLine(session, 'request', writing.signal);
  writing.abort();
  await assert.rejects(write, { name: 'AbortError' });
  await port.stop(session);
  assert.equal(fake.state.kills, 2);
});

test('起動通知前に取り消したプロセスが遅れて起動した場合も停止する', async () => {
  const fake = fakeSpawnState();
  const controller = new AbortController();
  const port = createMcpStdioProcessPort({ readEnvironment: () => undefined, killProcessTree: fake.killProcessTree,
    spawnProcess(...args) {
      const child = fake.spawnProcess(...args);
      child.pid = undefined;
      controller.abort();
      return child;
    } });
  await assert.rejects(port.start({ executable: 'node', arguments: [], timeout_seconds: 2 },
    path.resolve(os.tmpdir()), {}, controller.signal), { name: 'AbortError' });
  await Promise.resolve();
  assert.equal(fake.state.kills, 1);
  assert.equal(fake.state.child.stdout.destroyed, true);
});
