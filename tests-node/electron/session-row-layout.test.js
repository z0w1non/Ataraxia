import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');

test('Session行は名称とアイコンを横並びにし、Popover内の状態欄は別レイアウトにする', () => {
  const row = styles.match(/#project-list\s+\.project-sessions\s*>\s*ul\s*>\s*li\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(row, /display:\s*grid;/u);
  assert.match(row, /grid-template-columns:\s*minmax\(0,\s*1fr\);/u);
  assert.match(row, /flex:\s*1\s+1\s+100%;/u);
  assert.match(row, /gap:\s*0;/u);
  assert.match(row, /padding:\s*0;/u);
  assert.match(styles, /\.project-sessions ul\s*\{[^}]*display:\s*flex/su);
  assert.match(styles, /#project-sidebar \.session-row > :is\([^}]*grid-column:\s*1;/su);
  assert.match(styles, /\.session-actions-trigger\s*\{[^}]*opacity:\s*0;[^}]*pointer-events:\s*none/su);
  assert.match(styles, /\.sidebar-list-row:is\(:hover, :focus-within\)\s*\{[^}]*background:\s*var\(--icon-hover/u);
  assert.match(styles, /\.sidebar-list-row:has\([^}]*:is\(:hover, :focus-within\)\s*\{[^}]*background:\s*var\(--accent-pressed/u);
  assert.match(styles, /\.session-row > :is\([^}]*> :is\(span, small\)\s*\{[^}]*background:\s*transparent/su);
  assert.match(styles, /\.session-management-menu\[popover\][\s\S]{0,1000}position:\s*fixed/su);
});

test('右クリックとその他の操作ボタンは同じセッションPopoverを開く', async () => {
  const renderer = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  assert.match(renderer, /item\.addEventListener\('contextmenu',[\s\S]{0,300}event\.preventDefault\(\)[\s\S]{0,160}event\.stopPropagation\(\)[\s\S]{0,500}sessionActions\.showPopover\(\)/u);
  assert.match(renderer, /sessionActionsSummary\.setAttribute\('popovertarget',\s*sessionActions\.id\)/u);
  assert.match(renderer, /sessionActions\.addEventListener\('toggle',[\s\S]{0,140}sessionActionsSummary\.setAttribute\('aria-expanded'/u);
  assert.match(renderer, /sessionActionsAnchorRect\s*=\s*\{ left: event\.clientX,[\s\S]{0,180}sessionActions\.showPopover\(\)/u);
  assert.match(renderer, /const positionSessionActions\s*=\s*\(anchorRect\)\s*=>\s*\{[\s\S]{0,300}resolveSessionSubmenuPosition\(anchorRect,\s*sessionActions\.getBoundingClientRect\(\)/u,
    'Sessionメニューを画面境界に収める共有配置関数を使ってください');
  assert.match(renderer, /sessionActions\.addEventListener\('toggle',[\s\S]{0,900}positionSessionActions\(sessionActionsAnchorRect\s*\?\?\s*sessionActionsSummary\.getBoundingClientRect\(\)\)/u,
    'ボタン操作で開くSessionメニューを起点とviewportに合わせて配置してください');
  assert.ok(renderer.includes('dataset.renameSession'), 'セッション名変更操作をメニューへ復元してください');
  assert.ok(renderer.includes('dataset.deleteSession'), 'セッション削除操作をメニューへ復元してください');
  assert.match(styles, /button-with-icon\[data-icon="rename-session"\]::before\s*\{[^}]*rename-session\.svg/u);
  assert.match(styles, /button-with-icon\[data-icon="trash"\]::before\s*\{[^}]*trash\.svg/u);
});

test('展開後のプロジェクト名とセッション名の間に罫線を描画しない', () => {
  const section = styles.match(/\.project-sessions\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.doesNotMatch(section, /border-top\s*:/u);
});

test('共有tooltipは通常buttonより丸みを強くして吹き出しとして識別する', () => {
  assert.match(styles, /\.help-tooltip-content\s*\{[^}]*border-radius:\s*1rem/su);
  assert.match(styles, /input,[\s\S]{0,80}button,[\s\S]{0,100}border-radius:\s*var\(--control-radius\)/su);
});

test('同種のコントロールとパネルは共通の角丸を参照する', () => {
  assert.match(styles, /--panel-radius:\s*0\.75rem/u);
  assert.match(styles, /fieldset\.ui-group\s*\{[^}]*border-radius:\s*var\(--panel-radius\)/su);
  assert.match(styles, /\.search-input\s*\{[^}]*border-radius:\s*var\(--control-radius\)/su);
  assert.match(styles, /\.conversation-workflow-details\s*\{[^}]*border-radius:\s*var\(--panel-radius\)/su);
  assert.match(styles, /button\.ui-button\s*\{[^}]*border-radius:\s*var\(--control-radius\)/su);
});
