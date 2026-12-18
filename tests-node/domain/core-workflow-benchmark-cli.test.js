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

test('Node Core benchmark CLIはtests/data内の名前付きbenchmarkを選び、path traversalを拒否する', () => {
  const selected = run(['--benchmark-file', 'core-workflow-challenge-2026-12.json', '--json']);
  assert.equal(selected.status, 0, selected.stderr);
  const report = JSON.parse(selected.stdout);
  assert.equal(report.cases.length, 24);
  assert.equal(report.cases.every(({ split }) => split === 'development'), true);

  for (const fileName of ['../outside.json', '..\\outside.json', 'core-workflow-benchmark.txt', 'nested/core-workflow-benchmark.json']) {
    const rejected = run(['--benchmark-file', fileName, '--json']);
    assert.equal(rejected.status, 1, fileName);
    assert.match(rejected.stderr, /benchmark-file は tests\/data/u, fileName);
  }
});

test('Node Core benchmark CLIは閾値と引数異常を終了コードへ反映する', () => {
  const thresholdFailure = run(['--minimum-accuracy-percent', '101']);
  assert.equal(thresholdFailure.status, 1);
  assert.match(thresholdFailure.stderr, /0から100の整数/u);

  const unknownArgument = run(['--unexpected']);
  assert.equal(unknownArgument.status, 1);
  assert.match(unknownArgument.stderr, /不明な引数/u);
});

test('全Core集合CLIは委譲を除いた分母とファイル別出所を出力する', () => {
  const result = run(['--all', '--json']);
  const report = JSON.parse(result.stdout);
  assert.equal(result.status, report.mechanical_hint_coverage.accuracy_percent === 100 ? 0 : 1, result.stderr);
  assert.ok(report.by_split.some(({ name, total }) => name === 'held_out' && total > 0));
  assert.equal(report.cases.length, report.mechanical_hint_coverage.total + report.delegated_to_core.count);
  assert.equal(report.benchmarks.reduce((sum, item) => sum + item.case_count, 0), report.cases.length);
  assert.ok(report.benchmarks.some((item) => item.mechanical_hint_coverage.accuracy_percent === null));
  assert.ok(report.cases.every((item) => report.benchmarks.some(({ name }) => name === item.benchmark)));
  const conflicting = run(['--all', '--benchmark-file', 'core-workflow-benchmark.json']);
  assert.equal(conflicting.status, 1);
  assert.match(conflicting.stderr, /同時に指定できません/u);
  const delegated = run(['--benchmark-file', 'core-workflow-generalization-challenge-2026-12.json']);
  assert.equal(delegated.status, 1);
  assert.match(delegated.stderr, /一致率の受け入れ判定はできません/u);
});
