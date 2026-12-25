import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createWindowsHiddenConsoleSpawn } from '../../src/platform/windows-hidden-console-spawn.js';
import { buildWindowsHiddenConsoleLauncher } from '../../src/platform/windows-hidden-console-launcher-build.js';

test('Windowsではコンソール保持用ランチャーへ引数と標準入出力をそのまま渡す', () => {
  const calls = [];
  const spawn = createWindowsHiddenConsoleSpawn({ launcherPath: 'C:\\app\\hidden-console.exe',
    spawnProcess: (...args) => { calls.push(args); return 'child'; } });
  const options = { cwd: 'C:\\models', windowsHide: true, shell: false, stdio: ['ignore', 'pipe', 'pipe'] };
  assert.equal(spawn('C:\\app\\koboldcpp.exe', ['--model', 'C:\\models\\a b.gguf'], options), 'child');
  assert.deepEqual(calls, [['C:\\app\\hidden-console.exe',
    ['C:\\app\\koboldcpp.exe', '--model', 'C:\\models\\a b.gguf'], options]]);
});

test('Windowsランチャービルドは不正な出力先を拒否する', () => {
  assert.throws(() => buildWindowsHiddenConsoleLauncher({ outputPath: 'relative.exe' }), TypeError);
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
