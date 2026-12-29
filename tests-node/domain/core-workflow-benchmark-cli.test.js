import { readFileSync } from 'node:fs';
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

test('Core評価CLIは記録のない採点を拒否する', () => {
  const result = run(['--json']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /実モデルの記録/u);
  const invalid = run(['--minimum-accuracy-percent', '101']);
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /0から100の整数/u);
});

test('Core評価CLIは指定されたモデルの記録を採点する', () => {
  const benchmark = JSON.parse(readFileSync(new URL('../../tests/data/core-workflow-benchmark.json', import.meta.url), 'utf8'));
  const decisions = benchmark.cases.map(item => ({ goal: item.goal, roles: item.hint_roles ?? item.expected_roles }));
  const result = spawnSync(process.execPath, [cliPath, '--json', '--decisions-stdin'], {
    input: JSON.stringify(decisions), encoding: 'utf8', timeout: 10000 });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).cases.length, benchmark.cases.length);
});
