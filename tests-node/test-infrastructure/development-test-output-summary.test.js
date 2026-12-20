import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeDevelopmentTestOutput } from '../../scripts/summarize-development-test-output.js';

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
