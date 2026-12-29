import test from 'node:test';
import assert from 'node:assert/strict';
import { measureCoreWorkflowBenchmark } from '../../src/domain/core-workflow-benchmark.js';

test('評価には外部で得たモデルの選択記録が必要である', () => {
  const benchmark = { schema_version: 1, cases: [{ id: 'sample', split: 'development',
    language: 'ja', intent: 'review', goal: '資料を確認する', expected_roles: ['reviewer'] }] };
  assert.throws(() => measureCoreWorkflowBenchmark(benchmark, { availableRoles: ['reviewer'] }), /Recorded model decisions/u);
});
