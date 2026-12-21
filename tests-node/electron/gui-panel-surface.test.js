import test from 'node:test';
import assert from 'node:assert/strict';
import { applyGuiPanelSurface } from '../../src/electron/gui-panel-surface.js';

test('背景面だけに不透明度と有効なぼかしを適用する', () => {
  const properties = new Map();
  const root = { dataset: {}, style: { setProperty: (key, value) => properties.set(key, value) } };
  const document = { documentElement: root };
  applyGuiPanelSurface(document, { opacityPercent: 45, blurPixels: 12, blurDisabled: false });
  assert.equal(properties.get('--gui-panel-opacity'), '45%');
  assert.equal(properties.get('--gui-panel-blur'), '12px');
  assert.equal(properties.get('--gui-background-overlay'), '75.9375%');
  assert.equal(root.dataset.guiPanelBlur, 'true');
  applyGuiPanelSurface(document, { opacityPercent: 0, blurPixels: 12, blurDisabled: true });
  assert.equal(root.dataset.guiPanelBlur, 'false');
  applyGuiPanelSurface(document, { opacityPercent: 80, blurPixels: 0, blurDisabled: false });
  assert.equal(root.dataset.guiPanelBlur, 'false');
  assert.throws(() => applyGuiPanelSurface(document, { opacityPercent: 101 }), /invalid/i);
});
