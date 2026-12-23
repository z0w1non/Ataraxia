import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { EmojiCategories, FollowUpChoices } from '../../src/electron/react-composer-choices.js';

test('絵文字候補は分類名、挿入値、操作名を保持する', () => {
  const html = renderToStaticMarkup(createElement(EmojiCategories, {
    categories: [{ label_key: 'faces', emojis: ['😀', '🙂'] }], labels: { faces: '顔' }, onSelect() {},
  }));
  assert.match(html, /<h4>顔<\/h4>/u);
  assert.match(html, /data-emoji="😀"[^>]*aria-label="😀"/u);
  assert.match(html, /data-emoji="🙂"/u);
});

test('追加候補は選択した位置だけを押下状態にする', () => {
  const html = renderToStaticMarkup(createElement(FollowUpChoices, { suggestions: ['同じ', '同じ'], selectedIndex: 1, onSelect() {} }));
  assert.equal((html.match(/aria-pressed="true"/gu) ?? []).length, 1);
  assert.equal((html.match(/aria-pressed="false"/gu) ?? []).length, 1);
});
