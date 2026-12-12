import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSessionSubmenuPosition } from '../../src/electron/session-submenu-position.js';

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
