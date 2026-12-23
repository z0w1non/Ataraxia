import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SessionMenu } from '../../src/electron/react-session-menu.js';

test('セッション詳細メニューは操作群、分類、書き出しを対象付きで表示する', () => {
  const html = renderToStaticMarkup(createElement(SessionMenu, { id: 's', title: '会話', suffix: '', moreLabel: 'その他',
    groups: { identity: [{ id: 'rename', icon: 'rename-session', label: '名前変更', attributes: { 'data-rename-session': '' } },
      { type: 'classification', id: 'status', sessionId: 's', label: '状態', accessible: '会話の状態', value: 'todo', options: [{ value: 'todo', label: '未着手' }] }],
      conversation: [{ type: 'submenu', id: 'export', label: '書き出す', actions: [{ id: 'copy', icon: 'copy', label: 'JSON' }] }],
      danger: [{ id: 'delete', icon: 'trash', label: '削除' }] },
  }));
  assert.match(html, /popovertarget="session-actions-s"/iu);
  assert.match(html, /data-session-menu-group="identity"/u);
  assert.match(html, /data-rename-session=""/u);
  assert.match(html, /data-session-status="s"/u);
  assert.match(html, /aria-label="会話の状態"/u);
  assert.match(html, /data-session-submenu-trigger="export"/u);
  assert.match(html, /data-icon="trash"/u);
});
