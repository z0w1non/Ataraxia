import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { connectWorkspacePanels } from '../../src/electron/workspace-panels.js';

test('境界ドラッグは幅を直接更新し終了時に保存する', async () => {
  const elements = new Map(), saved = [];
  function find(id) {
    if (!elements.has(id)) {
      const events = new Map(), attributes = new Map(), properties = new Map();
      elements.set(id, { dataset: {}, style: { setProperty: (key, value) => properties.set(key, value),
        getPropertyValue: key => properties.get(key) }, setAttribute: (key, value) => attributes.set(key, value),
        getAttribute: key => attributes.get(key), addEventListener: (key, fn) => events.set(key, fn),
        emit: (key, event) => events.get(key)?.(event), setPointerCapture() {}, focus() {}, textContent: '' });
    }
    return elements.get(id);
  }
  const document = { getElementById: find, documentElement: { dataset: {} }, querySelector: () => null,
    addEventListener() {}, removeEventListener() {} };
  const window = { matchMedia: () => ({ matches: false, addEventListener() {} }),
    MutationObserver: class { observe() {} disconnect() {} } };
  const controller = connectWorkspacePanels({ document, window, initial: { sidebar_width: 360 },
    defaultWidths: { sidebar: 360, details: 320 }, saveSetting: (...args) => saved.push(args) });
  const handle = find('workspace-project-resize'), workspace = find('secondary-view');
  const event = x => ({ pointerId: 1, button: 0, clientX: x, preventDefault() {} });
  handle.emit('pointerdown', event(100));
  handle.emit('pointermove', event(110));
  handle.emit('pointermove', event(125));
  assert.equal(workspace.style.getPropertyValue('--project-panel-width'), '385px');
  assert.equal(saved.length, 0);
  handle.emit('pointerup', event(125));
  await Promise.resolve();
  assert.equal(workspace.style.getPropertyValue('--project-panel-width'), '385px');
  assert.deepEqual(saved, [['gui.sidebar_width', 385]]);
  handle.emit('pointerdown', event(100));
  handle.emit('pointermove', event(150));
  handle.emit('pointercancel', event(150));
  assert.equal(workspace.style.getPropertyValue('--project-panel-width'), '385px');
  controller.dispose();
});

const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
const js = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const tooltip = await readFile(new URL('../../src/electron/tooltip-layer.js', import.meta.url), 'utf8');
const accordion = await readFile(new URL('../../src/electron/project-accordion.js', import.meta.url), 'utf8');
const menu = await readFile(new URL('../../src/electron/react-session-menu.js', import.meta.url), 'utf8');
const submenuPosition = await readFile(new URL('../../src/electron/session-submenu-position.js', import.meta.url), 'utf8');
const has = (source, pattern) => assert.ok(pattern.test(source), `契約が見つかりません: ${pattern}`);

test('パネル境界の細い角丸線はホバー時だけ表示する', () => {
  has(css, /\.workspace-resize::before\s*\{[^}]*inset-inline:\s*calc\(50% - 2px\)[^}]*border-radius:\s*999px[^}]*background:\s*transparent/su);
  has(css, /\.workspace-resize\s*\{[^}]*position:\s*absolute;\s*inset:\s*0/su);
  has(css, /\.workspace-boundary:hover \.workspace-resize::before\s*\{[^}]*background:\s*var\(--border/su);
  assert.doesNotMatch(css, /\.workspace-resize:hover\s*\{/u);
});

test('ツールチップは吹き出し尾を表示せず、内容をスクロール領域内に保つ', () => {
  assert.doesNotMatch(css, /#shared-tooltip::before|tooltip-tail\.svg|data-tail-position/u);
  has(css, /\.help-tooltip\s*\{[^}]*overflow:\s*visible/su);
  has(css, /\.session-hover-preview,\s*\.help-tooltip-content\s*\{[^}]*border-radius:\s*1rem/su);
  const shared = css.match(/\.session-hover-preview,\s*\.help-tooltip-content\s*\{([^}]*)\}/u)?.[1] ?? '';
  for (const property of ['background', 'color', 'font-size', 'line-height', 'padding', 'border', 'overflow-wrap']) {
    assert.match(shared, new RegExp('(?:^|\\s)' + property + ':', 'u'));
  }
  assert.doesNotMatch(tooltip, /data-tail-position/u);
});

test('プロジェクト行がhover面を所有し、子ボタンは透過、操作ボタンはhover時だけ表示する', () => {
  has(css, /\.project-row\s*\{[^}]*background:\s*transparent/su);
  has(css, /\.project-panel-list-row:is\(:hover, :focus-within\)\s*\{[^}]*background:\s*var\(--icon-hover/su);
  has(css, /\.project-accordion-trigger\s*\{[^}]*background:\s*transparent/su);
  has(css, /\.project-row\s+\.project-accordion-trigger:hover\s*\{[^}]*background:\s*transparent/su);
  has(css, /\.project-row\s+\.project-actions-trigger\s*\{[^}]*background:\s*transparent/su);
  has(css, /\.project-row:is\(:hover, :focus-within\) :is\(\.project-quick-create-session, \.project-actions-trigger\)\s*\{[^}]*opacity:\s*1/su);
  assert.doesNotMatch(css, /\.project-row:focus-within\s+\.project-actions-trigger|\.project-actions-trigger\[aria-expanded="true"\]\s*\{[^}]*opacity:\s*1/u);
  has(css, /\.icon-button\.project-create-icon:hover\s*\{[^}]*background:\s*var\(--icon-hover/su);
});

test('textareaのポインター操作枠を抑え、キーボード焦点と設定面の背景を保つ', () => {
  assert.doesNotMatch(css, /textarea:not\(:disabled\):focus/u);
  has(css, /textarea\.ui-textarea:focus:not\(:focus-visible\)[^}]*\{[^}]*outline:\s*0/su);
  has(css, /:focus-visible\s*\{[^}]*outline:\s*3px solid var\(--accent/su);
  has(css, /#settings-panel\s*\{[^}]*background:\s*transparent[^}]*border:\s*0/su);
  has(css, /section\s*\{[^}]*background:\s*var\(--surface,/su);
});

test('選択中Sessionの文字色と面色は選択状態で同時に指定する', () => {
  has(css, /\.project-panel-list-row:has\([^}]*background:\s*color-mix\(in srgb, var\(--primary-text\) 12%, transparent\)[^}]*color:\s*var\(--primary-text/su);
});

test('Project行は枠線なし、内側のProjectボタンとSessionボタンは全幅', () => {
  assert.ok(js.includes("projectRow.querySelector('[data-project-accordion]')"));
  assert.ok(js.includes('connectProjectAccordion(projectAccordion, sessionsSection, initiallyExpanded)'));
  assert.ok(accordion.includes("trigger.addEventListener('click'"));
  assert.ok(accordion.includes('panel.hidden = !expanded'));
  has(css, /#project-list > li\s*\{[^}]*border:\s*0/su);
  has(css, /#project-list > li\s*\{[^}]*background:\s*transparent/su);
  has(css, /#project-panel \.session-row > :is\([^}]*background:\s*transparent/su);
  has(css, /\.project-accordion-trigger\s*\{[^}]*background:\s*transparent/su);
  has(css, /\.project-panel-list-row:is\(:hover, :focus-within\)\s*\{[^}]*background:\s*var\(--icon-hover/su);
  has(css, /\.project-row\s+\.project-accordion-trigger:hover\s*\{[^}]*background:\s*transparent/su);
  has(css, /\.project-accordion-trigger\[aria-expanded="false"\]::before[^}]*dialog-folder\.svg/su);
  has(css, /\.project-accordion-trigger\[aria-expanded="true"\]::before[^}]*folder-open\.svg/su);
  has(css, /\.project-row:is\(:hover, :focus-within\) :is\(\.project-quick-create-session, \.project-actions-trigger\)[^}]*opacity:\s*1/su);
  assert.doesNotMatch(css, /\.project-row\s+\.project-actions-trigger\s*\{[^}]*opacity:\s*1/su);
  assert.ok(css.includes('.session-actions-trigger { background: transparent; color: inherit; }'));
  has(css, /button\.ui-button\.icon-button:hover\s*\{[^}]*background:\s*var\(--icon-hover/su);
  has(css, /\.project-row\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\) auto;/su);
  has(css, /\.project-accordion-trigger > \[data-project-label\]\s*\{[^}]*min-width:\s*0;[^}]*text-overflow:\s*ellipsis;/su);
  has(css, /\.project-panel-list-row:has\([^}]*color:\s*var\(--primary-text/su);
  has(css, /#project-panel \.session-row > :is\([^}]*padding-inline-start:\s*var\(--sidebar-label-inset/su);
  has(css, /\.project-accordion-trigger[^}]*width:\s*100%/su);
  has(css, /#project-panel \.session-row > :is\([^}]*width:\s*100%/su);
  has(css, /\.icon-button\.project-create-icon\s*\{[^}]*border:\s*0/su);
  has(css, /\.project-actions-trigger, \.session-actions-trigger\s*\{[^}]*border:\s*0/su);
  has(css, /#project-panel \.project-row > button\.ui-button\.project-accordion-trigger\s*\{[^}]*border:\s*0;[^}]*border-style:\s*none;[^}]*border-width:\s*0;[^}]*border-color:\s*transparent;[^}]*outline:\s*0;[^}]*box-shadow:\s*none;/su);
});

test('検索入力クリアは共有SVGアイコンを使う', () => {
  has(css, /::-webkit-search-cancel-button[^}]*mask-image:\s*url\([^)]*search-clear\.svg/su);
});

test('設定面とプロジェクトパネルは透過、設定グループは共通角丸と通常太さ', () => {
  has(css, /#settings-panel\s*\{[^}]*background:\s*transparent/su);
  has(css, /#project-panel\s*\{[^}]*background:\s*transparent[^}]*border:\s*0[^}]*border-radius:\s*unset/su);
  has(css, /:root\s*\{[^}]*--sidebar-surface:\s*var\(--drawer/su);
  has(css, /\.settings-group\s*\{[^}]*border-radius:\s*var\(--panel-radius\)/su);
  has(css, /\.settings-group\s*\{[^}]*font-weight:\s*400/su);
});

test('コマンド承認は各Sessionメニューから対象SessionのDialogとして開く', () => {
  assert.ok(html.indexOf('id="command-approval-section"') > html.indexOf('id="settings-panel"') + html.slice(html.indexOf('id="settings-panel"')).indexOf('</div>\n      </div>\n      </div>'));
  has(html, /<dialog id="command-approval-dialog"/u);
  has(js, /action\('approvals', 'checkbox-checked'/u);
  has(js, /const target = \{ projectName, sessionId: session\.id \}/u);
  has(js, /action\('approvals', 'checkbox-checked'[\s\S]{0,250}openCommandApprovals\(\{ \.\.\.session, projectName \}, trigger\)/u);
  has(js, /async function openCommandApprovals\([\s\S]{0,600}refreshCommandApprovals\(undefined, session\)/u);
  has(js, /commandApprovalTarget = session \? \{ projectName: session\.projectName, sessionId: session\.id \}/u);
  has(js, /updateCommandApprovals\(session\.projectName, session\.sessionId/u);
});

test('Sessionサブメニューはhover/focusで開き、クリックなしで表示する', () => {
  has(menu, /triggerButton\.addEventListener\('pointermove', open\)/u);
  has(menu, /target\.addEventListener\('pointerenter', keepOpen\)/u);
  has(menu, /onFocus: open/u);
  assert.ok(!js.includes("trigger.setAttribute('popovertarget', submenuId)"));
  assert.ok(menu.includes('positionPopup(popup.current, button.current.getBoundingClientRect())'));
  assert.ok(submenuPosition.includes('anchorRect.right + gap + popupRect.width'));
  has(css, /\.context-submenu\[popover\]:popover-open\s*\{[^}]*position:\s*fixed;[^}]*position-area:\s*none/su);
});

test('共通のアイコンボタンは枠線なし', () => {
  has(css, /\.icon-button\s*\{[^}]*border:\s*0/su);
});
