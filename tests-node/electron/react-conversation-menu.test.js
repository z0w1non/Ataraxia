import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ConversationMenuItems, datasetAttributes } from '../../src/electron/react-conversation-menu.js';

test('会話メニューは操作識別子、選択状態、無効状態を維持する', () => {
  const html = renderToStaticMarkup(createElement(ConversationMenuItems, { actions: [
    { id: 'visibility', label: '文脈', attributes: { ...datasetAttributes({ setContextVisibilityIndex: '3' }), 'aria-pressed': 'true' } },
    { id: 'candidate', label: '選択中', disabled: true, attributes: { 'data-select-candidate-id': 'a' } },
  ] }));
  assert.match(html, /role="menuitem"/u);
  assert.match(html, /data-set-context-visibility-index="3"/u);
  assert.match(html, /aria-pressed="true"/u);
  assert.match(html, /<button(?=[^>]*data-select-candidate-id="a")(?=[^>]*disabled="")[^>]*>/u);
});
