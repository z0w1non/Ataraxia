import test from 'node:test';
import assert from 'node:assert/strict';
import { runGuiTestCommands, selectGuiSmokeFeatures, orderGuiSuitesForFeedback } from './gui-test-runner.js';
import { summarizeTestFileTimings } from './node-test-timing-reporter.js';

test('開発時の逐次実行は比較可能な失敗履歴を優先し欠測時は元の順序を保つ', () => {
  const environment = { mode: 'explicit', node: 'v22', platform: 'win32' };
  const record = (suite, status, elapsed_ms, overrides = {}) => ({
    schema_version: 1, context: { ...environment, suite: suite + ':regular', ...overrides }, status, elapsed_ms,
  });
  const ids = ['gui-a', 'gui-b', 'gui-c'];
  const history = [record('gui-a', 'passed', 100), record('gui-b', 'failed', 50),
    record('gui-c', 'failed', 1, { node: 'other' })];
  assert.deepEqual(orderGuiSuitesForFeedback(ids, history, environment), ['gui-b', 'gui-a', 'gui-c']);
  assert.deepEqual(orderGuiSuitesForFeedback(ids, [], environment), ids);
  assert.deepEqual(ids, ['gui-a', 'gui-b', 'gui-c']);
});

test('GUI suiteの証跡整理は成功時に一度だけ実行する', () => {
  const calls = [];
  const code = runGuiTestCommands(['gui-a', 'gui-b'], (args) => {
    calls.push(args);
    return { status: 0 };
  });
  assert.equal(code, 0);
  assert.deepEqual(calls.map((args) => args[0]), [
    'tests-node/run-test-and-prune.js', 'tests-node/run-test-and-prune.js',
    'tests-node/run-electron-hidden-ui-smoke.js', 'tests-node/prune-evidence.js',
  ]);
  assert.ok(calls[0].includes('--defer-prune'));
  assert.ok(calls[1].includes('--defer-prune'));
  assert.deepEqual(calls[3], ['tests-node/prune-evidence.js', '--apply']);
});

test('GUI suite失敗時も整理し最初の失敗を返す', () => {
  const calls = [];
  const code = runGuiTestCommands(['gui-a', 'gui-b'], (args) => {
    calls.push(args);
    return { status: args[0].includes('prune-evidence') ? 2 : 1 };
  });
  assert.equal(code, 1);
  assert.equal(calls.length, 2);
  assert.equal(calls[1][0], 'tests-node/prune-evidence.js');
});

test('GUI実行の段階と整理の時間を個別に通知する', () => {
  const measurements = [];
  let time = 0;
  runGuiTestCommands(['gui-a'], () => ({ status: 0 }), {
    now: () => (time += 5), onMeasurement: (entry) => measurements.push(entry),
  });
  assert.deepEqual(measurements.map(({ stage, elapsed_ms }) => [stage, elapsed_ms]), [
    ['gui-a', 5], ['hidden-ui', 5], ['evidence-prune', 5],
  ]);
});

test('ファイル時間はファイル単位の集計だけを使い失敗を保持する', () => {
  assert.deepEqual(summarizeTestFileTimings([
    { type: 'test:pass', data: { file: 'a.test.js', details: { duration_ms: 100 } } },
    { type: 'test:summary', data: { file: 'a.test.js', duration_ms: 12, success: true } },
    { type: 'test:summary', data: { file: 'b.test.js', duration_ms: 25, success: false } },
    { type: 'test:summary', data: { duration_ms: 40, success: false } },
  ]), [{ file: 'b.test.js', elapsed_ms: 25, passed: false }, { file: 'a.test.js', elapsed_ms: 12, passed: true }]);
});

test('GUI機能選択は監査済み変更だけを絞り、共有・不明変更を全件へ広げる', () => {
  assert.deepEqual(selectGuiSmokeFeatures(['src/electron/gui-smoke-display-settings.js']), ['settings']);
  assert.deepEqual(selectGuiSmokeFeatures(['src/electron/gui-smoke-media.js',
    'src/electron/gui-smoke-command-policy.js']), ['settings', 'media']);
  assert.equal(selectGuiSmokeFeatures(['src/electron/main.js']), null);
  assert.equal(selectGuiSmokeFeatures(['src/electron/gui-smoke-conversation-checks.js']), null);
  assert.equal(selectGuiSmokeFeatures(['src/electron/gui-smoke-project-accordion.js']), null);
  assert.equal(selectGuiSmokeFeatures(['src/electron/gui-smoke-settings-search.js']), null);
  assert.equal(selectGuiSmokeFeatures([]), null);
  const calls = [];
  runGuiTestCommands(['gui-a'], (args) => { calls.push(args); return { status: 0 }; }, { features: ['settings', 'media'] });
  assert.deepEqual(calls.slice(1, 3), [
    ['tests-node/run-electron-hidden-ui-smoke.js', 'settings'],
    ['tests-node/run-electron-hidden-ui-smoke.js', 'media'],
  ]);
});
