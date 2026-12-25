import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inspectGuiColorContrast, inspectGuiControlStateSamples } from '../../src/electron/gui-smoke-color-contrast.js';

test('非表示GUIの配色検査は描画フレームの到着を待たず計算済みスタイルを確認する', () => {
  for (const inspect of [inspectGuiColorContrast, inspectGuiControlStateSamples]) {
    assert.doesNotMatch(inspect.toString(), /requestAnimationFrame/u);
    assert.match(inspect.toString(), /getComputedStyle/u);
  }
});

test('テーマ保存はDOM状態通知を使い両GUI検証経路から待機関数を受け取る', () => {
  const inspect = inspectGuiColorContrast.toString();
  const main = readFileSync(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(inspect, /waitForTheme = \(theme\) => waitForDom/u);
  assert.match(inspect, /timeoutMs: 5000, events: \['change'\]/u);
  assert.equal((main.match(/inspectGuiColorContrast\.toString\(\).*waitForGuiDomState\.toString\(\)/gu) ?? []).length, 2);
});
