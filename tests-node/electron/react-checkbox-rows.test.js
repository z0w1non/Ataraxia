import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CheckboxRows } from '../../src/electron/react-checkbox-rows.js';

test('選択行は識別属性、選択状態、説明を保持する', () => {
  const html = renderToStaticMarkup(createElement(CheckboxRows, { rows: [
    { id: 'a', attributes: { 'data-model-comparison-profile-id': 'a' }, checked: true, description: '名前 <詳細>' },
    { id: 'b', attributes: { 'data-command-approval': '' }, checked: false, description: '別の行' },
  ] }));
  assert.match(html, /class="ui-label"/u);
  assert.match(html, /data-model-comparison-profile-id="a"[^>]*checked=""[^>]*value="a"/u);
  assert.match(html, /data-command-approval=""[^>]*value="b"/u);
  assert.match(html, /名前 &lt;詳細&gt;/u);
});
