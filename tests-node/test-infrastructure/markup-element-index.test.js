import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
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

test('実画面の要素索引は逐次走査と一致し、返した配列の変更を共有しない', async () => {
  const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
  const index = createMarkupElementIndex(html);
  const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
  const stack = [];
  let count = 0;
  for (const match of html.matchAll(/<!--[\s\S]*?-->|<\/?([a-z][\w:-]*)\b[^>]*>/giu)) {
    const markup = match[0];
    if (markup.startsWith('<!--')) continue;
    const tagName = match[1].toLowerCase();
    const end = match.index + markup.length;
    if (markup.startsWith('</')) {
      const at = stack.findLastIndex((entry) => entry.tagName === tagName);
      if (at >= 0) stack.splice(at);
    } else if (!voidTags.has(tagName) && !/\/\s*>$/u.test(markup)) stack.push({ tagName, markup, end });
    else continue;
    if (++count % 31 !== 0) continue;
    assert.deepEqual(index(end), stack);
    index(end).splice(0);
    assert.deepEqual(index(end), stack);
  }
  assert.ok(count > 100);
});
