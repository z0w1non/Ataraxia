import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { measureCoreWorkflowBenchmark } from '../../src/domain/core-workflow-benchmark.js';
import { getExpectedCoreWorkflowRoles } from '../../src/domain/core-workflow-intent.js';

const benchmark = JSON.parse((await readFile(new URL('../../tests/data/core-workflow-benchmark.json', import.meta.url), 'utf8')).replace(/^\uFEFF/u, ''));

test('Node Core benchmark preserves sample-level results and separate coverage summaries', () => {
  const report = measureCoreWorkflowBenchmark(benchmark);
  assert.equal(report.benchmark, 'core-workflow-v1');
  assert.deepEqual(report.mechanical_hint_coverage, { matched: 86, total: 86, accuracy_percent: 100 });
  assert.deepEqual(report.by_split.map(({ name, passed, total }) => ({ name, passed, total })), [
    { name: 'development', passed: 45, total: 45 }, { name: 'held_out', passed: 41, total: 41 },
  ]);
  assert.deepEqual(report.by_language.map(({ name, passed, total }) => ({ name, passed, total })), [
    { name: 'en', passed: 42, total: 42 }, { name: 'ja', passed: 44, total: 44 },
  ]);
  assert.equal(report.by_intent.length, 23);
  assert.deepEqual(report.mismatches, []);
  assert.equal(report.cases.length, 86);
  assert.equal(report.delegated_to_core.count, report.delegated_to_core.cases.length);
});

test('benchmark group reports use locale-independent ordering', () => {
  const synthetic = { schema_version: 1, cases: ['Z', 'a', 'ä'].map((name) => ({ id: name,
    split: name, language: 'en', intent: name, goal: `goal ${name}`, expected_roles: ['Writer'] })) };
  const report = measureCoreWorkflowBenchmark(synthetic, { classifyRoles: () => ['Writer'] });
  assert.deepEqual(report.by_split.map((group) => group.name), ['Z', 'a', 'ä']);
  assert.deepEqual(report.by_intent.map((group) => group.name), ['Z', 'a', 'ä']);
});

test('benchmark reports mechanically hinted mismatches without counting delegated cases as successes', () => {
  const changed = structuredClone(benchmark);
  changed.cases = [
    { ...changed.cases[0], id: 'delegated', hint_roles: [] },
    { ...changed.cases[0], id: 'mismatch', hint_roles: ['executor'] },
  ];
  const report = measureCoreWorkflowBenchmark(changed, { classifyRoles: getExpectedCoreWorkflowRoles });
  assert.deepEqual(report.mechanical_hint_coverage, { matched: 0, total: 1, accuracy_percent: 0 });
  assert.deepEqual(report.delegated_to_core.cases, [{ id: 'delegated', expected_task_roles: ['researcher'] }]);
  assert.deepEqual(report.mismatches.map(({ id, expected_hint_roles, actual_hint_roles }) => ({ id, expected_hint_roles, actual_hint_roles })), [
    { id: 'mismatch', expected_hint_roles: ['executor'], actual_hint_roles: ['researcher'] },
  ]);
});

test('rejects malformed benchmark cases before calling the classifier', () => {
  const invalid = structuredClone(benchmark);
  invalid.cases = [{ ...invalid.cases[0], id: '' }];
  assert.throws(() => measureCoreWorkflowBenchmark(invalid, { classifyRoles: () => { throw new Error('must not run'); } }),
    /Core benchmark case/u);
});
