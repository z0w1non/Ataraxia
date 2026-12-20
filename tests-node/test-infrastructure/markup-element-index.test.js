import test from 'node:test';
import assert from 'node:assert/strict';
import { createMarkupElementIndex } from './markup-element-index.js';

test('HTMLの要素索引はコメント・空要素・閉じタグと途中位置を扱う', () => {
  const html = '<form id="a"><div><!-- <b> --><input><span>x</span></div></form>';
  const index = createMarkupElementIndex(html);
  const tags = (position) => index(position).map(({ tagName }) => tagName);
  assert.deepEqual(tags(0), []);
  assert.deepEqual(tags(html.indexOf('<div>') + 3), ['form']);
  assert.deepEqual(tags(html.indexOf('x')), ['form', 'div', 'span']);
  assert.deepEqual(tags(html.indexOf('</form>')), ['form']);
  assert.deepEqual(tags(html.length), []);
});

test('対応しない閉じタグは無視し、対応する親まで閉じる', () => {
  const html = '<div><span></unknown></div>';
  const index = createMarkupElementIndex(html);
  assert.deepEqual(index(html.indexOf('</div>')).map(({ tagName }) => tagName), ['div', 'span']);
  assert.deepEqual(index(html.length), []);
});
