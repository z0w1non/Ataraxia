import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assessGuiPanelFramePairs, measureGuiPanelFrames } from '../../src/electron/gui-panel-frame-measurement.js';

test('描画間隔は連続フレームから算出し不足を成功扱いしない', async () => {
  let time = 0;
  const result = await measureGuiPanelFrames({ count: 3, schedule: (callback) => {
    time += 16; queueMicrotask(() => callback(time)); return 1;
  }, cancel: () => {} });
  assert.deepEqual(result, { intervals: 3, medianMs: 16, p95Ms: 16, maximumMs: 16, overBudget: 0 });
  await assert.rejects(measureGuiPanelFrames({ count: 0 }));
});

test('対比較は基準の変動と欠測を考慮し外部負荷の影響を断定しない', () => {
  const pair = (unblurred, blurred) => ({ unblurred: { medianMs: unblurred }, blurred: { medianMs: blurred } });
  assert.equal(assessGuiPanelFramePairs([pair(16, 25), pair(16, 26), pair(16, 24)]).status, 'slowdown_signal');
  assert.equal(assessGuiPanelFramePairs([pair(16, 25), pair(30, 28), pair(16, 24)]).status, 'inconclusive');
  assert.equal(assessGuiPanelFramePairs([pair(16, 25), {}]).status, 'inconclusive');
  assert.equal(assessGuiPanelFramePairs([pair(16, 10), pair(16, 9), pair(16, 11)]).status, 'improvement_signal');
});

test('任意の描画計測は実行結果のログに残す', async () => {
  const runner = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');
  assert.match(runner, /console\.log\(panelMeasurementLine\)/u);
});

test('描画通知の欠落時は予約を解除して失敗する', async () => {
  let cancelled;
  await assert.rejects(measureGuiPanelFrames({ count: 1, timeoutMs: 5,
    schedule: () => 42, cancel: (handle) => { cancelled = handle; } }));
  assert.equal(cancelled, 42);
});
