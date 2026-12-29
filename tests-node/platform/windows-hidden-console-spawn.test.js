import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createWindowsHiddenConsoleSpawn } from '../../src/platform/windows-hidden-console-spawn.js';
import { buildWindowsHiddenConsoleLauncher } from '../../src/platform/windows-hidden-console-launcher-build.js';
import { establishWindowsProcessOwnership } from '../../src/platform/windows-process-ownership.js';

test('Windowsではコンソール保持用ランチャーへ引数と標準入出力をそのまま渡す', () => {
  const calls = [];
  const spawn = createWindowsHiddenConsoleSpawn({ launcherPath: 'C:\\app\\hidden-console.exe', ownerPid: 123,
    spawnProcess: (...args) => { calls.push(args); return 'child'; } });
  const options = { cwd: 'C:\\models', windowsHide: true, shell: false, stdio: ['ignore', 'pipe', 'pipe'] };
  assert.equal(spawn('C:\\app\\koboldcpp.exe', ['--model', 'C:\\models\\a b.gguf'], options), 'child');
  assert.deepEqual(calls, [['C:\\app\\hidden-console.exe',
    ['--ataraxia-owner-pid', '123', 'C:\\app\\koboldcpp.exe', '--model', 'C:\\models\\a b.gguf'], options]]);
});

test('Windowsランチャービルドは不正な出力先を拒否する', () => {
  assert.throws(() => buildWindowsHiddenConsoleLauncher({ outputPath: 'relative.exe' }), TypeError);
});

test('所有補助の準備通知後だけ再起動を予約し、不正な通知は拒否する', async () => {
  const helper = new EventEmitter();
  helper.stdout = new EventEmitter(); helper.stdout.destroy = () => {};
  const messages = [];
  helper.stdin = { unref() {}, write(value, done) { messages.push(value); done(); } };
  helper.unref = () => {};
  let call;
  const ready = establishWindowsProcessOwnership({ launcherPath: 'C:\\app\\launcher.exe', ownerPid: 123,
    executable: 'C:\\app\\app.exe', args: ['sample'], spawnProcess: (...args) => { call = args; return helper; } });
  helper.stdout.emit('data', Buffer.from('ATARAXIA_OWNER_'));
  helper.stdout.emit('data', Buffer.from('READY\n'));
  const owner = await ready;
  assert.deepEqual(call[1], ['--ataraxia-own-process', '123', 'C:\\app\\app.exe', 'sample']);
  await owner.relaunch();
  assert.deepEqual(messages, ['RELAUNCH\n']);
  const invalid = new EventEmitter();
  invalid.stdout = new EventEmitter();
  const rejected = establishWindowsProcessOwnership({ launcherPath: 'C:\\app\\launcher.exe',
    executable: 'C:\\app\\app.exe', spawnProcess: () => invalid });
  invalid.stdout.emit('data', Buffer.from('untrusted\n'));
  await assert.rejects(rejected, { code: 'PROCESS_OWNERSHIP_UNAVAILABLE' });
});

test('所有補助の通知が期限内に届かなければ起動を拒否し、作成した補助だけを回収する', async () => {
  const helper = new EventEmitter();
  helper.stdout = new EventEmitter();
  let killed = 0;
  helper.kill = () => { killed++; };
  const ready = establishWindowsProcessOwnership({ launcherPath: 'C:\\app\\launcher.exe',
    executable: 'C:\\app\\app.exe', startupTimeoutMs: 20, spawnProcess: () => helper });
  await assert.rejects(ready, { code: 'PROCESS_OWNERSHIP_UNAVAILABLE' });
  helper.stdout.emit('data', Buffer.from('ATARAXIA_OWNER_READY\n'));
  helper.emit('exit', 1);
  assert.equal(killed, 1);
});

test('待受PID通知は起動補助の先頭行だけを受け取り不正な通知を拒否する', async () => {
  for (const [line, expected] of [['ATARAXIA_CHILD_PID:123\n', 123], ['untrusted\nATARAXIA_CHILD_PID:123\n', null],
    ['ATARAXIA_CHILD_PID:0\n', null]]) {
    const child = new EventEmitter(); child.stderr = new EventEmitter(); child.pid = 99;
    const start = createWindowsHiddenConsoleSpawn({ launcherPath: 'C:\\app\\launcher.exe', reportChildPid: true,
      spawnProcess: (_exe, args) => { assert.equal(args[0], '--ataraxia-report-child-pid'); return child; } });
    const launched = start('C:\\app\\backend.exe', [], { stdio: ['ignore', 'pipe', 'pipe'] });
    child.stderr.emit('data', Buffer.from(line.slice(0, 8)));
    child.stderr.emit('data', Buffer.from(line.slice(8)));
    assert.equal(await launched.ataraxiaListenerPid, expected);
  }
});
