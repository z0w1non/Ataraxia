import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectZoomLayout } from '../../src/electron/gui-smoke-zoom-layout.js';

test('拡大配置の検査は描画フレーム数に依存せず操作状態を待つ', () => {
  const source = inspectZoomLayout.toString();
  assert.doesNotMatch(source, /requestAnimationFrame/u);
  assert.match(source, /getBoundingClientRect/u);
  assert.match(source, /:popover-open/u);
});
