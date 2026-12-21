import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeDevelopmentTestOutput } from '../../scripts/summarize-development-test-output.js';

test('GUIの段階と終了結果を要約し未完了や失敗を区別する', () => {
  const stage = 'GUI_TEST_TIMING:' + JSON.stringify({ stage: 'hidden-ui', elapsed_ms: 30, exit_code: 0, outcome: 'passed' });
  const timing = (stage) => 'GUI_TEST_TIMING:' + JSON.stringify({ stage, elapsed_ms: 1, exit_code: 0, outcome: 'passed' });
  const result = 'GUI_TEST_RESULT:' + JSON.stringify({ exit_code: 0, selection: 'all' });
  const evidence = 'GUI_HIDDEN_EVIDENCE:' + JSON.stringify({ feature: 'all', status: 'passed',
    node: 'v22.15.0', platform: 'win32', arch: 'x64', ui_sha256: 'a'.repeat(64),
    stable: true, record_id: '12345678-1234-1234-1234-123456789abc' });
  const report = summarizeDevelopmentTestOutput([timing('gui-foundation'), evidence, stage, timing('evidence-prune'), result].join('\n'));
  assert.equal(report.status, 'passed');
  assert.equal(report.gui.runs[0].stages[1].stage, 'hidden-ui');
  assert.equal(report.gui.runs[0].evidence[0].path, 'runtime/test-performance/run-12345678-1234-1234-1234-123456789abc.json');
  assert.equal(summarizeDevelopmentTestOutput([timing('gui-foundation'), stage, timing('evidence-prune'), result].join('\n')).status, 'incomplete');
  assert.equal(summarizeDevelopmentTestOutput(stage).status, 'incomplete');
  assert.equal(summarizeDevelopmentTestOutput(stage + '\n' + result).status, 'incomplete');
  const failure = 'GUI_TEST_TIMING:' + JSON.stringify({ stage: 'hidden-ui', elapsed_ms: 30, exit_code: null, outcome: 'timeout' });
  assert.equal(summarizeDevelopmentTestOutput(failure + '\nGUI_TEST_RESULT:{"exit_code":1,"selection":"all"}').status, 'failed');
});

test('構造化された結果だけを集約し成功ログ本文を出さない', () => {
  const result = summarizeDevelopmentTestOutput('secret text\nNODE_SUITE_RESULT:{"suite_id":"all:regular","tests":4,"pass":4,"fail":0,"skipped":0,"exit_code":0,"timed_out":false,"output_truncated":false}\nNODE_SUITE_TIMING:{"suite_id":"all:regular","elapsed_ms":31,"exit_code":0}');
  assert.deepEqual(result.suites, [{ suite: 'all:regular', tests: 4, pass: 4, fail: 0, skipped: 0, exit_code: 0, timed_out: false, output_truncated: false, elapsed_ms: 31 }]);
  assert.equal(result.status, 'passed');
  assert.doesNotMatch(JSON.stringify(result), /secret text/u);
});

test('失敗と切り詰めと不正な結果を成功扱いしない', () => {
  const failure = 'NODE_SUITE_RESULT:{"suite_id":"x","tests":2,"pass":1,"fail":1,"skipped":0,"exit_code":1,"timed_out":false,"output_truncated":false}';
  assert.equal(summarizeDevelopmentTestOutput(failure).status, 'failed');
  assert.equal(summarizeDevelopmentTestOutput(failure.replace('"exit_code":1','"exit_code":0').replace('"fail":1','"fail":0').replace('"output_truncated":false','"output_truncated":true')).status, 'incomplete');
  assert.equal(summarizeDevelopmentTestOutput('NODE_SUITE_RESULT:{broken').status, 'incomplete');
  assert.equal(summarizeDevelopmentTestOutput('ordinary output').status, 'incomplete');
});

test('失敗詳細がある矛盾したログを成功扱いしない', () => {
  const result = summarizeDevelopmentTestOutput('NODE_SUITE_RESULT:{"suite_id":"x","tests":1,"pass":1,"fail":0,"skipped":0,"exit_code":0,"timed_out":false,"output_truncated":false}\n'
    + 'NODE_SUITE_TIMING:{"suite_id":"x","elapsed_ms":1}\nNODE_SUITE_FAILURES:{"count":1,"lines":["failure"]}');
  assert.equal(result.status, 'failed');
});

test('同じsuiteの複数実行を混同せず失敗詳細を上限付きで示す', () => {
  const line = 'NODE_SUITE_RESULT:{"suite_id":"x","tests":1,"pass":0,"fail":1,"skipped":0,"exit_code":1,"timed_out":false,"output_truncated":false}';
  const result = summarizeDevelopmentTestOutput(line+'\nNODE_SUITE_FAILURES:{"count":3,"lines":["first","second","third"]}\n'+line, { maximumFailureLines: 1 });
  assert.equal(result.suites.length, 2);
  assert.deepEqual(result.failure_lines, ['first']);
  assert.equal(result.omitted_failure_lines, 2);
});

test('表示上限を超えた正常suiteの時間行を欠損と誤認しない', () => {
  const suite = (id) => 'NODE_SUITE_RESULT:'+JSON.stringify({suite_id:id, tests:1, pass:1, fail:0, skipped:0, exit_code:0, timed_out:false, output_truncated:false})
    +'\nNODE_SUITE_TIMING:'+JSON.stringify({suite_id:id, elapsed_ms:10, exit_code:0});
  const result = summarizeDevelopmentTestOutput(suite('one')+'\n'+suite('two'), { maximumSuites: 1 });
  assert.equal(result.status, 'passed');
  assert.equal(result.omitted_suites, 1);
});

test('開発用要約CLIは標準入力から結果を返し不完全な入力を拒否する', async () => {
  const { spawnSync } = await import('node:child_process');
  const result = spawnSync(process.execPath, ['scripts/summarize-development-test-output.js'], {
    input: 'ordinary output', encoding: 'utf8', windowsHide: true,
  });
  assert.equal(result.status, 2);
  assert.equal(JSON.parse(result.stdout).status, 'incomplete');
});

test('証拠の環境・指紋・保存先を要約し欠測を成功扱いしない', () => {
  const result = 'NODE_SUITE_RESULT:' + JSON.stringify({ suite_id: 'x', tests: 1, pass: 1, fail: 0,
    skipped: 0, exit_code: 0, timed_out: false, output_truncated: false });
  const timing = 'NODE_SUITE_TIMING:' + JSON.stringify({ suite_id: 'x', elapsed_ms: 1 });
  const evidence = { suite_id: 'x', node: 'v22.15.0', platform: 'win32', arch: 'x64',
    test_definitions_sha256: 'a'.repeat(64), stable: true, record_id: '00000000-0000-4000-8000-000000000000' };
  const output = (entry) => [result, timing, 'NODE_SUITE_EVIDENCE:' + JSON.stringify(entry)].join('\n');
  const report = summarizeDevelopmentTestOutput(output(evidence));
  assert.equal(report.suites[0].evidence.path, 'runtime/test-performance/run-' + evidence.record_id + '.json');
  assert.equal(report.suites[0].evidence.platform, 'win32');
  assert.equal(summarizeDevelopmentTestOutput(output({ ...evidence, stable: false })).status, 'incomplete');
  assert.equal(summarizeDevelopmentTestOutput(output({ ...evidence, record_id: null })).status, 'incomplete');
});

test('複数suiteの長い識別子を差分実行の要約に保持する', () => {
  const suite_id = Array.from({ length: 20 }, (_, index) => 'gui-feature-' + index).join(',') + ':regular';
  const output = 'NODE_SUITE_RESULT:' + JSON.stringify({ suite_id, tests: 1, pass: 1, fail: 0,
    skipped: 0, exit_code: 0, timed_out: false, output_truncated: false })
    + '\nNODE_SUITE_TIMING:' + JSON.stringify({ suite_id, elapsed_ms: 1 });
  const result = summarizeDevelopmentTestOutput(output);
  assert.equal(result.status, 'passed');
  assert.equal(result.suites[0].suite, suite_id);
});

test('対象なしと全件スキップは検証済みと判定しない', () => {
  for (const skipped of [0, 2]) {
    const output = 'NODE_SUITE_RESULT:' + JSON.stringify({ suite_id: 'empty', tests: skipped, pass: 0,
      fail: 0, skipped, exit_code: 0, timed_out: false, output_truncated: false })
      + '\nNODE_SUITE_TIMING:' + JSON.stringify({ suite_id: 'empty', elapsed_ms: 1 });
    assert.equal(summarizeDevelopmentTestOutput(output).status, 'incomplete');
  }
});

test('失敗診断は観測した分類と位置だけを保持し不正な情報を除外する', () => {
  const result = 'NODE_SUITE_RESULT:' + JSON.stringify({ suite_id: 'x', tests: 1, pass: 0, fail: 1,
    skipped: 0, exit_code: 1, timed_out: false, output_truncated: false });
  const timing = 'NODE_SUITE_TIMING:' + JSON.stringify({ suite_id: 'x', elapsed_ms: 1 });
  const diagnostics = { count: 1, omitted: 0, groups: [{ category: 'assertion', code: 'ERR_ASSERTION',
    file: 'tests-node/a.test.js', line: 3, count: 1 }] };
  const line = 'NODE_SUITE_DIAGNOSTICS:' + JSON.stringify({ suite_id: 'x', diagnostics });
  const report = summarizeDevelopmentTestOutput([result, timing, line].join('\n'));
  assert.deepEqual(report.suites[0].diagnostics, diagnostics);
  const bad = structuredClone(diagnostics);
  bad.groups[0].file = '../private';
  const invalid = 'NODE_SUITE_DIAGNOSTICS:' + JSON.stringify({ suite_id: 'x', diagnostics: bad });
  assert.doesNotMatch(JSON.stringify(summarizeDevelopmentTestOutput([result, timing, invalid].join('\n'))), /private/u);
});
