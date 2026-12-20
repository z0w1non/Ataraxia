import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
const js = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const tooltip = await readFile(new URL('../../src/electron/tooltip-layer.js', import.meta.url), 'utf8');
const accordion = await readFile(new URL('../../src/electron/project-accordion.js', import.meta.url), 'utf8');
const submenuPosition = await readFile(new URL('../../src/electron/session-submenu-position.js', import.meta.url), 'utf8');
const has = (source, pattern) => assert.ok(pattern.test(source), `契約が見つかりません: ${pattern}`);

test('ツールチップは吹き出し尾を表示せず、内容をスクロール領域内に保つ', () => {
  assert.doesNotMatch(css, /#shared-tooltip::before|tooltip-tail\.svg|data-tail-position/u);
  has(css, /\.help-tooltip\s*\{[^}]*overflow:\s*visible/su);
  has(css, /\.help-tooltip-content\s*\{[^}]*border-radius:\s*1rem/su);
  assert.doesNotMatch(tooltip, /data-tail-position/u);
});

test('プロジェクト行がhover面を所有し、子ボタンは透過、操作ボタンはhover時だけ表示する', () => {
  has(css, /\.project-row\s*\{[^}]*background:\s*transparent/su);
  has(css, /\.project-row:hover\s*\{[^}]*background:\s*var\(--icon-hover/su);
  has(css, /\.project-accordion-trigger\s*\{[^}]*background:\s*transparent/su);
  has(css, /\.project-row\s+\.project-accordion-trigger:hover\s*\{[^}]*background:\s*transparent/su);
  has(css, /\.project-row\s+\.project-actions-trigger\s*\{[^}]*background:\s*transparent/su);
  has(css, /\.project-row:hover\s+\.project-actions-trigger\s*\{[^}]*opacity:\s*1/su);
  assert.doesNotMatch(css, /\.project-row:focus-within\s+\.project-actions-trigger|\.project-actions-trigger\[aria-expanded="true"\]\s*\{[^}]*opacity:\s*1/u);
  has(css, /\.icon-button\.project-create-icon:hover\s*\{[^}]*background:\s*var\(--icon-hover/su);
});

test('textareaのポインター操作枠を抑え、キーボード焦点と設定面の背景を保つ', () => {
  assert.doesNotMatch(css, /textarea:not\(:disabled\):focus/u);
  has(css, /textarea\.ui-textarea:focus:not\(:focus-visible\)[^}]*\{[^}]*outline:\s*0/su);
  has(css, /:focus-visible\s*\{[^}]*outline:\s*3px solid var\(--accent/su);
  has(css, /#settings-panel\s*\{[^}]*background:\s*var\(--surface,/su);
  has(css, /section\s*\{[^}]*background:\s*var\(--surface,/su);
});

test('選択中Sessionの文字色と面色は選択状態で同時に指定する', () => {
  has(css, /\.project-sessions button\.ui-button\[data-session-select\]\[aria-pressed="true"\][\s\S]*?background:\s*var\(--accent-icon-hover[^;]*;[\s\S]*?color:\s*var\(--accent-text/su);
});

test('Project行は枠線なし、内側のProjectボタンとSessionボタンは全幅', () => {
  assert.ok(js.includes("projectAccordion.dataset.projectAccordion = ''"));
  assert.ok(js.includes('projectRow.append(projectAccordion, actions)'));
  assert.ok(js.includes('connectProjectAccordion(projectAccordion, sessionsSection, true)'));
  assert.ok(accordion.includes("trigger.addEventListener('click'"));
  assert.ok(accordion.includes('panel.hidden = !expanded'));
  has(css, /#project-list > li\s*\{[^}]*border:\s*0/su);
  has(css, /#project-list > li\s*\{[^}]*background:\s*transparent/su);
  has(css, /\.project-sessions button\.ui-button\[data-session-select\]\s*\{[^}]*background:\s*transparent/su);
  has(css, /\.project-accordion-trigger\s*\{[^}]*background:\s*transparent/su);
  has(css, /\.project-row:hover\s*\{[^}]*background:\s*var\(--icon-hover/su);
  has(css, /\.project-row\s+\.project-accordion-trigger:hover\s*\{[^}]*background:\s*transparent/su);
  has(css, /\.project-accordion-trigger\[aria-expanded="false"\]::before[^}]*dialog-folder\.svg/su);
  has(css, /\.project-accordion-trigger\[aria-expanded="true"\]::before[^}]*folder-open\.svg/su);
  has(css, /\.project-row:hover \.project-actions-trigger[^}]*opacity:\s*1/su);
  assert.doesNotMatch(css, /\.project-row:focus-within\s+\.project-actions-trigger|\.project-actions-trigger\[aria-expanded="true"\]\s*\{[^}]*opacity:\s*1/u);
  assert.doesNotMatch(css, /\.project-row\s+\.project-actions-trigger\s*\{[^}]*opacity:\s*1/su);
  assert.ok(css.includes('.session-actions-trigger { background: transparent; color: inherit; }'));
  has(css, /button\.ui-button\.icon-button:hover\s*\{[^}]*background:\s*var\(--icon-hover/su);
  has(css, /\.project-row\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\) auto;/su);
  has(css, /\.project-accordion-trigger > \[data-project-label\]\s*\{[^}]*min-width:\s*0;[^}]*text-overflow:\s*ellipsis;/su);
  has(css, /#project-list \.project-sessions > ul > li:has\(> button\.ui-button\[data-session-select\]\[aria-pressed="true"\]\)[^}]*color:\s*var\(--accent-text/su);
  has(css, /\.project-sessions button\.ui-button\[data-session-select\]\s*\{[^}]*padding:[^}]*1\.75rem/su);
  has(css, /\.project-accordion-trigger[^}]*width:\s*100%/su);
  has(css, /\.project-sessions button\.ui-button\[data-session-select\][^}]*width:\s*100%/su);
  has(css, /\.icon-button\.project-create-icon\s*\{[^}]*border:\s*0/su);
  has(css, /\.project-actions-trigger, \.session-actions-trigger\s*\{[^}]*border:\s*0/su);
  has(css, /#project-sidebar \.project-row > button\.ui-button\.project-accordion-trigger\s*\{[^}]*border:\s*0;[^}]*border-style:\s*none;[^}]*border-width:\s*0;[^}]*border-color:\s*transparent;[^}]*outline:\s*0;[^}]*box-shadow:\s*none;/su);
});

test('検索入力クリアは共有SVGアイコンを使う', () => {
  has(css, /::-webkit-search-cancel-button[^}]*mask-image:\s*url\([^)]*search-clear\.svg/su);
});

test('SettingsとProject欄は共有面色トークン、設定グループは共通角丸と通常太さ', () => {
  has(css, /#settings-panel\s*\{[^}]*background:\s*var\(--surface,/su);
  has(css, /#project-sidebar\s*\{[^}]*background:\s*var\(--sidebar-surface,/su);
  has(css, /:root\s*\{[^}]*--sidebar-surface:\s*var\(--drawer/su);
  has(css, /\.settings-group\s*\{[^}]*border-radius:\s*var\(--group-radius,/su);
  has(css, /\.settings-group\s*\{[^}]*font-weight:\s*400/su);
});

test('コマンド承認は各Sessionメニューから対象SessionのDialogとして開く', () => {
  assert.ok(html.indexOf('id="command-approval-section"') > html.indexOf('id="settings-panel"') + html.slice(html.indexOf('id="settings-panel"')).indexOf('</div>\n      </div>\n      </div>'));
  has(html, /<dialog id="command-approval-dialog"/u);
  has(js, /sessionCommandApprovalsButton[\s\S]*?sessionActions\.append\(/u);
  has(js, /commandApprovalTarget\s*=\s*\{\s*projectName,\s*sessionId:\s*session\.id/u);
  has(js, /updateCommandApprovals\(session\.projectName, session\.sessionId/u);
});

test('Sessionサブメニューはhover/focusで開き、クリックなしで表示する', () => {
  has(js, /trigger\.addEventListener\('pointerenter'/u);
  has(js, /trigger\.addEventListener\('focus'/u);
  assert.ok(!js.includes("trigger.setAttribute('popovertarget', submenuId)"));
  assert.ok(js.includes('resolveSessionSubmenuPosition(trigger.getBoundingClientRect(), popover.getBoundingClientRect()'));
  assert.ok(submenuPosition.includes('anchorRect.right + gap + popupRect.width'));
  has(css, /\.context-submenu\[popover\]:popover-open\s*\{[^}]*position:\s*fixed;[^}]*position-area:\s*none/su);
});

test('共通のアイコンボタンは枠線なし', () => {
  has(css, /\.icon-button\s*\{[^}]*border:\s*0/su);
});
