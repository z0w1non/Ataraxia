import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeUiTaskEvaluations } from '../../scripts/ui-ux-evaluation.js';

test('利用者評価は完了率と操作負荷を分けて集計し失敗を完了時間に混ぜない', () => {
  const result = summarizeUiTaskEvaluations([
    { task: 'UIOP-001', outcome: 'completed', elapsedMs: 1000, actions: 4, transitions: 1 },
    { task: 'UIOP-001', outcome: 'completed', elapsedMs: 3000, actions: 6, transitions: 3 },
    { task: 'UIOP-001', outcome: 'abandoned', elapsedMs: 9000, actions: 8, transitions: 4 },
  ]);
  assert.deepEqual(result[0], { task: 'UIOP-001', attempts: 3, completed: 2, completionRate: 2 / 3,
    medianCompletedMs: 2000, medianActions: 6, medianTransitions: 3 });
});

test('利用者評価は本文など未定義の情報と不正な測定値を拒否する', () => {
  const sample = { task: 'UIOP-001', outcome: 'failed', elapsedMs: 100, actions: 1, transitions: 0 };
  assert.throws(() => summarizeUiTaskEvaluations([{ ...sample, request: '入力本文' }]));
  assert.throws(() => summarizeUiTaskEvaluations([{ ...sample, elapsedMs: -1 }]));
  assert.throws(() => summarizeUiTaskEvaluations([{ ...sample, outcome: 'unknown' }]));
  assert.equal(summarizeUiTaskEvaluations([sample])[0].medianCompletedMs, null);
});
