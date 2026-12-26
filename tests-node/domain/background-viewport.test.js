import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBackgroundViewport, moveBackgroundViewport, resolveBackgroundSelection } from '../../src/domain/background-viewport.js';

test('background covers the viewport and movement stays within media bounds', () => {
  const view = calculateBackgroundViewport({ width: 800, height: 600, mediaWidth: 1600, mediaHeight: 600 });
  assert.deepEqual([view.width, view.height, view.left, view.top], [1600, 600, -400, -0]);
  assert.deepEqual(moveBackgroundViewport(view, 1000, 1000), { x: 0, y: 0.5 });
  const zoom = calculateBackgroundViewport({ width: 800, height: 600, mediaWidth: 1600, mediaHeight: 600, scale: 2, x: 1, y: 0 });
  assert.equal(zoom.left + zoom.width, 800);
  assert.equal(zoom.top, -0);
  assert.throws(() => calculateBackgroundViewport({ width: 0, height: 1, mediaWidth: 1, mediaHeight: 1 }));
});

test('explicit no background overrides inheritance and invalid scopes are rejected', () => {
  const global = { image: 'a'.repeat(64), x: 0.5, y: 0.5, scale: 1, playing: true };
  const session = { ...global, image: '' };
  assert.deepEqual(resolveBackgroundSelection(global, null, session), { scope: 'session', value: session });
  assert.equal(resolveBackgroundSelection(global, null, null).scope, 'global');
  assert.throws(() => resolveBackgroundSelection(global, { ...session, scale: 0 }, null));
});
