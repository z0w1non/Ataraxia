import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SessionRow } from '../../src/electron/react-session-row.js';

test('セッション行は所有プロジェクト、選択、未読、実行状態を表示する', () => {
  const html = renderToStaticMarkup(createElement(SessionRow, { projectName: 'Alpha',
    session: { id: 's', title: '<会話>', pinned: true, unread: true, branch_depth: 2 }, recent: true,
    selected: true, running: true, labels: { unread: '未読', pinned: '固定済み', running: '実行中', accessible: '固定済み 未読 会話 Alpha' },
    onSelect() {}, mountMenu() {},
  }));
  assert.match(html, /data-session-branch-depth="2"/u);
  assert.match(html, /data-recent-session-select="s"/u);
  assert.match(html, /data-project-name="Alpha"/u);
  assert.match(html, /aria-pressed="true"/u);
  assert.match(html, /aria-busy="true"/u);
  assert.match(html, /session-pin-indicator/u);
  assert.match(html, /&lt;会話&gt;/u);
  assert.match(html, /実行中/u);
});
