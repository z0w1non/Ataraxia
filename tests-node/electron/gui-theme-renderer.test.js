import test from 'node:test';
import assert from 'node:assert/strict';
import { applyGuiTheme } from '../../src/electron/gui-theme-renderer.js';

test('renderer applies the complete resolved palette and color scheme through CSS variables', () => {
  const properties = new Map();
  const document = { documentElement: { style: { setProperty: (key, value) => properties.set(key, value) }, dataset: {} } };
  const theme = { resolved: 'light', palette: { app_background: '#f5f5f5', accent_text: '#ffffff' } };
  applyGuiTheme(document, theme);
  assert.deepEqual([...properties], [['--app-background', '#f5f5f5'], ['--accent-text', '#ffffff']]);
  assert.equal(document.documentElement.style.colorScheme, 'light');
  assert.equal(document.documentElement.dataset.theme, 'light');
});

test('renderer rejects malformed palette before partially applying it', () => {
  const properties = new Map();
  const document = { documentElement: { style: { setProperty: (key, value) => properties.set(key, value) }, dataset: {} } };
  assert.throws(() => applyGuiTheme(document, { resolved: 'dark', palette: { accent: '#000000', unsafe: 'url(x)' } }));
  assert.equal(properties.size, 0);
});

test('テーマ切替中は配色遷移を止め、連続切替では最後の描画後に解除する', () => {
  const frames = [];
  const document = { documentElement: { style: { setProperty() {} }, dataset: {} },
    defaultView: { requestAnimationFrame: (callback) => frames.push(callback) } };
  applyGuiTheme(document, { resolved: 'light', palette: { accent: '#ffffff' } });
  assert.equal(document.documentElement.dataset.themeChanging, 'true');
  frames.shift()();
  applyGuiTheme(document, { resolved: 'dark', palette: { accent: '#000000' } });
  frames.shift()();
  assert.equal(document.documentElement.dataset.themeChanging, 'true');
  frames.shift()();
  frames.shift()();
  assert.equal(document.documentElement.dataset.themeChanging, undefined);
});
