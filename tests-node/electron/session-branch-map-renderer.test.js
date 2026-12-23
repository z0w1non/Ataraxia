import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SessionBranchMap } from '../../src/electron/react-session-branch-map.js';

test('分岐マップは親子関係と現在の選択、独立した開閉操作を表示する', () => {
  const html = renderToStaticMarkup(createElement('ul', null, createElement(SessionBranchMap, {
    navigation: { current_id: 'child', sessions: [
    { id: 'parent', title: '親' }, { id: 'child', title: '子', parent_session_id: 'parent', is_current: true },
    ] }, branchLabel: '会話の分岐', currentLabel: (title) => `現在: ${title}`,
  })));
  assert.match(html, /aria-expanded="true" aria-controls="session-branch-children-1"/u);
  assert.match(html, /id="session-branch-children-1"/u);
  assert.match(html, /data-session-branch-choice="parent"/u);
  assert.match(html, /data-session-branch-choice="child"[^>]*aria-pressed="true"[^>]*aria-current="true"[^>]*aria-label="現在: 子"/u);
});

test('分岐の開閉ボタンは縮小表示でも操作対象を44px以上に保つ', async () => {
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  const rule = css.match(/\.session-branch-map-list button\.session-branch-map-toggle\s*\{([^}]+)\}/u)?.[1] ?? '';
  assert.match(rule, /min-height:\s*44px/u);
  assert.match(rule, /min-width:\s*44px/u);
});
