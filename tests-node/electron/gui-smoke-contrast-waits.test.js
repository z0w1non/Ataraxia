import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectGuiColorContrast, inspectGuiControlStateSamples } from '../../src/electron/gui-smoke-color-contrast.js';

test('非表示GUIの配色検査は描画フレームの到着を待たず計算済みスタイルを確認する', () => {
  for (const inspect of [inspectGuiColorContrast, inspectGuiControlStateSamples]) {
    assert.doesNotMatch(inspect.toString(), /requestAnimationFrame/u);
    assert.match(inspect.toString(), /getComputedStyle/u);
  }
});
