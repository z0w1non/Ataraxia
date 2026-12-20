import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeTapFailures } from './tap-failure-summary.js';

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
