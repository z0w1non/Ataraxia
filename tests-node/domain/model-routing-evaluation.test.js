import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateModelRoutingPolicy } from '../../scripts/evaluate-model-routing-policy.js';

function fixture() {
  const seeds = [123, 456, 789], revision = 'a'.repeat(64);
  const candidates = ['base', 'fast'].map(id => ({ id, revision, ready: true, additionalBytes: 10, additionalVramBytes: 10, switchMs: 1 }));
  const stages = ['dev-a', 'dev-b', 'hold-a'].flatMap(caseId => seeds.flatMap(seed =>
    candidates.map(({ id }) => ({ modelId: id, revision, caseId, seed, step: 0, scope: 'answer.conversation',
      split: caseId.startsWith('dev') ? 'development' : 'holdout', passed: true, safe: true,
      elapsedMs: id === 'base' ? 100 : 50 }))));
  return { baselineId: 'base', candidates, seeds, stages, availableBytes: 20, availableVramBytes: 20, maxLatencyMs: 1000 };
}
test('開発集合だけで選択し保留集合では結果を独立集計する', () => {
  const input = fixture();
  const first = evaluateModelRoutingPolicy(input);
  assert.equal(first.decisions['answer.conversation'].modelId, 'fast');
  assert.deepEqual(first.stableCases, { measured: 1, baselinePassed: 1, routedPassed: 1 });
  for (const stage of input.stages.filter(s => s.split === 'holdout' && s.modelId === 'fast')) stage.safe = false;
  const second = evaluateModelRoutingPolicy(input);
  assert.deepEqual(second.decisions, first.decisions);
  assert.equal(second.unsafe, 3);
  assert.equal(second.stableCases.routedPassed, 0);
});
test('欠測を成功とせず集合の重複と重複測定を拒否する', () => {
  const missing = fixture();
  missing.stages = missing.stages.filter(s => !(s.split === 'holdout' && s.modelId === 'fast' && s.seed === 123));
  assert.equal(evaluateModelRoutingPolicy(missing).missing, 1);
  const overlap = fixture();
  overlap.stages.push({ ...overlap.stages[0], split: 'holdout' });
  assert.throws(() => evaluateModelRoutingPolicy(overlap), /overlap/u);
  const duplicate = fixture();
  duplicate.stages.push(duplicate.stages[0]);
  assert.throws(() => evaluateModelRoutingPolicy(duplicate), /Duplicate/u);
});
