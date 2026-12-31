import test from 'node:test';
import assert from 'node:assert/strict';
import { selectCalibratedModel } from '../../src/domain/model-routing-policy.js';

const cases = ['case-a', 'case-b'];
const seeds = [123, 456, 789];
const revision = 'a'.repeat(64);
function candidate(id, passed, elapsedMs, extra = {}) {
  return { id, revision, ready: true, additionalBytes: 10, additionalVramBytes: 10, switchMs: 0,
    evidence: cases.flatMap(caseId => seeds.map(seed => ({ caseId, seed, scope: 'core.work',
      split: 'development', revision, passed, safe: true, elapsedMs }))), ...extra };
}
const select = candidates => selectCalibratedModel({ currentId: 'base', scope: 'core.work',
  candidates, caseIds: cases, seeds, availableBytes: 20, availableVramBytes: 20, maxLatencyMs: 1000 });

test('同じ条件で安定性または速度が改善した候補だけを選ぶ', () => {
  assert.equal(select([candidate('base', true, 100), candidate('fast', true, 50)]).modelId, 'fast');
  assert.equal(select([candidate('base', false, 100), candidate('better', true, 200)]).modelId, 'better');
  assert.equal(select([candidate('base', true, 100), candidate('slow', true, 200)]).modelId, 'base');
});
test('資源不足、切替時間、未起動、遅延上限を考慮する', () => {
  for (const extra of [{ additionalBytes: 21 }, { additionalVramBytes: 21 }, { additionalVramBytes: undefined },
    { switchMs: 100 }, { ready: false }, { switchMs: 999 }]) {
    assert.equal(select([candidate('base', true, 100), candidate('other', true, 50, extra)]).modelId, 'base');
  }
});
test('安全違反、欠測、重複、古い版、保留結果を選択根拠にしない', () => {
  for (const mutate of [
    rows => { rows[0].safe = false; }, rows => rows.pop(), rows => rows.push(rows[0]),
    rows => { rows[0].revision = 'b'.repeat(64); }, rows => { rows[0].split = 'holdout'; },
    rows => { rows[0].scope = 'answer.conversation'; },
  ]) {
    const other = candidate('other', true, 10);
    mutate(other.evidence);
    assert.equal(select([candidate('base', true, 100), other]).modelId, 'base');
  }
});
test('基準不足とシード不足では現在のモデルを維持する', () => {
  assert.equal(select([candidate('other', true, 10)]).reason, 'baseline_unverified');
  assert.equal(selectCalibratedModel({ currentId: 'base', scope: 'core.work', candidates: [],
    caseIds: cases, seeds: [123, 456], availableBytes: 20, maxLatencyMs: 1000 }).reason, 'invalid');
});
