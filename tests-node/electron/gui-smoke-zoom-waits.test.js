import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectZoomLayout } from '../../src/electron/gui-smoke-zoom-layout.js';
import { waitForGuiSmokeZoomScale } from '../../src/electron/gui-smoke-zoom-layout.js';
import { getEventListeners } from 'node:events';

test('拡大率はresizeと解像度通知で待ち、成功・期限時に購読を解除する', async () => {
  const media = new EventTarget();
  const view = Object.assign(new EventTarget(), { devicePixelRatio: 1, matchMedia: () => media });
  assert.equal(await waitForGuiSmokeZoomScale(1, { view, timeoutMs: 1000 }), true);
  const pending = waitForGuiSmokeZoomScale(2, { view, timeoutMs: 1000 });
  view.devicePixelRatio = 2;
  media.dispatchEvent(new Event('change'));
  assert.equal(await pending, true);
  assert.equal(getEventListeners(view, 'resize').length, 0);
  assert.equal(getEventListeners(media, 'change').length, 0);
  const resized = waitForGuiSmokeZoomScale(3, { view, timeoutMs: 1000 });
  view.devicePixelRatio = 3;
  view.dispatchEvent(new Event('resize'));
  assert.equal(await resized, true);
  await assert.rejects(waitForGuiSmokeZoomScale(4, { view, timeoutMs: 1 }), /Zoom/u);
  assert.equal(getEventListeners(view, 'resize').length, 0);
  assert.equal(getEventListeners(media, 'change').length, 0);
});

test('拡大配置の検査は描画フレーム数に依存せず操作状態を待つ', () => {
  const source = inspectZoomLayout.toString();
  assert.doesNotMatch(source, /requestAnimationFrame/u);
  assert.match(source, /getBoundingClientRect/u);
  assert.match(source, /:popover-open/u);
});
