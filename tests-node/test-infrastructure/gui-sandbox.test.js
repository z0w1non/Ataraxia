import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildSandboxConfiguration, buildSandboxExecArguments, sandboxExecutionMode, sandboxSourcePaths, sandboxRequiredDirectories, resolveGuiSandboxCommand, parseSandboxId, hasRunningSandbox, canCleanFailedSandboxLaunch, describeSandboxProgress, describeSandboxStartFailure, sandboxRunTimeout, selectSandboxPerformanceRecords, assertSandboxGuest } from './gui-sandbox.js';
import { resolveNodeTestSuiteTimeout } from '../node-test-execution-partitions.js';
import { buildNodeTestArguments } from '../node-test-suite-selection.js';
import { createSandboxTestProgress } from './gui-sandbox-progress.js';
import { performanceContext } from './test-performance-store.js';
import { isTransientSandboxReadError } from './gui-sandbox.js';
import { parseWindowsSessionLockState, selectVisualTestExecution, visualTestNames } from '../../scripts/visual-test-policy.js';

test('可視実行器は登録済みの入口だけを検証先へ渡す', () => {
  const source = readFileSync(new URL('../../scripts/run-visual-test.js', import.meta.url), 'utf8');
  assert.match(source, /selectVisualTestExecution\(name, policy, lockState\)/u);
  assert.match(source, /resolveGuiSandboxCommand\(name\)/u);
  assert.match(source, /if \(args.length\) throw/u);
  for (const name of visualTestNames) assert.ok(resolveGuiSandboxCommand(name).length > 0);
  assert.throws(() => resolveGuiSandboxCommand('integration:native-picker', ['--unexpected']));
});

test('対話Sandboxだけ分離デスクトップで接続し最小化を確認してから開始する', () => {
  const connector = readFileSync(new URL('../../scripts/connect-gui-sandbox-minimized.ps1', import.meta.url), 'utf8');
  const native = readFileSync(new URL('../../scripts/gui-sandbox-window.cs', import.meta.url), 'utf8');
  const runner = readFileSync(new URL('../../scripts/run-gui-sandbox.js', import.meta.url), 'utf8');
  assert.match(connector, /AtaraxiaSandboxWindow\]::ConnectMinimized/u);
  assert.match(native, /CreateDesktopW/u);
  assert.match(native, /EnumDesktopWindows/u);
  assert.match(native, /GetWindow\(window, 4\) == IntPtr.Zero/u);
  assert.match(native, /GetWindowLong\(window, -20\) & 0x80/u);
  assert.match(native, /sized && caption/u);
  assert.match(native, /primaryWindowCount > 1\) throw/u);
  assert.match(native, /primaryWindowCount == 1/u);
  assert.match(native, /startup\.lpDesktop = desktopName/u);
  assert.match(native, /startup\.wShowWindow = 7/u);
  assert.match(native, /SetThreadDesktop\(original\)/u);
  assert.match(native, /ShowWindowAsync\(viewer, 7\)/u);
  assert.match(native, /IsIconic\(viewer\)/u);
  assert.doesNotMatch(native, /SwitchDesktop|SetForegroundWindow/u);
  assert.doesNotMatch(runner, /if \(mode === 'minimized'\)\s*\{\s*\/\/ 接続先/u);
  assert.ok(runner.indexOf('connect-gui-sandbox-minimized.ps1') < runner.indexOf('const execute ='));
  assert.match(runner, /if \(mode === 'minimized'\)\s*\{[\s\S]*?connect-gui-sandbox-minimized\.ps1/u);
  assert.doesNotMatch(runner, /if \(mode === 'hidden'\)\s*\{[\s\S]*?connect-gui-sandbox-minimized\.ps1/u);
  assert.equal((runner.match(/connect-gui-sandbox-minimized\.ps1/gu) ?? []).length, 1);
  assert.match(runner, /openSync\(diagnosticPath, 'wx'\)/u);
  assert.match(runner, /stdio: \['ignore', 'ignore', diagnostic\]/u);
  assert.match(runner, /finally \{ closeSync\(diagnostic\); \}/u);
});

test('可視テストはロック中にホスト、それ以外はSandboxで実行する', () => {
  for (const name of visualTestNames) {
    assert.equal(selectVisualTestExecution(name, { enabled: true }, 'locked'), 'host');
    assert.equal(selectVisualTestExecution(name, { enabled: true }, 'unlocked'), 'sandbox');
    assert.equal(selectVisualTestExecution(name, { enabled: true }, 'unknown'), 'sandbox');
    assert.equal(selectVisualTestExecution(name, { enabled: true }), 'sandbox');
  }
  assert.equal(parseWindowsSessionLockState('locked\r\n'), 'locked');
  assert.equal(parseWindowsSessionLockState('unlocked\r\n'), 'unlocked');
  for (const output of ['', 'unknown', 'locked extra', null]) {
    assert.equal(parseWindowsSessionLockState(output), 'unknown');
  }
  const runner = readFileSync(new URL('../../scripts/run-visual-test.js', import.meta.url), 'utf8');
  const probe = readFileSync(new URL('../fixtures/windows/WindowsSmokeSupportMain.cs', import.meta.url), 'utf8');
  assert.match(runner, /buildWindowsSmokeSupport\(\), \['session-lock-state'\]/u);
  assert.match(probe, /WTSQuerySessionInformationW/u);
  assert.match(probe, /WTSFreeMemory/u);
});

test('方針の無効化は可視テストだけに作用し未知の設定と入口は拒否する', () => {
  for (const name of visualTestNames) {
    assert.equal(selectVisualTestExecution(name, { enabled: false }, 'unlocked'), 'host');
    assert.equal(selectVisualTestExecution(name, { enabled: false }, 'unknown'), 'host');
  }
  assert.throws(() => selectVisualTestExecution('smoke:electron:hidden', { enabled: true }, 'locked'));
  assert.throws(() => selectVisualTestExecution('smoke:electron', {}, 'locked'));
  assert.throws(() => selectVisualTestExecution('smoke:electron', { enabled: true }, 'invalid'));
});

test('共有進捗の一時的なロックは次の読み取りで再試行する', () => {
  for (const code of ['ENOENT', 'EBUSY', 'EACCES']) assert.equal(isTransientSandboxReadError({ code }), true);
  assert.equal(isTransientSandboxReadError({ code: 'EIO' }), false);
});

test('性能出力はSandbox外の実行を拒否する', () => {
  const env = { ...process.env };
  delete env.ATARAXIA_GUI_SANDBOX_GUEST;
  const script = fileURLToPath(new URL('../../scripts/export-gui-sandbox-performance.js', import.meta.url));
  const child = spawnSync(process.execPath, [script], { env, encoding: 'utf8', timeout: 5000, windowsHide: true });
  assert.notEqual(child.status, 0);
  assert.match(child.stderr, /Sandbox内でのみ性能記録を出力できます/u);
});

test('Sandbox起動失敗は診断コードだけを返し出力本文を含めない', () => {
  assert.deepEqual(describeSandboxStartFailure({ status: 2147746294, stderr: 'private path 0x800401F6' }),
    { exit_code: 2147746294, hresult: '0x800401F6', error_code: null });
  assert.deepEqual(describeSandboxStartFailure({ status: null, error: { code: 'ETIMEDOUT' }, stderr: 'private' }),
    { exit_code: null, hresult: null, error_code: 'ETIMEDOUT' });
});

test('GUI検証だけを既知の実行入口へ対応付ける', () => {
  assert.deepEqual(resolveGuiSandboxCommand('test:ui', ['--changed-path', 'src/a.js']),
    ['tests-node/run-ui-tests.js', '--changed-path', 'src/a.js']);
  assert.deepEqual(resolveGuiSandboxCommand('test:ui:changed', []), ['tests-node/run-ui-tests.js', '--changed']);
  assert.deepEqual(resolveGuiSandboxCommand('integration:native-confirmation', []),
    ['tests-node/run-isolated-integration.js', 'run-native-picker-smoke.js', '--confirmation']);
  assert.deepEqual(resolveGuiSandboxCommand('test:all:wsb', []),
    ['tests-node/run-test-and-prune.js', '--suite', 'all', '--partition', 'regular']);
  assert.deepEqual(resolveGuiSandboxCommand('test:all:links:wsb', []),
    ['tests-node/run-test-and-prune.js', '--suite', 'all', '--partition', 'links']);
  assert.deepEqual(resolveGuiSandboxCommand('smoke:electron:hidden', ['knowledge']),
    ['tests-node/run-smoke-and-prune.js', 'run-electron-hidden-ui-smoke.js', 'knowledge']);
  assert.throws(() => resolveGuiSandboxCommand('test:all', []));
  assert.throws(() => resolveGuiSandboxCommand('smoke:electron', ['& bad']));
});

test('Sandbox設定は入力と依存物を読み取り専用にし結果だけを書き込み可能にする', () => {
  const xml = buildSandboxConfiguration({ input: 'C:\\a&b', dependencies: 'C:\\deps', output: 'C:\\out' });
  assert.match(xml, /C:\\a&amp;b/u);
  assert.equal((xml.match(/<ReadOnly>true<\/ReadOnly>/gu) ?? []).length, 2);
  assert.equal((xml.match(/<ReadOnly>false<\/ReadOnly>/gu) ?? []).length, 1);
  assert.match(xml, /<Networking>Disable<\/Networking>/u);
  assert.match(xml, /C:\\AtaraxiaInput/u);
  assert.doesNotMatch(xml, /<LogonCommand>/u);
});

test('非表示実行は専用SandboxのSystem経由で開始する', () => {
  const id = '12345678-1234-1234-1234-1234567890ab';
  const args = buildSandboxExecArguments(id);
  assert.deepEqual(args.slice(0, 6), ['exec', '--id', id, '--run-as', 'System', '--raw']);
  assert.match(args.at(-1), /bootstrap\.ps1/u);
  assert.throws(() => buildSandboxExecArguments('other'));
});

test('実画面が必要な明示検証は対話ログオンで実行する', () => {
  for (const name of ['smoke:electron', 'smoke:electron-runtime', 'smoke:packaged-electron',
    'integration:native-picker', 'integration:native-confirmation']) {
    assert.equal(sandboxExecutionMode(name), 'minimized');
  }
  for (const name of ['test:ui', 'test:all:wsb', 'smoke:electron:hidden', 'smoke:electron-safe-storage']) {
    assert.equal(sandboxExecutionMode(name), 'hidden');
  }
  const id = '12345678-1234-1234-1234-1234567890ab';
  assert.equal(buildSandboxExecArguments(id, 'minimized')[4], 'ExistingLogin');
  assert.throws(() => buildSandboxExecArguments(id, 'unknown'));
});

test('Sandboxには通知本文を含め廃止したランチャーと利用者データを含めない', () => {
  assert.ok(sandboxSourcePaths.includes('licenses'));
  assert.ok(sandboxSourcePaths.includes('LICENSE'));
  assert.ok(!sandboxSourcePaths.includes('launcher'));
  assert.ok(!sandboxRequiredDirectories.includes('launcher'));
  assert.ok(!sandboxSourcePaths.includes('projects'));
});

test('自分が起動したSandboxの識別子だけを受け取る', () => {
  const id = '12345678-1234-1234-1234-1234567890ab';
  assert.equal(parseSandboxId(JSON.stringify({ SandboxId: id })), id);
  assert.throws(() => parseSandboxId('no id'));
  assert.throws(() => parseSandboxId(JSON.stringify([id, id])));
});

test('既存Sandboxがある場合は所有しないセッションを再利用しない', () => {
  assert.equal(hasRunningSandbox('{"WindowsSandboxEnvironments":[]}'), false);
  assert.equal(hasRunningSandbox('{"WindowsSandboxEnvironments":[{"Id":"existing"}]}'), true);
  assert.throws(() => hasRunningSandbox('{}'));
});

test('起動失敗後の清掃はSandboxが存在しないと確認できた場合に限る', () => {
  assert.equal(canCleanFailedSandboxLaunch({ status: 0, stdout: '{"WindowsSandboxEnvironments":[]}' }), true);
  assert.equal(canCleanFailedSandboxLaunch({ status: 0, stdout: '{"WindowsSandboxEnvironments":[{}]}' }), false);
  assert.equal(canCleanFailedSandboxLaunch({ status: 1, stdout: '' }), false);
  assert.equal(canCleanFailedSandboxLaunch({ status: 0, stdout: '{}' }), false);
});

test('性能記録はホストとSandboxを区別する', () => {
  assert.equal(performanceContext('all:regular', 'explicit', {}).execution_environment, 'host');
  assert.equal(performanceContext('all:regular', 'explicit', { ATARAXIA_GUI_SANDBOX_GUEST: '1' }).execution_environment, 'windows-sandbox');
});

test('Sandboxの進捗は既知の段階だけを表示する', () => {
  assert.equal(describeSandboxProgress('dependencies'), '依存物をSandboxへコピー中です。');
  assert.equal(describeSandboxProgress('testing'), 'SandboxでGUI検証を実行中です。');
  assert.equal(describeSandboxProgress('unknown'), null);
});

test('Sandbox内のNodeテストはホストと同じ既定の並列度を使う', () => {
  assert.deepEqual(buildNodeTestArguments(['sample.test.js']),
    ['--test', '--test-reporter=tap', 'tests-node/sample.test.js']);
});

test('Sandboxの期限は観測したファイル処理速度と件数に応じて制限する', () => {
  assert.equal(resolveNodeTestSuiteTimeout({ suiteIds: ['gui-combined'], sandboxGuest: true, fileCount: 210 }), 420_000);
  assert.equal(resolveNodeTestSuiteTimeout({ suiteIds: ['gui-combined'], sandboxGuest: true, fileCount: 5000 }), 1_200_000);
  assert.equal(resolveNodeTestSuiteTimeout({ suiteIds: ['domain'], fileCount: 210 }), 20_000);
});

test('GUI資源計測の期限はウォームアップを含む回数に応じる', () => {
  assert.equal(sandboxRunTimeout('test:ui', []), 1_800_000);
  assert.equal(sandboxRunTimeout('profile:ui-resources', ['5']), 6_000_000);
});

test('Sandboxの性能記録は所有形式と終了状態を検証する', () => {
  const valid = { schema_version: 1, owner: 'ataraxia-test-performance-v1', id: '12345678-1234-1234-1234-1234567890ab',
    recorded_at: '2026-12-20T00:00:00.000Z', context: { suite: 'gui-hidden:all' }, status: 'passed', elapsed_ms: 12 };
  assert.deepEqual(selectSandboxPerformanceRecords([valid, { ...valid, owner: 'other' }, { ...valid, elapsed_ms: -1 }]), [valid]);
  assert.throws(() => selectSandboxPerformanceRecords(null));
});

test('性能出力はSandbox外の実行を拒否する', () => {
  assert.throws(() => assertSandboxGuest({}));
  assert.throws(() => assertSandboxGuest({ ATARAXIA_GUI_SANDBOX_GUEST: '0' }));
  assert.doesNotThrow(() => assertSandboxGuest({ ATARAXIA_GUI_SANDBOX_GUEST: '1' }));
});

test('Sandboxのテスト進捗は既知のテストパスと件数だけを記録する', () => {
  const records = [];
  let now = 0;
  const progress = createSandboxTestProgress({ normalize: (file) => file?.startsWith('tests-node/') ? file : null,
    write: (record) => records.push(record), now: () => now });
  progress({ type: 'test:dequeue', data: { file: 'tests-node/a.test.js', name: 'private' } });
  now = 1000;
  progress({ type: 'test:summary', data: { file: 'tests-node/a.test.js' } });
  assert.deepEqual(records.at(-1), { completed: 1, active: [] });
  assert.doesNotMatch(JSON.stringify(records), /private/u);
});
