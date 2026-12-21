import test from 'node:test';
import assert from 'node:assert/strict';
import { calibrateSmokeViewport, calibrateResponsiveSmokeWidth } from '../../src/electron/gui-smoke-viewport.js';

test('応答境界は整数幅とメディアクエリの両方を満たすまで倍率を調整する', async () => {
  let zoom = 1;
  const actual = await calibrateResponsiveSmokeWidth({ targetWidth: 480, initialWidth: 960, expectedMatch: true, narrow: true,
    setZoom: (value) => { zoom = value; }, settle: async () => {},
    measure: async () => ({ width: Math.round(960.4 / zoom), matches: 960.4 / zoom <= 480 }) });
  assert.equal(actual.width, 480);
  assert.equal(actual.matches, true);
  assert.ok(zoom > 2);
});

test('calibrates the measured viewport rather than assuming fixed window chrome dimensions', async () => {
  let bounds = { width: 902, height: 604 };
  const sizes = [];
  const actual = await calibrateSmokeViewport({ target: { width: 443, height: 269 }, zoomFactor: 2,
    getBounds: () => bounds, resize: (width, height) => { bounds = { width, height }; sizes.push(bounds); },
    measure: async () => ({ width: Math.floor((bounds.width - 14) / 2), height: Math.floor((bounds.height - 62) / 2) }),
    settle: async () => {}, });
  assert.deepEqual(actual, { width: 443, height: 269 });
  assert.deepEqual(sizes, [{ width: 900, height: 600 }]);
});

test('fails if the host cannot reach the required viewport', async () => {
  await assert.rejects(calibrateSmokeViewport({ target: { width: 443, height: 269 }, zoomFactor: 2,
    getBounds: () => ({ width: 900, height: 600 }), resize: () => {},
    measure: async () => ({ width: 444, height: 271 }), settle: async () => {} }), /cannot reach/u);
});
