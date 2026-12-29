import test from 'node:test';
import assert from 'node:assert/strict';
import { runGuiTestCommands, selectGuiSmokeFeatures, selectGuiChangeImpact, orderGuiSuitesForFeedback, parseGuiTestArguments, isGuiSmokeOnlyChange } from './gui-test-runner.js';
import { UNCONFIRMED_PROCESS_EXIT_CODE } from '../owned-smoke-environment.js';

test('子プロセスの終了未確認時は後続検証と証跡削除を開始しない', () => {
  const calls = [];
  const status = runGuiTestCommands(['gui-a'], (args) => {
    calls.push(args);
    return { status: UNCONFIRMED_PROCESS_EXIT_CODE };
  });
  assert.equal(status, UNCONFIRMED_PROCESS_EXIT_CODE);
  assert.equal(calls.length, 1);
});
import { summarizeTestFileTimings } from './node-test-timing-reporter.js';

test('非GUIと確認できた変更だけElectron検証を省略する', () => {
  assert.equal(selectGuiChangeImpact(['docs/DEVELOPMENT_PLAN.md']).kind, 'none');
  const sources = new Map([['scripts/development-progress.js', ''], ['src/domain/core-workflow-benchmark.js', '']]);
  assert.equal(selectGuiChangeImpact(['scripts/development-progress.js', 'src/domain/core-workflow-benchmark.js'], { sources }).kind, 'none');
  assert.equal(selectGuiChangeImpact(['docs/DEVELOPMENT_PLAN.md', 'src/electron/main.js']).kind, 'unknown');
  assert.equal(selectGuiChangeImpact(['src/domain/session-summary.js']).kind, 'unknown');
  assert.equal(selectGuiChangeImpact(['src/domain/core-workflow-benchmark.js'], { deletedPaths: ['src/domain/core-workflow-benchmark.js'] }).kind, 'unknown');
  assert.equal(selectGuiChangeImpact([]).kind, 'unknown');
  assert.equal(selectGuiChangeImpact(['../docs/example.md']).kind, 'unknown');
  const calls = [];
  assert.equal(runGuiTestCommands(['gui-a'], (args) => { calls.push(args); return { status: 0 }; },
    { impact: 'none' }), 0);
  assert.deepEqual(calls, []);
});

test('非GUI登録済みでもGUIから間接参照されれば省略しない', () => {
  const sources = new Map([
    ['src/domain/core-workflow-benchmark.js', 'export const value = 1;'],
    ['src/application/bridge.js', "import { value } from '../domain/core-workflow-benchmark.js';"],
    ['src/electron/main.js', "import '../application/bridge.js';"],
  ]);
  assert.equal(selectGuiChangeImpact(['src/domain/core-workflow-benchmark.js'], { sources }).kind, 'unknown');
  sources.delete('src/electron/main.js');
  assert.equal(selectGuiChangeImpact(['src/domain/core-workflow-benchmark.js'], { sources }).kind, 'unknown');
  sources.delete('src/application/bridge.js');
  assert.equal(selectGuiChangeImpact(['src/domain/core-workflow-benchmark.js'], { sources }).kind, 'none');
});

test('未登録のDomain・開発用資料・単体テストも依存を確認して分類する', () => {
  const sources = new Map([
    ['src/domain/new-calculation.js', 'export const value = 1;'],
    ['src/domain/derived-calculation.js', "import { value } from './new-calculation.js';"],
    ['scripts/evaluate-new.js', "import '../src/domain/derived-calculation.js';"],
    ['tests-node/domain/new-calculation.test.js', "import '../../src/domain/new-calculation.js';"],
  ]);
  for (const file of ['src/domain/new-calculation.js', 'scripts/evaluate-new.js', 'tests-node/domain/new-calculation.test.js']) {
    assert.equal(selectGuiChangeImpact([file], { sources }).kind, 'none', file);
  }
  sources.set('src/electron/main.js', "import '../domain/derived-calculation.js';");
  assert.equal(selectGuiChangeImpact(['src/domain/new-calculation.js'], { sources }).kind, 'unknown');
  sources.set('src/application/dynamic.js', ['export const load = (name) => ', 'import', '(name);'].join(''));
  assert.equal(selectGuiChangeImpact(['scripts/evaluate-new.js'], { sources }).kind, 'unknown');
});

test('明示変更パスは作業ツリー全体の変更選択と区別する', () => {
  assert.deepEqual(parseGuiTestArguments(['--changed-path', 'src/electron/gui-smoke-media.js']),
    { changed: true, paths: ['src/electron/gui-smoke-media.js'], prioritize: false });
  assert.deepEqual(parseGuiTestArguments(['--changed', '--prioritize']), { changed: true, paths: [], prioritize: true });
  assert.deepEqual(parseGuiTestArguments(['--changed', '--changed-path', 'a']), { changed: true, paths: ['a'], prioritize: false });
  for (const args of [['--changed-path'], ['--unknown']]) {
    assert.throws(() => parseGuiTestArguments(args));
  }
});

test('GUIの通常テストを一括実行しても失敗時は非表示検証を開始しない', () => {
  const calls = [];
  const code = runGuiTestCommands(['gui-a', 'gui-b'], (args) => {
    calls.push(args);
    return { status: args[0].includes('prune-evidence') ? 0 : 1 };
  }, { combined: true });
  assert.equal(code, 1);
  assert.deepEqual(calls, [['tests-node/run-test-and-prune.js', '--suite', 'gui-combined', '--partition', 'regular', '--defer-prune'],
    ['tests-node/prune-evidence.js', '--apply']]);
});

test('監査済み機能の変更では逆依存テストと該当GUIだけを実行する', () => {
  const calls = [];
  const paths = ['src/electron/model-parameter-fields.js'];
  const code = runGuiTestCommands(['gui-a', 'gui-b'], (args) => {
    calls.push(args);
    return { status: 0 };
  }, { combined: true, features: ['settings'], changedPaths: paths });
  assert.equal(code, 0);
  assert.deepEqual(calls, [
    ['tests-node/run-test-and-prune.js', '--changed-path', paths[0], '--defer-prune'],
    ['tests-node/run-electron-hidden-ui-smoke.js', 'settings'], ['tests-node/prune-evidence.js', '--apply'],
  ]);
});

test('GUIスモーク専用変更は全GUI単体と対象スモークを一度ずつ実行する', () => {
  const paths = ['src/electron/gui-smoke-settings-drawers.js', 'src/electron/gui-smoke-media.js'];
  assert.equal(isGuiSmokeOnlyChange(paths), true);
  for (const other of [[], ['src/electron/gui-smoke-unknown.js'], [...paths, 'src/electron/main.js'],
    ['src/electron/model-parameter-fields.js']]) assert.equal(isGuiSmokeOnlyChange(other), false);
  const calls = [];
  const code = runGuiTestCommands(['gui-a', 'gui-b'], (args) => { calls.push(args); return { status: 0 }; },
    { combined: true, features: ['settings', 'media'], changedPaths: paths });
  assert.equal(code, 0);
  assert.deepEqual(calls, [
    ['tests-node/run-test-and-prune.js', '--suite', 'gui-combined', '--partition', 'regular', '--defer-prune'],
    ['tests-node/run-electron-hidden-ui-smoke.js', 'settings'], ['tests-node/run-electron-hidden-ui-smoke.js', 'media'],
    ['tests-node/prune-evidence.js', '--apply'],
  ]);
});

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

test('GUI段階の期限切れでは終了未確認として整理を行わない', () => {
  const measurements = [];
  assert.equal(runGuiTestCommands(['gui-a'], (args) => args[0].includes('prune-evidence')
    ? { status: 0 } : { status: null, error: { code: 'ETIMEDOUT', message: 'private' } },
  { onMeasurement: (entry) => measurements.push(entry) }), 125);
  assert.equal(measurements[0].outcome, 'timeout');
  assert.equal(measurements[0].exit_code, null);
  assert.equal(measurements.length, 1);
  assert.doesNotMatch(JSON.stringify(measurements), /private/u);
});

test('GUI段階のシグナル終了と終了未確認例外では整理を行わない', () => {
  for (const result of [{ status: null, signal: 'SIGTERM' },
    { status: null }, null, { status: null, error: new Error('起動結果不明') },
    new Error('起動呼出しの結果不明'),
    Object.assign(new Error('未確認'), { code: 'PROCESS_TREE_TERMINATION_UNCONFIRMED' })]) {
    let calls = 0;
    const code = runGuiTestCommands(['gui-a'], () => {
      calls++;
      if (result instanceof Error) throw result;
      return result;
    });
    assert.equal(code, 125);
    assert.equal(calls, 1);
  }
});

test('GUI検証と整理がともに失敗しても最初の失敗と整理の失敗を保持する', () => {
  const first = Object.assign(new Error('first'), { code: 'ENOENT' });
  const cleanup = Object.assign(new Error('cleanup'), { code: 'EACCES' });
  const measurements = [];
  assert.throws(() => runGuiTestCommands(['gui-a'], (args) => {
    if (args[0].includes('prune-evidence')) throw cleanup;
    throw first;
  }, { onMeasurement: (entry) => measurements.push(entry) }), (error) =>
    error instanceof AggregateError && error.errors[0] === first && error.errors[1] === cleanup);
  assert.deepEqual(measurements.map(({ outcome }) => outcome), ['unavailable', 'unavailable']);
  assert.equal(runGuiTestCommands(['gui-a'], (args) => {
    if (args[0].includes('prune-evidence')) throw cleanup;
    return { status: 7 };
  }), 7);
  assert.throws(() => runGuiTestCommands(['gui-a'], (args) => {
    if (args[0].includes('prune-evidence')) throw cleanup;
    return { status: 0 };
  }), (error) => error === cleanup);
});

test('GUI証跡整理の起動結果が不明なら終了未確認を返す', () => {
  for (const result of [null, { status: null }, { status: null, signal: 'SIGTERM' }, new Error('不明')]) {
    const code = runGuiTestCommands(['gui-a'], (args) => {
      if (!args[0].includes('prune-evidence')) return { status: 0 };
      if (result instanceof Error) throw result;
      return result;
    });
    assert.equal(code, 125);
  }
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
  assert.deepEqual(selectGuiSmokeFeatures(['src/electron/gui-smoke-mcp-tools.js',
    'src/electron/gui-smoke-media.js']), ['media', 'mcp']);
  assert.equal(selectGuiSmokeFeatures(['src/electron/gui-smoke-mcp-tools.js', 'src/electron/mcp-ui.js']), null);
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
