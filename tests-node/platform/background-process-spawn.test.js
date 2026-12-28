import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlatformBackgroundSpawn } from '../../src/platform/background-process-spawn.js';

test('POSIXの起動はWindows専用ランチャーを取得せず標準のプロセス起動を使う', () => {
  for (const platform of ['linux', 'darwin']) {
    const calls = [];
    const start = createPlatformBackgroundSpawn({ platform,
      resolveWindowsLauncher: () => { throw new Error('Windows launcher must not be resolved'); },
      spawnProcess: (...args) => { calls.push(args); return 'child'; } });
    const options = { detached: true, shell: false, stdio: ['ignore', 'pipe', 'pipe'] };
    assert.equal(start('/opt/koboldcpp', ['--model', 'a b'], options), 'child');
    assert.deepEqual(calls, [['/opt/koboldcpp', ['--model', 'a b'], options]]);
  }
});

test('Windowsだけ非表示ランチャーを経由し起動失敗時に直接起動へ戻さない', () => {
  const calls = [];
  const start = createPlatformBackgroundSpawn({ platform: 'win32',
    resolveWindowsLauncher: () => 'C:\\app\\launcher.exe',
    spawnProcess: (...args) => { calls.push(args); return 'child'; } });
  const options = { detached: false, shell: false, stdio: ['ignore', 'pipe', 'pipe'] };
  assert.equal(start('C:\\app\\koboldcpp.exe', ['--model', 'a b'], options), 'child');
  assert.deepEqual(calls, [['C:\\app\\launcher.exe', ['--ataraxia-owner-pid', String(process.pid), 'C:\\app\\koboldcpp.exe', '--model', 'a b'],
    { ...options, windowsHide: true }]]);
  const failed = createPlatformBackgroundSpawn({ platform: 'win32',
    resolveWindowsLauncher: () => { throw new Error('launcher unavailable'); },
    spawnProcess: () => { throw new Error('unexpected direct spawn'); } });
  assert.throws(() => failed('C:\\app\\koboldcpp.exe', [], options), /launcher unavailable/u);
});

test('未対応OSと不正な起動契約を拒否する', () => {
  assert.throws(() => createPlatformBackgroundSpawn({ platform: 'unknown' }), TypeError);
  assert.throws(() => createPlatformBackgroundSpawn({ platform: 'win32' }), TypeError);
  assert.throws(() => createPlatformBackgroundSpawn({ platform: 'linux', spawnProcess: null }), TypeError);
});
