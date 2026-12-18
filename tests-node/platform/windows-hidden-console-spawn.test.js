import test from 'node:test';
import assert from 'node:assert/strict';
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
