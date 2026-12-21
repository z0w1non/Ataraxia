import test from 'node:test';
import assert from 'node:assert/strict';
import { squareCropRect, moveSquareCrop, resizeSquareCrop } from '../../src/electron/roleplay-crop.js';

test('正方形のクロップ範囲を画像内に制限する', () => {
  assert.deepEqual(squareCropRect(800, 400), { x: 200, y: 0, size: 400 });
  assert.deepEqual(squareCropRect(800, 400, { x: 1, y: 0, scale: 0.5 }), { x: 600, y: 0, size: 200 });
  assert.deepEqual(squareCropRect(400, 800, { x: -1, y: 2, scale: 2 }), { x: 0, y: 400, size: 400 });
  assert.throws(() => squareCropRect(0, 400), RangeError);
});

test('ドラッグと角のサイズ変更は画像内の正方形を保つ', () => {
  const rect = { x: 20, y: 30, size: 40 };
  assert.deepEqual(moveSquareCrop(rect, 100, -100, 120, 100), { x: 80, y: 0, size: 40 });
  assert.deepEqual(resizeSquareCrop(rect, 'se', 85, 85, 120, 100), { x: 20, y: 30, size: 65 });
  assert.deepEqual(resizeSquareCrop(rect, 'nw', -50, -50, 120, 100), { x: 0, y: 10, size: 60 });
});
