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

test('conversation display settings are applied to the actual list as centered percent and ch maximum', async () => {
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const functionSource = source.match(/function applyGuiDisplaySettings\(\) \{[\s\S]*?\n\}/u)?.[0];
  assert.ok(functionSource, '実際の会話描画へ表示設定を適用する関数が必要です');

  const outputs = new Map([
    ['#gui-font-scale-value', { value: '' }],
    ['#gui-conversation-width-value', { value: '' }],
  ]);
  const conversationList = { style: {} };
  const document = { documentElement: { dataset: {} }, querySelector: (selector) => outputs.get(selector) };
  const sandbox = { getConversationReadingLayout, guiDisplaySettings: {
    fontScalePercent: 120, conversationWidthPercent: 75, reduceMotion: false,
  }, conversationList, document };
  vm.runInNewContext(`${functionSource}\nglobalThis.apply = applyGuiDisplaySettings;`, sandbox);
  sandbox.apply();

  assert.equal(conversationList.style.fontSize, '16.8px');
  assert.equal(conversationList.style.width, '75%');
  assert.equal(conversationList.style.maxWidth, '54ch');
  assert.equal(conversationList.style.marginInline, 'auto');
  assert.equal(outputs.get('#gui-font-scale-value').value, '120%');
  assert.equal(outputs.get('#gui-conversation-width-value').value, '75%');
});

test('会話本文はテーマの主文字色で読み、本文幅に72chの標準上限を適用する', async () => {
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.match(css, /#conversation-entries\s*\{[^}]*color:\s*var\(--primary-text[^}]*max-width:\s*72ch;/u);
  assert.match(css, /#conversation-entries p\s*\{[^}]*color:\s*var\(--primary-text/u);
  assert.match(css, /#conversation-entries small\s*\{[^}]*color:\s*var\(--secondary-text/u);
  assert.match(css, /--font-size-body:\s*14px/u);
  assert.match(css, /body\s*\{[^}]*font-size:\s*var\(--font-size-body\)/u);
  assert.match(css, /#conversation-entries\s*\{[^}]*font-size:\s*var\(--font-size-body\)/u);
});

