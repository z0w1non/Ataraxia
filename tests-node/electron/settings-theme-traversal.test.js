import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectGroupedSettingsVariants } from '../../src/electron/gui-smoke-settings-tab-layout.js';
import { runFocusedGuiSmoke } from '../../src/electron/gui-smoke-feature-plan.js';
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

test('テーマ単位の巡回は同じ表示・フォーカス条件を少ない切替で検査する', async () => {
  let theme = 'system', zoom = 1.25, focus = 'settings-tab', switches = 0;
  const setTheme = async (value) => { if (theme !== value) switches++; theme = value; };
  const setZoom = async (value) => { zoom = value; };
  const inspect = async () => ({ viewport: { width: 900 / zoom, height: 600 / zoom },
    layout: { theme, zoom, focus } });
  const baseline = [];
  for (const level of [1, 2]) {
    await setZoom(level);
    for (const color of ['light', 'dark']) { await setTheme(color); baseline.push((await inspect()).layout); }
  }
  await setZoom(1.25);
  await setTheme('system');
  const baselineSwitches = switches;
  switches = 0;
  const grouped = await inspectGroupedSettingsVariants({ getTheme: async () => theme, setTheme,
    getZoom: () => zoom, setZoom, inspect });
  const sort = (items) => [...items].sort((a, b) => `${a.theme}-${a.zoom}`.localeCompare(`${b.theme}-${b.zoom}`));
  assert.deepEqual(sort(grouped.map(({ layout }) => layout)), sort(baseline));
  assert.equal(switches, 3);
  assert.ok(switches < baselineSwitches);
  assert.equal(theme, 'system');
  assert.equal(zoom, 1.25);
  assert.equal(focus, 'settings-tab');
});

test('設定の機能別検査は左メニュー順に従い、共通検査を重複させない', async () => {
  const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
  const navigation = html.match(/<nav id="settings-navigation"[\s\S]*?<\/nav>/u)?.[0];
  assert.ok(navigation);
  const tabs = [...navigation.matchAll(/data-settings-page="([^"]+)"/gu)].map((match) => match[1]);
  const stagesByTab = { application: ['configuration'], features: [], display: ['display-settings'], background: [], roleplay: [], 'structured-state': [],
    'model-management': ['text-model-acquisition'], 'model-connection': ['model-profiles'], 'media-generation': [], generation: ['model-parameters', 'model-presets', 'model-preset-import'],
    mcp: [], 'command-policy': ['command-policy'], openapi: [], 'lan-web': [], 'web-search': [] };
  assert.deepEqual(tabs, Object.keys(stagesByTab), 'タブ変更時は機能別検査の割当を見直す');
  const stages = [];
  await runFocusedGuiSmoke('settings', { async perform(stage) { stages.push(stage); return { passed: true }; }, async close() {} });
  const specialized = stages.filter((stage) => !['settings-search', 'settings-drawers', 'settings-navigation'].includes(stage));
  assert.deepEqual(specialized, tabs.flatMap((tab) => stagesByTab[tab]));
  assert.equal(new Set(stages).size, stages.length);
  assert.equal(stages[0], 'settings-search');
  assert.deepEqual(stages.slice(-2), ['settings-drawers', 'settings-navigation']);
});

test('セッション行の選択とホバーは操作ボタン領域まで背景を共有する', async () => {
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.project-panel-list-row:has\([^}]*\[data-recent-session-select\][^}]*background:\s*color-mix\(in srgb, var\(--primary-text\) 12%, transparent\)/su);
  assert.match(css, /\.project-panel-list-row:is\(:hover, :focus-within\)\s*\{[^}]*background:\s*var\(--icon-hover/su);
  assert.match(css, /\.project-panel-list-row:has\([^}]*:is\(:hover, :focus-within\)\s*\{[^}]*background:\s*color-mix\(in srgb, var\(--primary-text\) 18%/su);
});
