import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { getConversationReadingLayout } from '../../src/electron/conversation-layout.js';

test('会話文字サイズを変えても1行の標準文字数を保ち、幅設定は読み幅基準で比率計算する', () => {
  assert.deepEqual(getConversationReadingLayout({ fontScalePercent: 100, conversationWidthPercent: 100 }), {
    fontSizePx: 14, widthPercent: 100, maxWidthCh: 72,
  });
  assert.deepEqual(getConversationReadingLayout({ fontScalePercent: 120, conversationWidthPercent: 75 }), {
    fontSizePx: 16.8, widthPercent: 75, maxWidthCh: 54,
  });
  assert.deepEqual(getConversationReadingLayout({ fontScalePercent: 140, conversationWidthPercent: 25 }), {
    fontSizePx: 19.6, widthPercent: 25, maxWidthCh: 18,
  });
});

test('会話幅は一覧を縮めず各パネルの幅制限として適用する', async () => {
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const functionSource = source.match(/function applyGuiDisplaySettings\(\) \{[\s\S]*?\n\}/u)?.[0];
  assert.ok(functionSource, '実際の会話描画へ表示設定を適用する関数が必要です');

  const outputs = new Map([
    ['#gui-font-scale-value', { value: '' }],
    ['#gui-conversation-width-value', { value: '' }],
    ['#gui-roleplay-icon-size-value', { value: '' }],
    ['#gui-panel-opacity-value', { value: '' }], ['#gui-panel-blur-value', { value: '' }],
  ]);
  const properties = new Map();
  const conversationList = { style: { setProperty: (key, value) => properties.set(key, value) } };
  const document = { documentElement: { dataset: {} }, querySelector: (selector) => outputs.get(selector) };
  const sandbox = { getConversationReadingLayout, guiDisplaySettings: {
    fontScalePercent: 120, conversationWidthPercent: 75, roleplayIconSize: 64, reduceMotion: false,
    panelSurface: { opacityPercent: 80, blurPixels: 0, blurDisabled: false },
  }, conversationList, document, applyGuiPanelSurface: () => {}, syncGuiPanelControls: () => {}, displaySettingsPreview: { update() {} } };
  vm.runInNewContext(`${functionSource}\nglobalThis.apply = applyGuiDisplaySettings;`, sandbox);
  sandbox.apply();

  assert.equal(conversationList.style.fontSize, '16.8px');
  assert.equal(conversationList.style.width, undefined);
  assert.equal(conversationList.style.maxWidth, undefined);
  assert.equal(conversationList.style.marginInline, undefined);
  assert.equal(properties.get('--conversation-panel-width'), '75%');
  assert.equal(properties.get('--conversation-panel-max-width'), '54ch');
  assert.equal(properties.get('--roleplay-icon-size'), '64px');
  assert.equal(outputs.get('#gui-roleplay-icon-size-value').value, '64 px');
  assert.equal(outputs.get('#gui-font-scale-value').value, '120%');
  assert.equal(outputs.get('#gui-conversation-width-value').value, '75%');
});

test('会話幅の実コントロールは25%から100%を5%刻みで選択できる', async () => {
  const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
  const control = html.match(/<input\s+id="gui-conversation-width"[^>]*>/u)?.[0];
  assert.ok(control, '設定画面の会話幅コントロールが必要です');
  assert.match(control, /\btype="range"/u);
  assert.match(control, /\bmin="25"/u);
  assert.match(control, /\bmax="100"/u);
  assert.match(control, /\bstep="5"/u);
});

test('会話本文はテーマの主文字色で読み、本文幅に72chの標準上限を適用する', async () => {
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.match(css, /#conversation-entries\s*\{[^}]*color:\s*var\(--primary-text/u);
  assert.match(css, /#conversation-entries > li\s*\{[^}]*box-sizing:\s*border-box/u);
  assert.match(css, /#conversation-entries\s*\{[^}]*width:\s*100%/u);
  assert.match(css, /li\[data-entry-kind="user_query"\]\s*\{[^}]*max-width:\s*min\(75%, var\(--conversation-panel-width, 100%\), var\(--conversation-panel-max-width, 72ch\)\)/u);
  const answer = css.match(/#conversation-entries > li:is\(\[data-entry-kind="assistant_report"\], \[data-stream-preview\]\)\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(answer, /width:\s*100%/u);
  assert.match(answer, /background:\s*transparent/u);
  assert.match(answer, /border:\s*(?:0|none)/u);
  assert.match(css, /#conversation-entries p\s*\{[^}]*color:\s*var\(--primary-text/u);
  assert.match(css, /#conversation-entries small\s*\{[^}]*color:\s*var\(--secondary-text/u);
  assert.match(css, /--font-size-body:\s*14px/u);
  assert.match(css, /body\s*\{[^}]*font-size:\s*var\(--font-size-body\)/u);
  assert.match(css, /#conversation-entries\s*\{[^}]*font-size:\s*var\(--font-size-body\)/u);
});

