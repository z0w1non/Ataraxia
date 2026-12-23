import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { UiButton, UiTooltip, UiDialog } from '../../src/electron/react-ui-components.js';

test('共通ボタンは名前・アイコン・無効状態と共通ツールチップ属性を持つ', () => {
  const html = renderToStaticMarkup(createElement(UiButton, {
    id: 'settings', icon: 'settings', label: '設定', tooltip: '設定を開く', disabled: true,
  }));
  assert.match(html, /<button[^>]*type="button"/u);
  assert.match(html, /aria-label="設定"/u);
  assert.match(html, /data-icon="settings"/u);
  assert.match(html, /data-tooltip="設定を開く"/u);
  assert.match(html, /disabled=""/u);
});

test('共通ダイアログは見出しとの関連を持ち、ツールチップは既存要素を包まない', () => {
  const html = renderToStaticMarkup(createElement(UiDialog, { id: 'help', labelledBy: 'title' },
    createElement('h2', { id: 'title' }, '案内'),
    createElement(UiTooltip, { text: '閉じる' }, createElement('button', { type: 'button' }, '閉じる'))));
  assert.match(html, /<dialog[^>]*aria-labelledby="title"/u);
  assert.match(html, /<button[^>]*data-tooltip="閉じる"/u);
  assert.doesNotMatch(html, /<span/u);
});
