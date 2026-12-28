import { projectMenuGroups } from '../../src/electron/react-project-menu.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

test('プロジェクトと両セッション一覧は共通の行外観と名前位置を使う', async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const [css, renderer, row] = await Promise.all(['styles.css', 'project-ui.js', 'react-session-row.js'].map((file) =>
    readFile(path.join(root, 'src/electron', file), 'utf8')));
  assert.match(renderer, /projectRow\.className = 'project-row project-panel-list-row'/u);
  assert.match(row, /className: 'session-row project-panel-list-row'/u);
  assert.match(row, /'data-session-label': ''/u);
  assert.match(css, /\.project-panel-list-row\s*\{[^}]*border-radius:\s*var\(--sidebar-row-radius\)/su);
  assert.match(css, /\.project-panel-list-row:has\([^}]*aria-pressed="true"[^}]*background:/su);
  assert.match(css, /\.session-row[^{}]*\{[^}]*text-align:\s*left/su);
  assert.match(css, /\.session-row[^{}]*\{[^}]*padding-inline-start:\s*var\(--sidebar-label-inset\)/su);
});
import { fileURLToPath } from 'node:url';
const menu = await readFile(new URL('../../src/electron/react-session-menu.js', import.meta.url), 'utf8');

test('セッション削除は共通メニュー行のアイコン配置を使う', async () => {
  const ui = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.match(ui, /danger: \[action\('delete', 'trash'/u);
  assert.match(css, /:is\(\.project-context-menu, \.conversation-entry-context-menu\) button\.ui-button\s*\{[^}]*border:\s*0/u);
  assert.match(css, /button\[data-icon="trash"\]::before\s*\{[^}]*trash\.svg/u);
});

test('SessionメニューはProfile・Preset・Exportを横展開するPopover階層にする', async () => {
  const ui = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  for (const id of ['agent-profile', 'model-parameter-preset', 'export']) assert.ok(ui.includes("id: '" + id + "'"));
  assert.match(menu, /'data-session-submenu-trigger': item\.id/u);
  assert.match(menu, /popover: 'auto'/u);
  assert.match(css, /\.session-management-controls\s*\{[^}]*display:\s*grid/su);
  assert.doesNotMatch(css, /session-agent-profile:not\(\[open\]\)/u);
});

test('Session操作メニューはProjectと同じ共有メニュースタイルを使い、関連操作を順序付きグループにまとめる', async () => {
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.match(menu, /className: 'project-context-menu session-management-menu'/u);
  assert.match(menu, /groupNames = \['identity', 'conversation', 'checkpoints', 'prompts', 'configuration', 'danger'\]/u);
  assert.match(menu, /'data-session-menu-group': name/u);
  assert.match(css, /\.project-context-menu\.session-management-menu\[popover\]:popover-open\s*\{[^}]*max-inline-size:\s*min\(24rem/su);
  assert.match(css, /\.project-context-menu\.session-management-menu\[popover\]:popover-open\s*\{[^}]*max-block-size:\s*min\(72vh,[^}]*overflow-y:\s*auto/su);
});

test('Sessionサブメニューは共通の一列コントロールを使い、操作へ意味の合うSVGアイコンを付ける', async () => {
  const [ui, css] = await Promise.all(['project-ui.js', 'styles.css'].map((file) =>
    readFile(new URL('../../src/electron/' + file, import.meta.url), 'utf8')));
  assert.match(menu, /className: 'context-submenu-items'/u);
  assert.match(menu, /item\.id === 'export' \? 'save-as' : 'settings'/u);
  for (const [id, icon] of [['rename', 'rename-session'], ['delete', 'trash'], ['related', 'search'],
    ['snapshots', 'save-as'], ['import-prompts', 'import'], ['approvals', 'checkbox-checked']]) {
    assert.ok(ui.includes("action('" + id + "', '" + icon + "'"));
  }
  assert.match(ui, /classification\('status', '状態', 'dialog-info'/u);
  assert.match(ui, /classification\('priority', '優先度', 'dialog-warning'/u);
  assert.match(css, /\.context-submenu-items\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/su);
  assert.match(css, /button\[data-icon="search"\]::before\s*\{[^}]*mask-image:\s*url\([^)]*search\.svg/u);
});

test('Sessionのその他操作はアイコンと即時ツールチップで示し、Project操作群はProjectメニューへ置く', async () => {
  const ui = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.deepEqual(projectMenuGroups(String).at(-1).map((a) => a.id), ['delete']);
  assert.match(menu, /icon: 'more',[\s\S]*?tooltip: moreLabel/u);
  assert.match(ui, /moreLabel: translate\('その他の操作'\)/u);
  assert.match(css, /\.icon-button\[data-icon="more"\][\s\S]{0,180}mask-image:\s*url\(["']?\.\.\/\.\.\/assets\/ui-icons\/more\.svg/u);
});
