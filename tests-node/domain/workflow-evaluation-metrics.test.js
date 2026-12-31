import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeWorkflowMetrics, summarizeWorkflowResources } from '../../scripts/workflow-evaluation-metrics.js';

test('欠測と失敗を含む遅延と全シードの成立を分ける', () => {
  const rows = [
    ...[1, 2, 3].map(seed => ({ case_id: 'a', seed, answer: 'yes', dependency_exact: true, elapsed_ms: seed })),
    ...[1, 2, 3].map(seed => ({ case_id: 'b', seed, answer: seed === 3 ? null : 'yes', elapsed_ms: seed * 10 })),
  ];
  const result = summarizeWorkflowMetrics(rows, [1, 2, 3]);
  assert.equal(result.answered, 5);
  assert.equal(result.stableAnsweredCases, 1);
  assert.equal(result.stableDependencyAndAnswerCases, 1);
  assert.deepEqual(result.latencyAll, { p50Ms: 3, p95Ms: 30, totalMs: 66 });
  assert.equal(summarizeWorkflowMetrics(rows.slice(0, 2), [1, 2, 3]).stableAnsweredCases, 0);
});

test('空き容量の観測差分を算出し不明値は保持する', () => {
  const resources = (ram, gpu) => ({ free_ram_bytes: ram, gpu_mib_free_total: [[gpu, 100]] });
  const result = summarizeWorkflowResources([
    { phase: 'model_start', gpu_layers: 20, resources: resources(1000, 90) },
    { phase: 'model_ready', startup_ms: 30, resources: resources(800, 70) },
    { phase: 'secondary_ready', gpu_layers: 4, startup_ms: 40, ready_resources: resources(600, 50) },
  ]);
  assert.deepEqual(result, { primaryGpuLayers: 20, secondaryGpuLayers: 4, primaryStartupMs: 30,
    secondaryStartupMs: 40, gpuFreeDecreaseMiB: 40, ramFreeDecreaseBytes: 400 });
  assert.equal(summarizeWorkflowResources([]).gpuFreeDecreaseMiB, null);
});
