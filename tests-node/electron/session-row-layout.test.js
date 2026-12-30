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
  assert.match(styles, /#project-panel \.session-row > :is\([^}]*grid-column:\s*1;/su);
  assert.match(styles, /\.session-actions-trigger\s*\{[^}]*opacity:\s*0;[^}]*pointer-events:\s*none/su);
  assert.match(styles, /\.project-panel-list-row:is\(:hover, :focus-within\)\s*\{[^}]*background:\s*var\(--icon-hover/u);
  assert.match(styles, /\.project-panel-list-row:has\([^}]*:is\(:hover, :focus-within\)\s*\{[^}]*background:\s*color-mix\(in srgb, var\(--primary-text\) 18%/u);
  assert.match(styles, /\.session-row > :is\([^}]*> :is\(span, small\)\s*\{[^}]*background:\s*transparent/su);
  assert.match(styles, /\.session-management-menu\[popover\][\s\S]{0,1000}position:\s*fixed/su);
});

test('右クリックとその他の操作ボタンは同じセッションPopoverを開く', async () => {
  const [row, menu, ui] = await Promise.all(['react-session-row.js', 'react-session-menu.js', 'project-ui.js'].map((file) =>
    readFile(new URL('../../src/electron/' + file, import.meta.url), 'utf8')));
  assert.match(row, /onContextMenu:[\s\S]*?event\.preventDefault\(\); event\.stopPropagation\(\); controller\.current\?\.openAt\(event\.clientX, event\.clientY\)/u);
  assert.match(menu, /popoverTarget: popupId/u);
  assert.match(menu, /openAt\(x, y\)[\s\S]*?positionPopup\(target, anchor\.current\);[\s\S]*?target\.showPopover\(\)/u);
  assert.match(menu, /resolveSessionSubmenuPosition\(anchor, popup\.getBoundingClientRect\(\)/u);
  assert.match(menu, /positionPopup\(target, anchor\.current \?\? trigger\.current\.getBoundingClientRect\(\)\)/u);
  assert.match(ui, /action\('rename', 'rename-session'/u);
  assert.match(ui, /action\('delete', 'trash'/u);
  assert.match(styles, /button-with-icon\[data-icon="rename-session"\]::before\s*\{[^}]*rename-session\.svg/u);
  assert.match(styles, /button-with-icon\[data-icon="trash"\]::before\s*\{[^}]*trash\.svg/u);
});

test('サブメニューの寸法が変化したとき起点に合わせて再配置する', async () => {
  const menu = await readFile(new URL('../../src/electron/react-session-menu.js', import.meta.url), 'utf8');
  assert.match(menu, /new ResizeObserver\(reposition\)/u);
  assert.match(menu, /sizeObserver\.observe\(target\)/u);
  assert.match(menu, /sizeObserver\.disconnect\(\)/u);
});

test('展開後のプロジェクト名とセッション名の間に罫線を描画しない', () => {
  const section = styles.match(/\.project-sessions\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.doesNotMatch(section, /border-top\s*:/u);
});

test('共有tooltipは通常buttonより丸みを強くして吹き出しとして識別する', () => {
  assert.match(styles, /\.session-hover-preview,\s*\.help-tooltip-content\s*\{[^}]*border-radius:\s*1rem/su);
  const controls = /input\.ui-input,\s*select\.ui-select,\s*button\.ui-button,\s*textarea\.ui-textarea\s*\{([^}]*)\}/u.exec(styles)?.[1] ?? '';
  assert.match(controls, /border-radius:\s*var\(--control-radius\)/u);
});

test('同種のコントロールとパネルは共通の角丸を参照する', () => {
  assert.match(styles, /--panel-radius:\s*0\.75rem/u);
  assert.match(styles, /fieldset,\s*\.settings-group\s*\{[^}]*border-radius:\s*var\(--panel-radius\)/su);
  assert.match(styles, /\.search-input\s*\{[^}]*border-radius:\s*var\(--control-radius\)/su);
  assert.match(styles, /\.conversation-workflow-details\s*\{[^}]*border-radius:\s*var\(--panel-radius\)/su);
  assert.match(styles, /button\.ui-button\s*\{[^}]*border-radius:\s*var\(--control-radius\)/su);
});
