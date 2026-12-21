import { readConfigurationSection } from '../configuration-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { normalizeGuiPanelSurface, getGuiBackgroundOverlayPercent } from '../../src/domain/gui-panel-surface.js';

test('パネル背景の既定値と境界値を保持する', () => {
  assert.deepEqual(normalizeGuiPanelSurface(), { opacityPercent: 80, blurPixels: 0, blurDisabled: false });
  for (const opacityPercent of [0, 100]) for (const blurPixels of [0, 30]) {
    const settings = { opacityPercent, blurPixels, blurDisabled: true };
    assert.deepEqual(normalizeGuiPanelSurface(settings), settings);
  }
});

test('パネル背景の範囲外と不正型を拒否する', () => {
  for (const candidate of [{ opacityPercent: -1 }, { opacityPercent: 101 }, { opacityPercent: 1.5 },
    { blurPixels: -1 }, { blurPixels: 31 }, { blurPixels: '3' }, { blurDisabled: null }, null]) {
    assert.throws(() => normalizeGuiPanelSurface(candidate), /invalid/i);
  }
});

test('背景面の全範囲で両テーマの補助文字に必要なコントラストを保つ', async () => {
  const { themes } = JSON.parse((await readConfigurationSection('gui_themes')).replace(/^\uFEFF/u, ''));
  const rgb = (hex) => [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
  const mix = (a, b, ratio) => a.map((channel, index) => channel * ratio + b[index] * (1 - ratio));
  const luminance = (color) => color.map((channel) => channel / 255)
    .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
    .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
  const contrast = (a, b) => {
    const first = luminance(a), second = luminance(b);
    return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
  };
  assert.equal(getGuiBackgroundOverlayPercent(80), 65);
  for (const [theme, palette] of Object.entries(themes)) for (let opacity = 0; opacity <= 100; opacity++) {
    const overlay = getGuiBackgroundOverlayPercent(opacity) / 100;
    for (const image of [[0, 0, 0], [255, 255, 255]]) for (const panel of ['surface', 'drawer']) {
      const background = mix(rgb(palette[panel]), mix(rgb(palette.app_background), image, overlay), opacity / 100);
      assert.ok(contrast(rgb(palette.secondary_text), background) >= 4.5, `${theme} ${opacity}% ${panel}`);
    }
  }
});
