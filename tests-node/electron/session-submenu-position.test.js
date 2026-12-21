import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSessionSubmenuPosition, resolveContextMenuPosition, resolveAnchoredContextMenuPosition } from '../../src/electron/session-submenu-position.js';

test('Sessionサブメニューは起点ボタンの隣に配置し、viewport内に収める', () => {
  assert.deepEqual(resolveSessionSubmenuPosition(
    { left: 140, right: 300, top: 170, bottom: 214 }, { width: 320, height: 280 }, { width: 1280, height: 800 }),
  { left: 308, top: 170, side: 'right' });
  assert.deepEqual(resolveSessionSubmenuPosition(
    { left: 1040, right: 1200, top: 700, bottom: 744 }, { width: 320, height: 280 }, { width: 1280, height: 800 }),
  { left: 712, top: 512, side: 'left' });
  assert.deepEqual(resolveSessionSubmenuPosition(
    { left: 0, right: 30, top: 0, bottom: 30 }, { width: 480, height: 400 }, { width: 360, height: 280 }),
  { left: 8, top: 8, side: 'left' });
});

test('右クリックメニューは実寸に応じて画面端から内側へ収める', () => {
  assert.deepEqual(resolveContextMenuPosition({ x: 120, y: 90 }, { width: 220, height: 180 }, { width: 800, height: 600 }),
    { left: 120, top: 90 });
  assert.deepEqual(resolveContextMenuPosition({ x: 795, y: 590 }, { width: 220, height: 180 }, { width: 800, height: 600 }),
    { left: 572, top: 412 });
  assert.deepEqual(resolveContextMenuPosition({ x: -5, y: 0 }, { width: 500, height: 400 }, { width: 360, height: 280 }),
    { left: 8, top: 8 });
});

test('起点メニューは下に収まらない場合に上側または画面内へ収める', () => {
  const anchor = { left: 338, top: 188, bottom: 216 };
  assert.deepEqual(resolveAnchoredContextMenuPosition(anchor, { width: 240, height: 473 }, { width: 1010, height: 659 }),
    { left: 338, top: 178 });
  assert.deepEqual(resolveAnchoredContextMenuPosition({ left: 20, top: 450, bottom: 490 },
    { width: 200, height: 180 }, { width: 800, height: 600 }), { left: 20, top: 270 });
});
