import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cliPath = fileURLToPath(new URL('../../scripts/measure-core-workflow-benchmark.js', import.meta.url));

function run(args) {
  return spawnSync(process.execPath, [cliPath, ...args], { encoding: 'utf8', timeout: 10_000 });
}

test('Node Core benchmark CLIは監査可能な86ケースJSONを出力する', () => {
  const result = run(['--json']);
  assert.equal(result.error, undefined);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.benchmark, 'core-workflow-v1');
  assert.deepEqual(report.mechanical_hint_coverage, { matched: 86, total: 86, accuracy_percent: 100 });
  assert.equal(report.cases.length, 86);
  assert.deepEqual(report.mismatches, []);
});

test('Node Core benchmark CLIは閾値と引数異常を終了コードへ反映する', () => {
  const thresholdFailure = run(['--minimum-accuracy-percent', '101']);
  assert.equal(thresholdFailure.status, 1);
  assert.match(thresholdFailure.stderr, /0から100の整数/u);

  const unknownArgument = run(['--unexpected']);
  assert.equal(unknownArgument.status, 1);
  assert.match(unknownArgument.stderr, /不明な引数/u);
});
