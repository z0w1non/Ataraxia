import test from 'node:test';
import assert from 'node:assert/strict';
import { assessCrosswalkExecution, findUnexpectedCrosswalkSkips, recordTestExecution, mergeCrosswalkExecutionRecords } from './crosswalk-execution-audit.js';

test('分割した台帳証拠はすべて集約し重複と欠測を成功にしない', () => {
  const key = JSON.stringify(['tests-node/a.test.js', 'one']);
  const lines = [JSON.stringify([[key, 'passed']]), JSON.stringify([[key, 'passed']])];
  assert.equal(mergeCrosswalkExecutionRecords(lines).get(key), 'ambiguous');
  assert.throws(() => mergeCrosswalkExecutionRecords([]), /missing/u);
});

test('台帳実行監査はファイルとタイトルを組み合わせて成功・skip・未観測を区別する', () => {
  const records = new Map();
  recordTestExecution(records, { type: 'test:pass', data: { file: 'tests-node/a.test.js', name: 'one' } }, '.');
  recordTestExecution(records, { type: 'test:pass', data: { file: 'tests-node/b.test.js', name: 'one', skip: true } }, '.');
  recordTestExecution(records, { type: 'test:fail', data: { file: 'tests-node/a.test.js', name: 'failed' } }, '.');
  const cases = [{ id: 'LTC-0001', test_refs: [
    { path: 'tests-node/a.test.js', title: 'one' }, { path: 'tests-node/b.test.js', title: 'one' },
    { path: 'tests-node/a.test.js', title: 'failed' }, { path: 'tests-node/a.test.js', title: 'missing' },
  ] }];
  const result = assessCrosswalkExecution(cases, records);
  assert.deepEqual(result.counts, { passed: 1, skipped: 1, failed: 1, unobserved: 1 });
  assert.deepEqual(result.unresolved.map((entry) => entry.status), ['skipped', 'failed', 'unobserved']);
});

test('同じファイルとタイトルの複数実行は成功として扱わない', () => {
  const records = new Map();
  const event = { type: 'test:pass', data: { file: 'tests-node/a.test.js', name: 'one' } };
  recordTestExecution(records, event, '.');
  recordTestExecution(records, event, '.');
  const result = assessCrosswalkExecution([{ id: 'LTC-0001', test_refs: [
    { path: 'tests-node/a.test.js', title: 'one' },
  ] }], records);
  assert.equal(result.counts.passed, 0);
  assert.equal(result.unresolved[0].status, 'ambiguous');
});

test('専用リンク実行に委ねた参照だけを通常実行のスキップとして許す', () => {
  const audit = { unresolved: [
    { path: 'tests-node/link.test.js', title: 'same', status: 'skipped' },
    { path: 'tests-node/other.test.js', title: 'same', status: 'skipped' },
    { path: 'tests-node/link.test.js', title: 'different', status: 'skipped' },
    { path: 'tests-node/link.test.js', title: 'failed', status: 'failed' },
  ] };
  const deferred = [{ path: 'tests-node/link.test.js', title: 'same' }];
  assert.deepEqual(findUnexpectedCrosswalkSkips(audit, deferred), audit.unresolved.slice(1, 3));
  assert.equal(findUnexpectedCrosswalkSkips(audit).length, 3);
});
