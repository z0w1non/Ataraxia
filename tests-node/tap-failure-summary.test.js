import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeTapFailures, summarizeFailureDiagnostics, combineFailureDiagnostics } from './tap-failure-summary.js';
import report from './test-infrastructure/node-test-performance-reporter.js';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

test('例外の原因コードと位置で失敗を集約し本文や未知コードを出力しない', () => {
  const error = { code: 'ERR_TEST_FAILURE', cause: { code: 'ERR_ASSERTION', message: 'private value' } };
  const entries = [
    { file: 'tests-node/a.test.js', line: 12, error },
    { file: 'tests-node/a.test.js', line: 12, error },
    { file: 'tests-node/b.test.js', line: 7, error: { code: 'ERR_MODULE_NOT_FOUND', message: 'private path' } },
    { file: 'tests-node/c.test.js', line: 8, error: { code: 'SECRET_VALUE' } },
  ];
  const report = summarizeFailureDiagnostics(entries, { maximumGroups: 2 });
  assert.equal(report.count, 4);
  assert.equal(report.groups[0].category, 'assertion');
  assert.equal(report.groups[0].count, 2);
  assert.equal(report.groups[1].category, 'module-resolution');
  assert.equal(report.omitted, 1);
  assert.doesNotMatch(JSON.stringify(report), /private|SECRET_VALUE/u);
});

test('取消・期限・未知の例外を推測せず観測コードで区別する', () => {
  const report = summarizeFailureDiagnostics([
    { file: 'tests-node/a.test.js', line: 1, error: { code: 'ABORT_ERR' } },
    { file: 'tests-node/a.test.js', line: 2, error: { failureType: 'testTimeoutFailure' } },
    { file: 'tests-node/a.test.js', line: 3, error: { message: 'timeout' } },
  ]);
  assert.deepEqual(report.groups.map((entry) => entry.category), ['cancelled', 'timeout', 'unknown']);
});

test('レポーターは失敗診断を構造化し例外本文を診断行に含めない', async () => {
  async function* events() {
    yield { type: 'test:fail', data: { file: path.resolve('tests-node/a.test.js'), line: 3,
      name: 'example', details: { duration_ms: 1, error: { code: 'ERR_TEST_FAILURE',
        cause: { code: 'ERR_ASSERTION', message: 'private value' } } } } };
    yield { type: 'test:summary', data: { counts: { tests: 1, passed: 0, failed: 1, skipped: 0 } } };
  }
  const output = [];
  for await (const line of report(events())) output.push(line);
  const diagnostic = output.find((line) => line.startsWith('# TEST_FAILURE_DIAGNOSTICS:'));
  assert.ok(diagnostic);
  assert.equal(JSON.parse(diagnostic.slice('# TEST_FAILURE_DIAGNOSTICS:'.length)).groups[0].category, 'assertion');
  assert.doesNotMatch(diagnostic, /private value/u);
});

test('複数実行の診断は同じ位置だけを統合し不正な診断を拒否する', () => {
  const one = summarizeFailureDiagnostics([{ file: 'tests-node/a.test.js', line: 1, error: { code: 'ERR_ASSERTION' } }]);
  const two = summarizeFailureDiagnostics([{ file: 'tests-node/b.test.js', line: 2, error: { code: 'ENOENT' } }]);
  const merged = combineFailureDiagnostics([one, one, two], { maximumGroups: 1 });
  assert.equal(merged.count, 3);
  assert.equal(merged.groups[0].count, 2);
  assert.equal(merged.omitted, 1);
  assert.throws(() => combineFailureDiagnostics([{ ...one, count: 5 }]), TypeError);
});

test('実Nodeテストの例外をレポーターが分類する', () => {
  const reporter = fileURLToPath(new URL('./test-infrastructure/node-test-performance-reporter.js', import.meta.url));
  const fixture = fileURLToPath(new URL('./fixtures/failure-diagnostics-fixture.js', import.meta.url));
  const environment = { ...process.env };
  delete environment.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, ['--test', '--test-reporter=' + pathToFileURL(reporter).href, fixture],
    { encoding: 'utf8', windowsHide: true, timeout: 10000, env: environment });
  assert.equal(result.status, 1, result.stderr);
  const line = result.stdout.split(/\r?\n/u).find((entry) => entry.startsWith('# TEST_FAILURE_DIAGNOSTICS:'));
  assert.ok(line);
  const diagnostics = JSON.parse(line.slice('# TEST_FAILURE_DIAGNOSTICS:'.length));
  assert.deepEqual(diagnostics.groups.map(({ category }) => category).sort(), ['assertion', 'module-resolution']);
  assert.deepEqual(diagnostics.groups.map(({ origin }) => origin?.line).sort((a, b) => a - b), [6, 10]);
  assert.doesNotMatch(line, /synthetic-private/u);
});

test('summarizes TAP leaf failure names and source locations without copying assertion output', () => {
  const output = [
    '# Subtest: tests-node/sample.test.js',
    '    # Subtest: rejects the wrong response before writing',
    '    not ok 4 - rejects the wrong response before writing',
    '      ---',
    "      location: 'F:\\\\repo\\\\tests-node\\\\sample.test.js:28:7'",
    '      error: private fixture details must not be copied',
    '      ...',
    'not ok 1 - tests-node/sample.test.js',
    '  ---',
    '  ...',
  ].join('\n');

  const summary = summarizeTapFailures(output);
  assert.equal(summary.count, 1);
  assert.deepEqual(summary.lines, ["- not ok 4 - rejects the wrong response before writing (F:\\\\repo\\\\tests-node\\\\sample.test.js:28:7)"]);
  assert.equal(JSON.stringify(summary).includes('private fixture'), false);
});

test('caps TAP failure names, row count, and rejects invalid output limits', () => {
  const output = Array.from({ length: 10 }, (_, index) => `not ok ${index + 1} - ${index} ${'x'.repeat(240)}`).join('\n');
  const summary = summarizeTapFailures(output, { maximumFailures: 2, maximumNameLength: 24 });
  assert.equal(summary.count, 10);
  assert.equal(summary.lines.length, 3);
  assert.match(summary.lines[0], /…/u);
  assert.match(summary.lines.at(-1), /8 more failure/u);
  assert.deepEqual(summarizeTapFailures('TAP version 13\n1..0'), { count: 0, lines: [] });
  assert.throws(() => summarizeTapFailures(output, { maximumFailures: 0 }), TypeError);
});

test('別ファイルの失敗は他のケース失敗があっても保持する', () => {
  const output = [
    '    not ok 1 - rejects invalid input',
    "      location: '/repo/tests-node/a/sample.test.js:12:3'",
    'not ok 1 - tests-node/a/sample.test.js',
    'not ok 2 - tests-node/b/sample.test.js',
    "  location: '/repo/tests-node/b/sample.test.js:1:1'",
  ].join('\n');
  const summary = summarizeTapFailures(output);
  assert.equal(summary.count, 2);
  assert.match(summary.lines[0], /rejects invalid input/u);
  assert.match(summary.lines[1], /tests-node\/b\/sample\.test\.js/u);
});
