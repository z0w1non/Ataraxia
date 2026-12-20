import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectGroupedSettingsVariants } from '../../src/electron/gui-smoke-settings-tab-layout.js';
import { resolveUiTranslationKeys } from '../../src/electron/ui-localization.js';

test('GUI期待文言は安定キーから取得し欠落を拒否する', () => {
  assert.deepEqual(resolveUiTranslationKeys({ a: '新しい表示', b: '別の表示' }, ['b', 'a']), ['別の表示', '新しい表示']);
  assert.throws(() => resolveUiTranslationKeys({ a: '' }, ['a']), /a/u);
  assert.throws(() => resolveUiTranslationKeys({}, ['missing']), /missing/u);
});

test('設定配置はテーマごとに拡大率を巡回して元の状態へ戻す', async () => {
  let theme = 'system', zoom = 1.25;
  const events = [];
  const variants = await inspectGroupedSettingsVariants({
    getTheme: async () => theme, setTheme: async (value) => { theme = value; events.push(['theme', value]); },
    getZoom: () => zoom, setZoom: async (value) => { zoom = value; },
    inspect: async () => { events.push(['inspect', theme, zoom]); return { viewport: { width: 900, height: 600 }, layout: {} }; },
  });
  assert.deepEqual(events, [['theme', 'light'], ['inspect', 'light', 1], ['inspect', 'light', 2],
    ['theme', 'dark'], ['inspect', 'dark', 1], ['inspect', 'dark', 2], ['theme', 'system']]);
  assert.deepEqual(variants.map(({ theme, zoom }) => [theme, zoom]), [['light', 1], ['light', 2], ['dark', 1], ['dark', 2]]);
  assert.equal(zoom, 1.25);
});

test('配置検査失敗時もテーマと拡大率を復元する', async () => {
  let theme = 'dark', zoom = 1.5;
  await assert.rejects(inspectGroupedSettingsVariants({
    getTheme: async () => theme, setTheme: async (value) => { theme = value; },
    getZoom: () => zoom, setZoom: async (value) => { zoom = value; },
    inspect: async () => { throw new Error('測定失敗'); },
  }), /測定失敗/u);
  assert.equal(theme, 'dark');
  assert.equal(zoom, 1.5);
});
