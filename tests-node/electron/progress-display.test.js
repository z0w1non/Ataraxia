import test from 'node:test';
import assert from 'node:assert/strict';
import { progressPercent, updateProgressDisplay } from '../../src/electron/progress-display.js';

test('進捗率は確定した総量から算出し完了前に100%を表示しない', () => {
  assert.equal(progressPercent(42, 100), 42);
  assert.equal(progressPercent(1, 3), 33);
  assert.equal(progressPercent(100, 100), 99);
  assert.equal(progressPercent(100, 100, true), 100);
  assert.equal(progressPercent(-1, 100), 0);
  for (const [current, total] of [[1, 0], [1, null], [NaN, 10], [undefined, 10]]) {
    assert.equal(progressPercent(current, total), null);
  }
});

test('総量不明時はバーを隠し既知になったときだけ百分率を表示する', () => {
  const meter = {}, amount = {};
  updateProgressDisplay(meter, amount, 12, null);
  assert.equal(meter.hidden, true);
  assert.equal(amount.hidden, true);
  updateProgressDisplay(meter, amount, 12, 30);
  assert.deepEqual(meter, { hidden: false, max: 100, value: 40 });
  assert.deepEqual(amount, { hidden: false, textContent: '40%' });
  updateProgressDisplay(meter, amount, null, null);
  assert.equal(meter.hidden, true);
  assert.equal(amount.textContent, '');
});
