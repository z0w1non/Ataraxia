import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ConversationQuote } from '../../src/electron/react-conversation-quote.js';

test('引用元は識別子を保持し、引用操作は初期状態で無効にする', () => {
  const html = renderToStaticMarkup(createElement(ConversationQuote, {
    quote: { id: 'source-1', primary: true }, label: '引用', mountQuote() {},
  }));
  assert.match(html, /data-quote-source-id="source-1"/);
  assert.match(html, /data-quote-primary-body="true"/);
  assert.match(html, /data-quote-selection="true"/);
  assert.match(html, /disabled=""/);
  assert.match(html, /hidden=""/);
});
