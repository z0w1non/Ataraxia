import test from 'node:test';
import assert from 'node:assert/strict';
import { calibrateSmokeViewport } from '../../src/electron/gui-smoke-viewport.js';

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
