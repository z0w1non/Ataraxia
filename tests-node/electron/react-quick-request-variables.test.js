import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QuickRequestVariableFields } from '../../src/electron/react-quick-request-variables.js';

test('クイックリクエストの変数欄は型、制約、既定値を保持する', () => {
  const html = renderToStaticMarkup(createElement(QuickRequestVariableFields, { translate: String, fields: [
    { name: 'topic', label: '題名', type: 'text', required: true, placeholder: '入力', default: '例', minimum: null, maximum: null, step: null },
    { name: 'count', label: '件数', type: 'number', required: false, default: 2, minimum: 1, maximum: 5, step: 1 },
    { name: 'flag', label: '確認', type: 'checkbox', default: true },
    { name: 'choice', label: '選択', type: 'select', required: true, options: ['A', 'B'] },
    { name: 'notes', label: '補足', type: 'textarea', default: '文章', minimum: null, maximum: null, step: null },
  ] }));
  assert.match(html, /data-variable-name="topic"[^>]*required=""/u);
  assert.match(html, /placeholder="入力"/u);
  assert.match(html, /min="1" max="5" step="1"/u);
  assert.match(html, /data-variable-name="flag"[^>]*checked=""/u);
  assert.match(html, /<select[^>]*data-variable-name="choice"/u);
  assert.match(html, /<option value="A">A<\/option>/u);
  assert.match(html, /<textarea[^>]*data-variable-name="notes"[^>]*>文章<\/textarea>/u);
});
