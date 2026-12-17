import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../../scripts/measure-security-review-benchmark.js', import.meta.url));

test('セキュリティ採点CLIは欠落ケースと不正JSONを失敗として報告する', () => {
  const run = (input, args = []) => spawnSync(process.execPath, [cli, ...args], { input, encoding: 'utf8', timeout: 10000 });
  const missing = run('[]');
  assert.equal(missing.status, 1);
  const report = JSON.parse(missing.stdout);
  assert.equal(report.passed, false);
  assert.ok(JSON.stringify(report).includes('missing'));
  const invalid = run('{');
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /Invalid JSON/u);
  assert.equal(run('[]', ['--unexpected']).status, 1);
});
