import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { createSettingsTab, snapshotSettingsNode } from '../../src/electron/react-settings-controls.js';

test('設定タブは選択状態とキーボードの移動先を一致させる', () => {
  const tab = { id: 'settings-tab-display', page: 'display', label: '表示設定', icon: 'dialog-text',
    controls: 'settings-page-display', translation: 'gui_settings_tab_display' };
  const selected = renderToStaticMarkup(createSettingsTab(tab, 'display'));
  const other = renderToStaticMarkup(createSettingsTab(tab, 'application'));
  assert.match(selected, /aria-selected="true"/u);
  assert.match(selected, /tabindex="0"/u);
  assert.match(other, /aria-selected="false"/u);
  assert.match(other, /tabindex="-1"/u);
  assert.match(other, /aria-controls="settings-page-display"/u);
});

test('設定入力は初期値を保持し、既存の変更操作を妨げない', () => {
  const input = { nodeType: 1, tagName: 'INPUT', attributes: [
    { name: 'class', value: 'ui-input' }, { name: 'type', value: 'checkbox' },
    { name: 'checked', value: '' }, { name: 'tabindex', value: '-1' },
  ], childNodes: [], checked: true };
  const markup = renderToStaticMarkup(snapshotSettingsNode(input));
  assert.match(markup, /class="ui-input"/u);
  assert.match(markup, /checked=""/u);
  assert.match(markup, /tabindex="-1"/u);
});
