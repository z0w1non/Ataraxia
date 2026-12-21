import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

test('配布と検証の実行経路はPowerShell資産を必要としない', () => {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
    .split(/\r?\n/u).filter(Boolean);
  const active = files.filter((file) => existsSync(file));
  // 開発用Sandboxの起動と、明示的な可視検証の接続画面最小化に限り許可する。
  assert.deepEqual(active.filter((file) => /\.(?:ps1|psm1|psd1|xaml)$/iu.test(file)).sort(),
    ['scripts/connect-gui-sandbox-minimized.ps1', 'scripts/gui-sandbox-bootstrap.ps1']);
});

test('Windows統合検証はPowerShellを経由せず共有ネイティブ補助を使う', () => {
  for (const [file, operation] of [
    ['tests-node/run-native-picker-smoke.js', 'picker'],
    ['tests-node/run-electron-gui-smoke.js', 'token'],
    ['tests-node/run-whisper-local-evaluation.js', 'speech'],
  ]) {
    const source = readFileSync(file, 'utf8');
    assert.match(source, /buildWindowsSmokeSupport/u);
    assert.ok(source.includes("'" + operation + "'"));
    assert.doesNotMatch(source, /powershell(?:\.exe)?|['"]pwsh['"]/iu);
  }
});
