import test from 'node:test';
import assert from 'node:assert/strict';
import { createMediaGoalReconciliation } from '../../src/application/media-goal-reconciliation.js';
import { createMediaCompositionApplication } from '../../src/application/media-composition.js';

test('目標照合は不正な計画を素材読取前に拒否する', async () => {
  let reads = 0;
  const reconcile = createMediaGoalReconciliation({ listJobs: async () => [], readArtifact: async () => { reads++; } });
  await assert.rejects(reconcile({ mode: 'invalid', items: [] })); assert.equal(reads, 0);
});

test('目標照合は生成完了との競合を再照合し、進捗表示だけの更新を無視する', async () => {
  const sha256 = 'a'.repeat(64), request = { kind: 'effect' };
  const plan = { mode: 'active', maxJobs: 1, items: [{ id: 'item', kind: 'audio', dependsOn: [], jobId: 'job', request }] };
  let reads = 0;
  const reconcile = createMediaGoalReconciliation({ listJobs: async () => {
    reads++;
    return [{ id: 'job', request, status: reads === 1 ? 'running' : 'completed', progress: reads,
      result: { id: 'artifact', sha256 } }];
  }, readArtifact: async ref => ref });
  assert.equal((await reconcile(plan)).complete, true);
  assert.equal(reads, 4);
});

test('目標照合は継続的に変わる成果を確定しない', async () => {
  const request = { kind: 'effect' };
  const plan = { mode: 'active', maxJobs: 1, items: [{ id: 'item', kind: 'audio', dependsOn: [], jobId: 'job', request }] };
  let reads = 0;
  const reconcile = createMediaGoalReconciliation({ listJobs: async () => [
    { id: 'job', request, status: 'running', attempt: ++reads }
  ], readArtifact: async () => { throw new Error('unexpected read'); } });
  await assert.rejects(reconcile(plan), /changed during verification/u);
  assert.equal(reads, 6);
});
test('合成は不正な計画を変換前に拒否する', async () => {
  let calls = 0;
  const render = createMediaCompositionApplication({ readAuthorized: async () => { calls++; },
    compose: async () => { calls++; }, save: async () => { calls++; }, release: async () => {} });
  await assert.rejects(render({ scenes: [] })); assert.equal(calls, 0);
});
