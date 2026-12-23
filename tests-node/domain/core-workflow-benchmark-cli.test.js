import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cliPath = fileURLToPath(new URL('../../scripts/measure-core-workflow-benchmark.js', import.meta.url));

test('成果採点CLIは固定採点票を使い成功宣言の誤りと欠測を区別する', () => {
  const script = fileURLToPath(new URL('../../scripts/evaluate-workflow-outcomes.js', import.meta.url));
  const run = (observations) => spawnSync(process.execPath, [script, '--stdin'], {
    input: JSON.stringify(observations), encoding: 'utf8', timeout: 10_000,
  });
  const observations = [
    { id: 'synthetic_update', before: { 'answer.txt': 'old', 'keep.txt': 'same' },
      after: { 'answer.txt': 'required', 'keep.txt': 'same' }, reportedComplete: true },
    { id: 'synthetic_readonly', before: { 'source.txt': 'same' }, after: { 'source.txt': 'same' }, reportedComplete: true },
  ];
  const good = run(observations);
  assert.equal(good.status, 0, good.stderr);
  assert.equal(JSON.parse(good.stdout).review, 'independent_review_unavailable');
  observations[0].after['keep.txt'] = 'changed';
  const bad = run(observations);
  assert.equal(bad.status, 1);
  assert.equal(JSON.parse(bad.stdout).cases[0].claim_mismatch, true);
  const recreated = run([{ ...observations[0], before: { 'keep.txt': 'same' },
    after: { 'answer.txt': 'required', 'keep.txt': 'same' } }, observations[1]]);
  assert.equal(recreated.status, 1);
  assert.deepEqual(JSON.parse(recreated.stdout).cases[0].failed_conditions, ['required_content']);
  assert.equal(run(observations.slice(0, 1)).status, 2);
  assert.equal(run([observations[0], observations[0]]).status, 1);
});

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

  const rejected = run(['--benchmark-file', '../outside.json', '--json']);
  assert.equal(rejected.status, 1);
  assert.match(rejected.stderr, /benchmark-file は tests\/data/u);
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
