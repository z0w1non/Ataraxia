import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SessionMenu, organizeSessionMenu } from '../../src/electron/react-session-menu.js';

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
  assert.match(html, /aria-controls="session-submenu-export-s"/u);
  assert.match(html, /id="session-submenu-export-s"/u);
  assert.match(html, /data-icon="trash"/u);
});

test('セッション操作は整理後も全操作を一度ずつ保持し未知の操作も残す', () => {
  const groups = { identity: ['rename', 'pinned', 'unread', 'status', 'priority', 'tags', 'archived'].map(id => ({ id })),
    conversation: ['side-chat', 'related', 'summary', 'restore', 'snapshots', 'export'].map(id => ({ id })),
    configuration: ['agent-profile', 'future'].map(id => ({ id })), danger: [{ id: 'delete' }] };
  const menu = organizeSessionMenu(groups);
  const leaves = Object.values(menu).flat().flatMap(item => item.type === 'submenu' && item.actions ? item.actions : [item]);
  assert.deepEqual(leaves.map(item => item.id).sort(), Object.values(groups).flat().map(item => item.id).sort());
  assert.equal(Object.values(menu).flat().length, 8);
});
