import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initializeTooltipLayer } from '../../src/electron/tooltip-layer.js';

const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
const renderer = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const tooltipLayerSource = await readFile(new URL('../../src/electron/tooltip-layer.js', import.meta.url), 'utf8');
const localizationSource = await readFile(new URL('../../src/electron/ui-localization.js', import.meta.url), 'utf8');

test('ヘルプツールチップはスクロール領域の外にある最上位レイヤーで表示する', () => {
  assert.ok(/id="tooltip-layer"/u.test(html));
  assert.doesNotMatch(html, /session-search-syntax-trigger/u);
  assert.match(html, /id="project-session-search"[^>]*data-tooltip=/u);
  assert.ok(/#tooltip-layer\s*\{[^}]*position:\s*fixed/su.test(styles));
  assert.ok(/#tooltip-layer\s*\{[^}]*z-index:\s*\d+/su.test(styles));
  assert.ok(/initializeTooltipLayer\(document, window\)/u.test(renderer));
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
  for (const id of ['workflow-status', 'temporary-chat-open', 'conversation-entries', 'conversation-form', 'session-summary-dialog']) {
    assert.ok(group.includes(`id="${id}"`), `${id}を同じグループへ入れてください`);
  }
  assert.ok(/selectedSession\s*=\s*undefined;[\s\S]{0,220}conversationSessionControls\.hidden\s*=\s*true/u.test(renderer));
  assert.ok(/selectedSession\s*=\s*\{\s*projectName,[\s\S]{0,160}conversationSessionControls\.hidden\s*=\s*false/u.test(renderer));
});

test('HTML title属性を使わず、自前のツールチップを遅延なしで表示する', () => {
  assert.doesNotMatch(html, /\btitle\s*=/u);
  assert.match(html, /data-tooltip="GGUFモデルファイルを選択"/u);
  assert.match(localizationSource, /data-tooltip/u);
  assert.match(tooltipLayerSource, /pointerover/u);
  assert.match(tooltipLayerSource, /sharedTooltipContent\.textContent\s*=\s*content/u);
  assert.doesNotMatch(tooltipLayerSource, /setTimeout\(/u);
});

test('検索の余分なラベルを外し、生成設定へCore設定を置き、新規作成行全体を押せるようにする', () => {
  assert.doesNotMatch(html, /<label[^>]*>セッションを検索<\/label>|語句を入力してセッションを検索します/u);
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
  assert.match(close, /data-icon="dialog-close"/u);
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
    setAttribute() {}, removeAttribute() {}, contains: () => false,
    closest: (selector) => selector.includes('[data-tooltip]') ? trigger : null,
    getBoundingClientRect: () => ({ left: 700, right: 720, top: 180 }) };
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
  assert.equal(sharedTooltip.style.top, '190px');
  windowListeners.get('scroll')();
  assert.equal(sharedTooltip.style.left, '450px', 'スクロール時もマウスの初期位置を保ってください');
  assert.ok(!documentListeners.has('pointermove'), 'マウス移動で位置を更新しないでください');
  documentListeners.get('pointerout')({ target: trigger, relatedTarget: null });
  assert.equal(sharedTooltip.hidden, true);
  documentListeners.get('pointerover')({ target: trigger, clientX: 80, clientY: 80 });
  assert.equal(sharedTooltip.style.left, '90px');
  assert.equal(sharedTooltip.style.top, '90px');
  assert.equal(sharedTooltipContent.textContent, 'syntax help');
  assert.ok(windowListeners.has('scroll'), 'キーボード起動tooltipの画面内配置を維持してください');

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

test('設定、モデルファイル選択、一覧更新の操作は既存SVGを使うアイコンボタンにする', () => {
  for (const [id, icon] of [['settings-view-toggle', 'settings'], ['koboldcpp-model-file-select', 'dialog-file'],
    ['koboldcpp-transcription-model-select', 'dialog-file'], ['koboldcpp-embedding-model-select', 'dialog-file'],
    ['koboldcpp-models-refresh', 'refresh-models'], ['workspace-reference-pick', 'attach-file'],
    ['model-parameter-preset-import', 'import'], ['agent-profile-import-sillytavern', 'import'],
    ['agent-profile-import-openwebui', 'import']]) {
    const tag = html.match(new RegExp(`<button\\b(?=[^>]*\\bid="${id}")[^>]*>`, 'u'))?.[0] ?? '';
    assert.match(tag, /class="[^"]*icon-button/u, `${id}をアイコンボタンにしてください`);
    assert.match(tag, new RegExp(`data-icon="${icon}"`, 'u'), `${id}に既存SVGを割り当ててください`);
    assert.match(tag, /aria-label="[^"]+"/u, `${id}にアクセシブルな名前を付けてください`);
    assert.match(tag, /data-tooltip="[^"]+"/u, `${id}の説明を自前ツールチップで示してください`);
  }
  assert.ok(/\[data-icon="settings"\][^}]*mask/u.test(styles));
  assert.ok(/\[data-icon="dialog-file"\][^}]*mask/u.test(styles));
  assert.ok(/\[data-icon="refresh-models"\][^}]*mask/u.test(styles));
  assert.ok(/\[data-icon="attach-file"\][^}]*mask/u.test(styles));
  assert.ok(/\[data-icon="import"\][^}]*mask/u.test(styles));
});

test('既存SVGに対応するプロジェクト操作へアイコンを適用する', () => {
  assert.match(renderer, /renameButton\.dataset\.icon\s*=\s*'rename-project'/u);
  assert.match(renderer, /createSessionButton\.dataset\.icon\s*=\s*'new-session'/u);
  assert.match(renderer, /deleteProjectButton\.dataset\.icon\s*=\s*'trash'/u);
  for (const icon of ['rename-project', 'new-session', 'trash']) {
    assert.match(styles, new RegExp(`button\\[data-icon="${icon}"\\]::before[^}]*${icon}\\.svg`, 'u'));
  }
});

test('メディア操作とコードコピーに用途の合う既存SVGを使う', () => {
  for (const [id, icon] of [['media-caption-run', 'image-caption'], ['media-transcription-run', 'audio-transcribe'],
    ['media-microphone-start', 'microphone'], ['media-microphone-stop', 'stop'], ['media-microphone-transcribe', 'audio-transcribe']]) {
    const tag = html.match(new RegExp(`<button\\b(?=[^>]*\\bid="${id}")[^>]*>`, 'u'))?.[0] ?? '';
    assert.match(tag, new RegExp(`data-icon="${icon}"`, 'u'));
    assert.match(tag, /button-with-icon/u);
  }
  assert.match(renderer, /button\.dataset\.icon\s*=\s*'copy'/u);
  for (const icon of ['copy', 'image-caption', 'audio-transcribe', 'microphone', 'stop']) {
    assert.ok(styles.includes(`ui-icons/${icon}.svg`), `${icon} SVGを利用してください`);
  }
});

test('作業プロフィールの管理と取込は設定画面に置く', () => {
  const sidebar = html.match(/<nav id="project-sidebar"[\s\S]*?<\/nav>/u)?.[0] ?? '';
  const displaySettings = html.match(/<section id="settings-page-display"[\s\S]*?<\/section>/u)?.[0] ?? '';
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
