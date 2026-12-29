import test from 'node:test';
import assert from 'node:assert/strict';
import { mediaJobStages, validateMediaJobStage } from '../../src/domain/media-job-stage.js';
import { reconcileMediaGoal } from '../../src/domain/media-goal.js';

test('メディア工程は既知の状態だけを受け入れる', () => {
  for (const stage of mediaJobStages) assert.equal(validateMediaJobStage(stage), stage);
  for (const invalid of [null, '', '__proto__', 'unknown', 1]) assert.throws(() => validateMediaJobStage(invalid), TypeError);
});

test('メディア目標は依頼と実成果、依存、停止と再試行を照合する', () => {
  const items = [], jobs = [], artifacts = [], sha256 = 'a'.repeat(64);
  for (const [type, count, kind] of [['背景', 20, 'image'], ['立ち絵', 10, 'image'], ['BGM', 5, 'audio'], ['効果音', 30, 'audio']]) {
    for (let i = 0; i < count; i++) {
      const id = 'item-' + items.length, jobId = 'job-' + items.length, request = { type, index: i };
      const result = { id: 'artifact-' + items.length, sha256 };
      items.push({ id, kind, request, dependsOn: [], jobId });
      jobs.push({ id: jobId, request, status: 'completed', result, attempt: 1 });
      artifacts.push({ kind, ...result });
    }
  }
  const plan = { mode: 'active', maxJobs: 66, items: [...items, {
    id: 'next', kind: 'image', request: { type: '追加' }, dependsOn: ['item-0']
  }] };
  let result = reconcileMediaGoal(plan, jobs, artifacts);
  assert.equal(result.entries.filter(item => item.status === 'complete').length, 65);
  assert.deepEqual(result.ready, ['next']);
  assert.equal(reconcileMediaGoal({ ...plan, mode: 'paused' }, jobs, artifacts).entries.at(-1).status, 'paused');
  assert.equal(reconcileMediaGoal({ ...plan, maxJobs: 65 }, jobs, artifacts).entries.at(-1).status, 'budget');
  jobs[0].attempt = 2;
  assert.equal(reconcileMediaGoal(plan, jobs, artifacts).entries.at(-1).status, 'budget');
  result = reconcileMediaGoal(plan, jobs, artifacts.slice(1));
  assert.equal(result.entries[0].status, 'unverified'); assert.equal(result.entries.at(-1).status, 'blocked');
  assert.throws(() => reconcileMediaGoal({ ...plan, items: [{ ...items[0], dependsOn: ['item-0'] }] }, jobs, artifacts));
  assert.throws(() => reconcileMediaGoal({ ...plan, items: [items[0], { ...items[1], jobId: items[0].jobId }] }, jobs, artifacts));
});
