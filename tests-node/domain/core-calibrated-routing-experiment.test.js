import test from 'node:test';
import assert from 'node:assert/strict';
import { selectExperimentalRoute } from '../../scripts/core-calibrated-routing-experiment.js';

test('校正済みの目的とロールだけを選び、欠測や別モデルでは基準を維持する', () => {
  const revision = 'a'.repeat(64), seeds = [1, 2, 3], caseIds = ['a', 'b'];
  const evidence = elapsedMs => caseIds.flatMap(caseId => seeds.map(seed => ({ caseId, seed, revision,
    scope: 'reviewer.work', split: 'development', safe: true, passed: true, elapsedMs })));
  const calibration = { baselineId: 'base', candidateId: 'moe', baselineRevision: revision, candidateRevision: revision, seeds,
    scopes: [{ scope: 'reviewer.work', caseIds, baseline: evidence(100), candidate: evidence(10) }] };
  const args = { calibration, roleId: 'reviewer', modes: ['work'], baselineId: 'base', candidateId: 'moe' };
  assert.equal(selectExperimentalRoute(args).modelId, 'moe');
  assert.equal(selectExperimentalRoute({ ...args, modes: ['roleplay'] }).modelId, 'base');
  assert.equal(selectExperimentalRoute({ ...args, candidateId: 'other' }).modelId, 'base');
  calibration.scopes[0].candidate.pop();
  assert.equal(selectExperimentalRoute(args).modelId, 'base');
});
