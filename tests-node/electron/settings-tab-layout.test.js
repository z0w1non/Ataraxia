import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assessSettingsTabLayout, assessSettingsLayoutVariants, settingsRectanglesOverlap, shouldRunFullSettingsLayoutAudit, inspectUnthrottledSettingsLayoutVariants, assessHiddenEnglishSettingsLayout, inspectSettingsThemeLayouts } from '../../src/electron/gui-smoke-settings-tab-layout.js';

test('テーマ配置検査は描画フレーム待ちをせず実レイアウトを確定して元に戻す', async () => {
  const previous = globalThis.document;
  const width = globalThis.innerWidth;
  const height = globalThis.innerHeight;
  const samples = [];
  const root = { dataset: { theme: 'system' }, getBoundingClientRect() { samples.push(this.dataset.theme); } };
  globalThis.document = { documentElement: root };
  globalThis.innerWidth = 1000;
  globalThis.innerHeight = 800;
  try {
    const variants = await inspectSettingsThemeLayouts(async () => {
      assert.equal(samples.at(-1), root.dataset.theme);
      return { restored: true };
    }, () => false, 1);
    assert.deepEqual(variants.map(({ theme }) => theme), ['light', 'dark']);
    assert.deepEqual(samples, ['light', 'dark', 'system']);
    assert.equal(root.dataset.theme, 'system');
  } finally {
    globalThis.document = previous;
    globalThis.innerWidth = width;
    globalThis.innerHeight = height;
  }
});

const pages = ['application', 'features', 'display', 'background', 'roleplay', 'structured-state', 'model-management', 'model-connection', 'media-generation', 'generation', 'mcp', 'command-policy', 'openapi', 'lan-web', 'web-search'];
const sample = () => ({ restored: true, pages: pages.map((id) => ({ id, selected: true,
  textOverlaps: [], controls: [{ id: id + '-control', reachable: true, overlaps: [] }] })) });

test('英語非表示配置は可視性・言語・全組合せを検査する', () => {
  const settingsLayoutVariants = ['light', 'dark'].flatMap((theme) => [1, 2].map((zoom) => ({ theme, zoom,
    viewport: { width: 800, height: 600 }, layout: sample() })));
  const evidence = { visible: false, labelsVerified: true, language: 'en-US', zoomEvaluation: {}, settingsLayoutVariants };
  assert.equal(assessHiddenEnglishSettingsLayout(evidence), true);
  for (const invalid of [{ visible: true }, { language: 'ja' }, { labelsVerified: false }, { settingsLayoutVariants: [] }]) {
    assert.equal(assessHiddenEnglishSettingsLayout({ ...evidence, ...invalid }), false);
  }
});

test('非表示の設定配置検査は成功時も失敗時も背景制限を復元する', async () => {
  for (const original of [true, false]) {
    let throttled = original;
    const window = { webContents: { getBackgroundThrottling: () => throttled,
      setBackgroundThrottling: (value) => { throttled = value; } } };
    const result = await inspectUnthrottledSettingsLayoutVariants(window, async () => {
      assert.equal(throttled, false); return ['measured'];
    });
    assert.deepEqual(result, ['measured']);
    assert.equal(throttled, original);
    await assert.rejects(inspectUnthrottledSettingsLayoutVariants(window, async () => {
      assert.equal(throttled, false); throw new Error('measurement failed');
    }), /measurement failed/u);
    assert.equal(throttled, original);
  }
});

test('表示版の全テーマ配置監査は明示実行を要求する', () => {
  assert.equal(shouldRunFullSettingsLayoutAudit({}), false);
  assert.equal(shouldRunFullSettingsLayoutAudit({ ATARAXIA_FULL_LAYOUT_AUDIT: '1' }), true);
  assert.equal(shouldRunFullSettingsLayoutAudit({ ATARAXIA_FULL_LAYOUT_AUDIT: 'true' }), false);
});

test('設定配置は両テーマと両拡大率の実測を要求する', () => {
  const variants = ['light', 'dark'].flatMap((theme) => [1, 2].map((zoom) => ({ theme, zoom,
    viewport: { width: 800 / zoom, height: 600 / zoom }, layout: sample() })));
  assert.equal(assessSettingsLayoutVariants(variants), true);
  assert.equal(assessSettingsLayoutVariants(variants.slice(1)), false);
  assert.equal(assessSettingsLayoutVariants([variants[0], variants[0], ...variants.slice(2)]), false);
  assert.equal(assessSettingsLayoutVariants(variants.map((v, i) => i === 1 ? { ...v, viewport: { width: 0, height: 0 } } : v)), false);
  assert.equal(assessSettingsLayoutVariants(variants.map((v, i) => i === 2 ? { ...v, layout: { ...v.layout, restored: false } } : v)), false);
});

test('設定タブの配置監査は全タブの操作到達と状態復元を要求する', () => {
  assert.equal(assessSettingsTabLayout(sample()), true);
  const missing = sample(); missing.pages.pop();
  assert.equal(assessSettingsTabLayout(missing), false);
  const duplicate = sample(); duplicate.pages[1] = duplicate.pages[0];
  assert.equal(assessSettingsTabLayout(duplicate), false);
  const clipped = sample(); clipped.pages[2].controls[0].reachable = false;
  assert.equal(assessSettingsTabLayout(clipped), false);
  const overlapping = sample(); overlapping.pages[2].controls[0].overlaps.push('label');
  assert.equal(assessSettingsTabLayout(overlapping), false);
  const overlappingText = sample(); overlappingText.pages[2].textOverlaps.push(['label', 'heading']);
  assert.equal(assessSettingsTabLayout(overlappingText), false);
  const empty = sample(); empty.pages[3].controls = [];
  assert.equal(assessSettingsTabLayout(empty), false);
  assert.equal(assessSettingsTabLayout({ ...sample(), restored: false }), false);
});

test('設定の文字と操作欄は境界接触を許容し面積のある交差を検出する', () => {
  const rect = { left: 0, top: 0, right: 10, bottom: 10 };
  assert.equal(settingsRectanglesOverlap(rect, { left: 10, top: 0, right: 20, bottom: 10 }), false);
  assert.equal(settingsRectanglesOverlap(rect, { left: 9.5, top: 0, right: 20, bottom: 10 }), false);
  assert.equal(settingsRectanglesOverlap(rect, { left: 8, top: 2, right: 20, bottom: 8 }), true);
  assert.equal(settingsRectanglesOverlap(rect, { left: 1, top: 11, right: 5, bottom: 15 }), false);
});

test('設定の複数行入力は拡大時も固定検索欄を除いた画面高に収まる', async () => {
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.match(css, /#settings-panel textarea\.ui-textarea\s*\{[^}]*max-height:[^}]*100dvh[^}]*--settings-search-inset/u);
  assert.match(css, /#command-policy-json\s*\{[^}]*min-height:\s*min\(12rem,\s*max\(7rem,\s*calc\(100dvh/u);
});

test('接続プロファイルの全幅入力規則はチェックボックスを除外する', async () => {
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.match(css, /#model-profile-editor-form input:not\(\[type="checkbox"\]\)/u);
});
