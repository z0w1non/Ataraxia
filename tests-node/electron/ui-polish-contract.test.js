import test from 'node:test';
import { projectMenuGroups } from '../../src/electron/react-project-menu.js';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initializeTooltipLayer } from '../../src/electron/tooltip-layer.js';

const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
const renderer = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const tooltipLayerSource = await readFile(new URL('../../src/electron/tooltip-layer.js', import.meta.url), 'utf8');
const localizationSource = await readFile(new URL('../../src/electron/ui-localization.js', import.meta.url), 'utf8');

test('会話とプロジェクトのコンテキストメニューは共通の面と操作状態の描画規則を使う', () => {
  const surface = [...styles.matchAll(/([^{}]+)\{[^{}]*border-radius:\s*var\(--panel-radius\);[^{}]*box-shadow:[^{}]*\}/gu)]
    .find((match) => match[1].includes('.project-context-menu[popover]:popover-open'))?.[1] ?? '';
  assert.match(surface, /\.project-context-menu\[popover\]:popover-open/u);
  assert.match(surface, /\.conversation-entry-context-menu/u);
  for (const state of ['', ':hover', ':active', ':focus-visible']) {
    const selector = `:is(.project-context-menu, .conversation-entry-context-menu) button.ui-button${state}`;
    assert.ok([...styles.matchAll(/([^{}]+)\{[^{}]*\}/gu)].some(match => match[1].trim().endsWith(selector)),
      `共有状態 ${state || '通常'}`);
  }
});

test('空のプロジェクト検索状態は一覧との間に余白を確保しない', () => {
  const status = styles.match(/#project-session-search-status\s*\{([^}]*)\}/u)?.[1] ?? '';
  const list = styles.match(/#project-list\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(status, /min-height:\s*0\s*;/u);
  assert.match(status, /margin:\s*0\s*;/u);
  assert.match(list, /margin:\s*0\s*;/u);
  assert.match(styles, /#project-session-search-status:empty\s*\{[^}]*display:\s*none\s*;/u);
  assert.match(styles, /#project-panel\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;/u);
});

test('スクロールバーは領域のホバー時だけ丸い棒として表示する', () => {
  const rule = selector => styles.match(new RegExp(`${selector}\\s*\\{([^}]*)\\}`, 'u'))?.[1] ?? '';
  const thumb = rule('::-webkit-scrollbar-thumb');
  const hover = rule('\\*:hover');
  assert.match(thumb, /background-color:\s*var\(--scrollbar-thumb-color,\s*transparent\)/u);
  assert.match(thumb, /border-radius:\s*999px/u);
  assert.match(rule('\\*'), /--scrollbar-thumb-color:\s*transparent/u);
  assert.match(hover, /--scrollbar-thumb-color:\s*var\(--border/u);
  assert.match(rule('::-webkit-scrollbar-track'), /background(?:-color)?:\s*transparent/u);
  assert.match(rule('::-webkit-scrollbar-button'), /display:\s*none/u);
});

test('ヘルプツールチップはスクロール領域の外にある最上位レイヤーで表示する', () => {
  assert.ok(/id="tooltip-layer"/u.test(html));
  assert.doesNotMatch(html, /session-search-syntax-trigger/u);
  assert.match(html, /id="project-session-search"[^>]*data-tooltip=/u);
  assert.ok(/#tooltip-layer\s*\{[^}]*position:\s*fixed/su.test(styles));
  assert.ok(/#tooltip-layer\s*\{[^}]*z-index:\s*\d+/su.test(styles));
  assert.ok(/initializeTooltipLayer\(document, window, tooltipOwnership\)/u.test(renderer));
});

test('会話見出しを外し、未選択時は選択後の操作と表示を一つのグループに隠す', () => {
  const conversation = html.match(/<section\b(?=[^>]*\bid="conversation-panel")[^>]*>/u)?.[0] ?? '';
  assert.match(conversation, /aria-label="会話"/u);
  assert.doesNotMatch(html, /id="conversation-title"|<h2[^>]*>会話<\/h2>/u);
  const groupTag = html.match(/<div\b(?=[^>]*\bid="conversation-session-controls")[^>]*>/u)?.[0] ?? '';
  assert.match(groupTag, /role="group"/u);
  assert.match(groupTag, /\bhidden\b/u);
  const headerStart = html.indexOf('<header>', html.indexOf('id="conversation-panel"'));
  const headerEnd = html.indexOf('</header>', headerStart) + '</header>'.length;
  assert.ok(html.slice(headerStart, headerEnd).includes('id="selected-session"'), '状態と選択中Project/Session名を同じheaderに置いてください');
  assert.ok(html.slice(headerStart, headerEnd).includes('id="settings-view-toggle"'), '設定ボタンを同じheaderに置いてください');
  const groupStart = html.indexOf(groupTag);
  assert.equal(groupStart, html.indexOf('<div id="conversation-session-controls"', headerEnd));
  const group = html.slice(groupStart, html.indexOf('id="settings-panel"'));
  for (const id of ['workflow-status', 'conversation-entries', 'conversation-form', 'session-summary-dialog']) {
    assert.ok(group.includes(`id="${id}"`), `${id}を同じグループへ入れてください`);
  }
  assert.ok(/selectedSession\s*=\s*undefined;[\s\S]{0,220}conversationSessionControls\.hidden\s*=\s*true/u.test(renderer));
  const selectSession = renderer.match(/async function selectSession\(projectName, session\) \{[\s\S]*?\n\}/u)?.[0] ?? '';
  assert.match(selectSession, /selectedSession\s*=\s*\{\s*projectName,[\s\S]*?conversationSessionControls\.hidden\s*=\s*false/u);
});

test('HTML title属性を使わず、自前のツールチップを遅延なしで表示する', () => {
  assert.doesNotMatch(html, /\btitle\s*=/u);
  assert.match(html, /aria-label="生成モデルの探索ディレクトリを追加"[^>]*>探索ディレクトリを追加/u);
  assert.match(localizationSource, /data-tooltip/u);
  assert.match(tooltipLayerSource, /pointerover/u);
  assert.match(tooltipLayerSource, /sharedTooltipContent\.textContent\s*=\s*content/u);
  assert.doesNotMatch(tooltipLayerSource, /setTimeout\(/u);
});

test('検索の余分なラベルを外し、生成設定へCore設定を置き、新規作成行全体を押せるようにする', () => {
  const search = html.match(/<input\b(?=[^>]*\bid="project-session-search")[^>]*>/u)?.[0] ?? '';
  assert.match(search, /aria-label="セッションを検索"/u);
  const generation = html.match(/<section id="settings-page-generation"[\s\S]*?<\/section>/u)?.[0] ?? '';
  const searchArea = html.match(/<div id="settings-search-area"[\s\S]*?<\/div>/u)?.[0] ?? '';
  assert.match(generation, /id="core-workflow-enabled"/u);
  assert.doesNotMatch(searchArea, /core-workflow-enabled|core-workflow-status/u);
  const create = html.match(/<button\b(?=[^>]*\bid="project-create-open")[^>]*>([\s\S]*?)<\/button>/u);
  assert.ok(create);
  assert.match(create[1], /新しいプロジェクト/u);
  assert.match(create[0], /data-icon="new-project"/u);
  const submit = html.match(/<button\b(?=[^>]*\bid="conversation-submit")[^>]*>([\s\S]*?)<\/button>/u);
  assert.ok(submit);
  assert.match(submit[0], /data-icon="run-task"/u);
  assert.match(submit[0], /aria-label="依頼を送信"/u);
});

test('SVGアイコンの色とボタン面を分離し、hover時にアイコン色を変えない', () => {
  assert.match(styles, /background-color:\s*currentColor/u);
  assert.match(styles, /\.icon-button\[data-icon="run-task"\]::before[^}]*run-task\.svg/su);
  assert.match(styles, /\.icon-button\.project-create-icon\s*\{[^}]*display:\s*inline-flex/su);
  assert.match(styles, /\.icon-button\[data-icon="new-project"\]::before[^}]*new-project\.svg/su);
  assert.doesNotMatch(styles, /\.icon-button\[data-icon\]\s*\{[^}]*mask:/su);
});

test('共通アイコンボタンは通常・hover・押下でglyphの前景色を保つ', () => {
  const close = html.match(/<button\b(?=[^>]*\bid="settings-close")[^>]*>/u)?.[0] ?? '';
  assert.match(close, /data-icon="arrow-left"/u);
  assert.doesNotMatch(close, /settings-close-button/u, '個別ボタン用の色スタイルを使わない');
  assert.match(styles, /\.icon-button\[data-icon\]::before[^}]*background-color:\s*currentColor/su);
  assert.match(styles, /\.icon-button\[data-icon="dialog-close"\]::before[^}]*dialog-close\.svg/su);
  const hover = styles.match(/^button\.ui-button:hover\s*\{([^}]*)\}/mu)?.[1] ?? '';
  const active = styles.match(/^button\.ui-button:active\s*\{([^}]*)\}/mu)?.[1] ?? '';
  assert.match(hover, /background:/u);
  assert.match(active, /background:/u);
  assert.doesNotMatch(`${hover}\n${active}`, /\bcolor\s*:/u,
    '共通hoverと押下規則は背景だけを変え、glyphの前景色を変えない');
  assert.doesNotMatch(styles, /settings-close-button/u);
});

test('新規プロジェクト行は横幅いっぱいに伸び、プロジェクト名を非同期読込より先に表示する', () => {
  assert.match(styles, /\.icon-button\.project-create-icon\s*\{[^}]*width:\s*100%/su);
});

test('ツールチップはpointerover位置へ固定し、マウスに追従せず入力開始したtextareaから消える', () => {
  const documentListeners = new Map();
  const windowListeners = new Map();
  const layer = { children: [], append(...nodes) { this.children.push(...nodes); } };
  const trigger = { getAttribute: (name) => name === 'data-tooltip' ? 'syntax help' : name === 'aria-describedby' ? '' : null,
    setAttribute() {}, removeAttribute() {}, contains: () => false, matches: (selector) => selector === ':focus-visible',
    closest: (selector) => selector.includes('[data-tooltip]') ? trigger : null,
    getBoundingClientRect: () => ({ left: 700, right: 720, top: 180, bottom: 200 }) };
  const tooltipAttributes = new Map();
  const sharedTooltipContent = { textContent: '' };
  const sharedTooltip = { id: 'shared-tooltip', hidden: false, style: {}, children: [],
    setAttribute(name, value) { tooltipAttributes.set(name, value); }, append(child) { this.children.push(child); },
    getBoundingClientRect: () => ({ width: 240, height: 90 }) };
  const document = { body: {}, querySelector(selector) { return ({ '#tooltip-layer': layer,
    })[selector]; },
    querySelectorAll: () => [], createElement: (tag) => tag === 'div' ? sharedTooltip : sharedTooltipContent,
    addEventListener(name, handler) { documentListeners.set(name, handler); } };
  const window = { innerWidth: 900, innerHeight: 500,
    addEventListener(name, handler) { windowListeners.set(name, handler); }, MutationObserver: undefined };
  initializeTooltipLayer(document, window);
  assert.deepEqual(layer.children, [sharedTooltip]);
  assert.equal(sharedTooltip.hidden, true);
  documentListeners.get('pointerover')({ target: trigger, clientX: 700, clientY: 180 });
  assert.equal(sharedTooltip.hidden, false);
  assert.equal(sharedTooltip.style.left, '450px', '右側に入らない場合は対象の左側へ退避してください');
  assert.equal(sharedTooltip.style.top, '180px');
  windowListeners.get('scroll')();
  assert.equal(sharedTooltip.style.left, '450px', 'スクロール時もマウスの初期位置を保ってください');
  assert.ok(!documentListeners.has('pointermove'), 'マウス移動で位置を更新しないでください');
  documentListeners.get('pointerout')({ target: trigger, relatedTarget: null });
  assert.equal(sharedTooltip.hidden, true);
  documentListeners.get('pointerover')({ target: trigger, clientX: 80, clientY: 80 });
  assert.equal(sharedTooltip.style.left, '450px');
  assert.equal(sharedTooltip.style.top, '180px');
  assert.equal(sharedTooltipContent.textContent, 'syntax help');
  assert.ok(windowListeners.has('scroll'), 'キーボード起動tooltipの画面内配置を維持してください');
  documentListeners.get('focusin')({ target: trigger });
  documentListeners.get('pointerout')({ target: trigger, relatedTarget: null });
  assert.equal(sharedTooltip.hidden, false, 'ポインターが離れてもキーボードフォーカス中は説明を維持する');
  documentListeners.get('focusout')({ target: trigger, relatedTarget: null });
  assert.equal(sharedTooltip.hidden, true);
  documentListeners.get('pointerover')({ target: trigger, clientX: 80, clientY: 80 });
  documentListeners.get('focusin')({ target: trigger });
  assert.equal(sharedTooltip.style.left, '450px', 'クリックによるフォーカスでも対象の外側に配置する');
  documentListeners.get('focusout')({ target: trigger, relatedTarget: null });
  assert.equal(sharedTooltip.hidden, false, 'ポインターが対象上に残る間は説明を維持する');
  documentListeners.get('pointerout')({ target: trigger, relatedTarget: null });
  assert.equal(sharedTooltip.hidden, true);

  const textareaListeners = new Map();
  const textarea = { ...trigger, tagName: 'TEXTAREA', value: '',
    getAttribute: (name) => name === 'data-tooltip' ? 'request help' : '',
    closest: (selector) => selector.includes('[data-tooltip]') ? textarea : null };
  const textareaDocument = { ...document, addEventListener(name, handler) { textareaListeners.set(name, handler); },
    querySelectorAll: () => [] };
  const secondLayer = { children: [], append(...nodes) { this.children.push(...nodes); } };
  textareaDocument.querySelector = (selector) => selector === '#tooltip-layer' ? secondLayer : null;
  initializeTooltipLayer(textareaDocument, window);
  textareaListeners.get('pointerover')({ target: textarea, clientX: 80, clientY: 80 });
  const typingTooltip = secondLayer.children[0];
  assert.equal(typingTooltip.hidden, false);
  textarea.value = '入力中';
  textareaListeners.get('input')({ target: textarea });
  assert.equal(typingTooltip.hidden, true);
});

test('モーダル内のツールチップは最上位レイヤーに表示し閉じたら元の領域へ戻す', () => {
  const calls = [];
  const listeners = new Map();
  const layer = { append(node) { calls.push(['layer', node]); } };
  const dialog = { append(node) { calls.push(['dialog', node]); } };
  let open = false;
  const tooltip = { id: 'shared-tooltip', style: {}, setAttribute(name, value) { calls.push([name, value]); },
    append() {}, showPopover() { open = true; calls.push(['show']); },
    hidePopover() { open = false; calls.push(['hide']); }, matches: () => open,
    getBoundingClientRect: () => ({ width: 120, height: 50 }) };
  const target = { closest: (selector) => selector.includes('[data-tooltip]') ? target : dialog,
    getBoundingClientRect: () => ({ left: 40, right: 80, top: 40 }),
    getAttribute: (name) => name === 'data-tooltip' ? 'help' : '', setAttribute() {}, removeAttribute() {}, contains: () => false };
  const document = { querySelector: () => layer, querySelectorAll: () => [],
    createElement: (tag) => tag === 'div' ? tooltip : {}, addEventListener: (name, fn) => listeners.set(name, fn) };
  initializeTooltipLayer(document, { innerWidth: 800, innerHeight: 600, addEventListener() {} });
  listeners.get('pointerover')({ target, clientX: 40, clientY: 40 });
  assert.ok(calls.some(([name]) => name === 'dialog'));
  assert.ok(calls.some(([name]) => name === 'show'));
  listeners.get('pointerout')({ target, relatedTarget: null });
  assert.ok(calls.some(([name]) => name === 'hide'));
  assert.equal(calls.at(-1)[0], 'layer');
  listeners.get('focusin')({ target });
  listeners.get('close')({ target: dialog });
  assert.equal(open, false);
  assert.equal(calls.at(-1)[0], 'layer');
});

test('設定、モデルファイル選択、一覧更新の操作は既存SVGを使うアイコンボタンにする', () => {
  for (const [id, icon] of [['settings-view-toggle', 'settings'],
    ['koboldcpp-model-file-refresh', 'refresh-models'], ['koboldcpp-transcription-model-refresh', 'transcription-refresh'],
    ['koboldcpp-embedding-model-refresh', 'embedding-refresh'], ['conversation-attachment-pick', 'add'],
    ['model-parameter-preset-import', 'import']]) {
    const tag = html.match(new RegExp(`<button\\b(?=[^>]*\\bid="${id}")[^>]*>`, 'u'))?.[0] ?? '';
    assert.match(tag, /class="[^"]*icon-button/u, `${id}をアイコンボタンにしてください`);
    assert.match(tag, new RegExp(`data-icon="${icon}"`, 'u'), `${id}に既存SVGを割り当ててください`);
    assert.match(tag, /aria-label="[^"]+"/u, `${id}にアクセシブルな名前を付けてください`);
    assert.match(tag, /data-tooltip="[^"]+"/u, `${id}の説明を自前ツールチップで示してください`);
  }
  for (const [id, icon] of [['agent-profile-import-sillytavern', 'character-import'], ['agent-profile-import-openwebui', 'skills-import']]) {
    assert.match(html, new RegExp(`id="${id}"[^>]*data-icon="${icon}"[^>]*>[^<]+</button>`, 'u'));
  }
  for (const [id, icon] of [['koboldcpp-model-file-directory-add', 'folder-add'],
    ['koboldcpp-transcription-model-directory-add', 'transcription-folder-add'], ['koboldcpp-embedding-model-directory-add', 'embedding-folder-add']]) {
    assert.match(html, new RegExp(`id="${id}"[^>]*data-icon="${icon}"[^>]*>探索ディレクトリを追加`, 'u'));
  }
  assert.ok(/\[data-icon="settings"\][^}]*mask/u.test(styles));
  assert.ok(/\[data-icon="dialog-file"\][^}]*mask/u.test(styles));
  assert.ok(/\[data-icon="refresh-models"\][^}]*mask/u.test(styles));
  assert.ok(/\[data-icon="attach-file"\][^}]*mask/u.test(styles));
  assert.ok(/\[data-icon="import"\][^}]*mask/u.test(styles));
});

test('既存SVGに対応するプロジェクト操作へアイコンを適用する', () => {
  const actions = projectMenuGroups(String).flat();
  for (const [id, icon] of [['rename', 'rename-project'], ['create', 'new-session'], ['delete', 'trash']]) {
    assert.equal(actions.find((action) => action.id === id)?.icon, icon);
  }
  for (const icon of ['rename-project', 'new-session', 'trash']) {
    assert.match(styles, new RegExp(`button\\[data-icon="${icon}"\\]::before[^}]*${icon}\\.svg`, 'u'));
  }
});

test('メディア操作とコードコピーに用途の合う既存SVGを使う', async () => {
  for (const [id, icon] of [['media-caption-run', 'image-caption'], ['media-transcription-run', 'audio-transcribe'],
    ['media-microphone-start', 'microphone'], ['media-microphone-stop', 'stop'], ['media-microphone-transcribe', 'recording-transcribe']]) {
    const tag = html.match(new RegExp(`<button\\b(?=[^>]*\\bid="${id}")[^>]*>`, 'u'))?.[0] ?? '';
    assert.match(tag, new RegExp(`data-icon="${icon}"`, 'u'));
    assert.match(tag, /icon-button/u);
    assert.match(tag, /aria-label="[^"]+"/u);
    assert.match(tag, /data-tooltip="[^"]+"/u);
  }
  const model = await readFile(new URL('../../src/electron/conversation-action-model.js', import.meta.url), 'utf8');
  assert.ok(model.includes("add('copy',") && model.includes('copyCodeBlocks'));
  for (const icon of ['copy', 'image-caption', 'audio-transcribe', 'recording-transcribe', 'microphone', 'stop']) {
    assert.ok(styles.includes(`ui-icons/${icon}.svg`), `${icon} SVGを利用してください`);
  }
});

test('作業プロフィールの管理と取込は設定画面に置く', () => {
  const sidebar = html.match(/<nav id="project-panel"[\s\S]*?<\/nav>/u)?.[0] ?? '';
  const displaySettings = html.match(/<section id="settings-page-display"[\s\S]*?(?=<section id="settings-page-structured-state")/u)?.[0] ?? '';
  assert.doesNotMatch(sidebar, /agent-profile-tools-details/u);
  assert.match(displaySettings, /id="agent-profile-tools-details"/u);
});

test('絵文字アイコンをボタン矩形の中央に配置し、選択済み文字も縦中央に揃える', () => {
  assert.ok(/#emoji-picker-open\s*\{[^}]*align-items:\s*center[^}]*justify-content:\s*center[^}]*padding:\s*0/su.test(styles));
  assert.ok(/select:not\(\[size\]\)\s*>\s*selectedcontent\s*\{[^}]*align-items:\s*center/su.test(styles));
});

test('会話パネルはsection共通の上余白を使わない', () => {
  assert.ok(/#conversation-panel\s*\{[^}]*margin-top:\s*0/su.test(styles));
});
