import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { localizeStaticDocument } from '../../src/electron/ui-localization.js';

const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
const englishStaticLabels = JSON.parse(await readFile(new URL('../../locales/electron-ui-static-en.json', import.meta.url), 'utf8'));
const projectUi = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const electronMain = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');

test('初期表示は生成画面で、設定画面には生成へ戻る閉じる操作を持つ', () => {
  const toggle = html.match(/<button\b(?=[^>]*\bid="settings-view-toggle")[^>]*>/u)?.[0] ?? '';
  const panel = html.match(/<div\b(?=[^>]*\bid="settings-panel")[^>]*>/u)?.[0] ?? '';
  const close = html.match(/<button\b(?=[^>]*\bid="settings-close")[^>]*>/u)?.[0] ?? '';
  const sidebar = html.match(/<nav\b(?=[^>]*\bid="project-sidebar")[^>]*>/u)?.[0] ?? '';
  const conversation = html.match(/<section\b(?=[^>]*\bid="conversation-panel")[^>]*>/u)?.[0] ?? '';
  assert.match(toggle, /aria-expanded="false"/u);
  assert.match(toggle, /aria-label="設定を開く"/u);
  assert.match(toggle, /aria-controls="settings-panel"/u,
    '設定を開く操作から設定画面を参照可能にしてください');
  assert.match(close, /aria-label="生成画面に戻る"/u, '設定画面に閉じる操作を置いてください');
  assert.match(close, /class="[^"]*icon-button/u, '閉じる操作をアイコンボタンとして表示してください');
  assert.match(close, /\bhidden\b/u, '生成画面では閉じる操作を隠してください');
  assert.match(panel, /\bhidden\b/u, '起動時はaria-expanded=falseと設定panelの非表示状態を一致させてください');
  assert.doesNotMatch(sidebar, /\bhidden\b/u, '生成画面の初期表示ではプロジェクト欄を表示してください');
  assert.doesNotMatch(conversation, /\bhidden\b/u, '生成画面の初期表示では会話欄を表示してください');
  assert.match(styles, /#project-sidebar\[hidden\][\s\S]{0,90}display:\s*none\s*!important/u,
    'CSSでhidden状態が上書きされても設定中のプロジェクト欄を確実に隠してください');
  assert.match(styles, /\[hidden\]\s*\{\s*display:\s*none\s*!important/u,
    'hidden属性を持つボタンやpanelも常にレイアウトから除外してください');
  assert.match(projectUi, /settingsViewToggle\.addEventListener\('click',\s*\(\)\s*=>\s*setPrimaryView\('settings'\)\)/u,
    '生成画面の設定ボタンは設定画面を開く操作に固定してください');
  assert.match(projectUi, /settingsClose\.addEventListener\('click',\s*\(\)\s*=>\s*setPrimaryView\('conversation'\)\)/u,
    '設定画面の閉じるアイコンで生成画面へ戻してください');
});

test('プロジェクトと会話はsecondary-viewに属し、settings-panelとprimary-view直下で並ぶ', () => {
  const primaryOpen = html.match(/<div id="primary-view"[^>]*>/u)?.[0] ?? '';
  const primaryStart = html.indexOf(primaryOpen) + primaryOpen.length;
  const settingsStart = html.indexOf('<div id="settings-panel"', primaryStart);
  const primaryChildren = html.slice(primaryStart, settingsStart);
  const secondaryStart = html.indexOf('<div id="secondary-view"', primaryStart);
  const conversationStart = html.indexOf('<section id="conversation-panel"', secondaryStart);
  const conversationHeaderStart = html.indexOf('<header>', conversationStart);
  const conversationHeaderEnd = html.indexOf('</header>', conversationHeaderStart) + '</header>'.length;
  assert.match(primaryChildren, /^\s*<div id="secondary-view"/u,
    'secondary-viewとsettings-panelをprimary-viewの同じ階層に置いてください');
  assert.match(primaryChildren, /<nav id="project-sidebar"[\s\S]*?<section id="conversation-panel"/u,
    'プロジェクト欄と会話欄をsecondary-viewの子にしてください');
  assert.ok(conversationHeaderStart > conversationStart && conversationHeaderEnd > conversationHeaderStart
    && html.slice(conversationHeaderStart, conversationHeaderEnd).includes('id="settings-view-toggle"'),
    '設定ボタンをconversation-panel内のheaderへ移してください');
  assert.equal(html.indexOf('<header>'), conversationHeaderStart,
    '生成画面headerをconversation-panelの外へ残さないでください');
});

test('会話と設定の切替後に表示先の主要操作へキーボードfocusを移す', () => {
  const declaration = projectUi.match(/function setPrimaryView\(view\) \{[\s\S]*?\n\}/u)?.[0];
  assert.ok(declaration, '画面切替の状態遷移関数を定義してください');
  const createElement = (disabled = false) => ({ hidden: false, disabled, attributes: {}, textContent: '', focusCount: 0,
    focus() { this.focusCount += 1; } });
  const settingsPanel = createElement(true);
  const secondaryView = createElement();
  const conversationPanel = createElement();
  const settingsSearch = createElement();
  const conversationRequest = createElement();
  const projectSessionSearch = createElement();
  const projectSidebar = createElement();
  const workspace = { classList: { toggle(name, value) { this[name] = value; } } };
  const document = { querySelector: () => workspace };
  const settingsViewToggle = { ...createElement(), setAttribute(name, value) { this.attributes[name] = value; } };
  const settingsClose = createElement(true);
  let latestRefreshCount = 0;
  let usageClearCount = 0;
  const conversationLatestAction = { refresh: () => { latestRefreshCount += 1; } };
  const lastInputUsageBySession = { clear: () => { usageClearCount += 1; } };
  const setPrimaryView = new Function('document', 'settingsPanel', 'secondaryView', 'conversationPanel', 'projectSidebar', 'settingsSearch', 'conversationRequest',
    'projectSessionSearch', 'settingsViewToggle', 'settingsClose', 'conversationLatestAction', 'translate', 'lastInputUsageBySession', 'renderInputUsage', 'workspacePanels',
    `${declaration}; return setPrimaryView;`)(document, settingsPanel,
    secondaryView, conversationPanel, projectSidebar, settingsSearch, conversationRequest, projectSessionSearch, settingsViewToggle, settingsClose,
    conversationLatestAction, (value) => value, lastInputUsageBySession, () => {}, { revealSidebar() {} });

  setPrimaryView('settings');
  assert.equal(settingsPanel.hidden, false);
  assert.equal(secondaryView.hidden, true, '設定画面ではsecondary-view全体を隠してください');
  assert.equal(conversationPanel.hidden, true);
  assert.equal(projectSidebar.hidden, true, '設定表示中はProject/Session欄を隠してください');
  assert.equal(workspace.classList['settings-open'], true, '設定panelを全幅表示へ切り替えてください');
  assert.equal(settingsViewToggle.attributes['aria-expanded'], 'true');
  assert.equal(settingsViewToggle.hidden, true, '設定ボタンは生成画面にだけ表示してください');
  assert.equal(settingsClose.hidden, false, '設定中は閉じるアイコンを表示してください');
  assert.equal(settingsSearch.focusCount, 1);
  assert.equal(conversationRequest.focusCount, 0);

  setPrimaryView('conversation');
  assert.equal(usageClearCount, 1);
  assert.equal(latestRefreshCount, 2, '画面切替時に末尾操作の表示状態を更新してください');
  assert.equal(settingsPanel.hidden, true);
  assert.equal(secondaryView.hidden, false);
  assert.equal(conversationPanel.hidden, false);
  assert.equal(projectSidebar.hidden, false);
  assert.equal(workspace.classList['settings-open'], false);
  assert.equal(settingsViewToggle.attributes['aria-expanded'], 'false');
  assert.equal(settingsViewToggle.hidden, false);
  assert.equal(settingsClose.hidden, true);
  assert.equal(conversationRequest.focusCount, 1);

  conversationRequest.disabled = true;
  setPrimaryView('settings');
  setPrimaryView('conversation');
  assert.equal(projectSessionSearch.focusCount, 1, 'Workflow中は利用できるSession検索へfocusしてください');
});

test('可視GUI smokeは切替操作後のfocusを実DOMで確認して合否へ反映する', () => {
  assert.ok(electronMain.includes('viewTransitionFocus') && electronMain.includes('settingsSearch'),
    '設定panelへ切り替えた後の実activeElementを記録してください');
  assert.ok(electronMain.includes('viewTransitionFocusValid'),
    '設定・会話それぞれのfocus先を検査結果へ集約してください');
  assert.ok(electronMain.includes('viewTransitionFocusValid') && electronMain.includes('viewControlRelationshipValid'),
    'focus遷移が失敗したとき可視GUI smoke全体を失敗させてください');
});

test('Project／Session選択領域を名前付きnavigation landmarkとして公開する', () => {
  const navigation = html.match(/<nav\b(?=[^>]*\bid="project-sidebar")[^>]*>/u)?.[0] ?? '';
  assert.match(navigation, /aria-label="プロジェクトとセッション"/u,
    '主なProject／Session移動領域を補足landmarkではなく名前付きnavigation landmarkとして公開してください');
  assert.doesNotMatch(html, /<aside\b(?=[^>]*\bid="project-sidebar")/u,
    'Project／Sessionの主要移動領域をcomplementary landmarkにしないでください');
  assert.equal(englishStaticLabels['プロジェクトとセッション'], 'Projects and sessions',
    'English localeでもnavigation landmarkを区別できる名前を表示してください');
});

test('低頻度のプロフィール管理・取込操作を閉じたnavigation disclosureへまとめる', async () => {
  assert.match(html, /<details id="agent-profile-tools-details" class="settings-profile-tools ui-disclosure">\s*<summary class="ui-disclosure-trigger">作業プロフィール<\/summary>/u);
  const disclosure = html.match(/<details id="agent-profile-tools-details"[^>]*>([\s\S]*?)<\/details>/u)?.[1] ?? '';
  for (const control of ['agent-profile-manage-open', 'agent-profile-import-sillytavern', 'agent-profile-import-openwebui']) {
    assert.ok(disclosure.includes(`id="${control}"`), `${control}を同じ段階表示へまとめてください`);
  }
  const sidebar = html.match(/<nav id="project-sidebar"[\s\S]*?<\/nav>/u)?.[0] ?? '';
  assert.doesNotMatch(sidebar, /agent-profile-tools-details/u, 'プロフィール管理をプロジェクト欄から設定画面へ移してください');
  const displaySettings = html.match(/<section id="settings-page-display"[\s\S]*?<\/section>/u)?.[0] ?? '';
  assert.ok(displaySettings.includes('agent-profile-tools-details'), '作業プロフィールを表示設定画面内に配置してください');
  assert.ok(!/\bopen(?:\s|>)/u.test(html.match(/<details id="agent-profile-tools-details"[^>]*>/u)?.[0] ?? ''));
  const details = electronMain;
  const operation = details.indexOf("const profileManageButton = document.querySelector('#agent-profile-manage-open')");
  assert.ok(details.lastIndexOf("agentProfileToolsDetails.querySelector(':scope > summary')?.click()", operation) >= 0,
    'プロフィール操作smokeはdetailsを開いてから操作してください');
  const localeOperation = details.indexOf("const agentProfileImportButton = document.querySelector('#agent-profile-import-sillytavern')");
  assert.ok(details.lastIndexOf("agentProfileToolsDetails.querySelector(':scope > summary')?.click()", localeOperation) >= 0,
    'English locale smokeもdetailsを開いてから操作してください');
  assert.match(styles, /\.settings-profile-tools\[open\]\s*\{[^}]*display:\s*grid;[^}]*gap:\s*0\.5rem/su);
});

test('画面テーマはProject navigationから表示設定へ属し、GUI smokeは設定画面を遷移して操作する', () => {
  const displaySettings = html.match(/<details id="display-settings-details"[^>]*>([\s\S]*?)<\/details>/u)?.[1] ?? '';
  assert.ok(displaySettings.includes('id="gui-theme-select"') && displaySettings.includes('id="project-status"') === false,
    '全体テーマを表示設定へまとめ、操作通知は設定内に置かないでください');
  const sidebar = html.match(/<nav id="project-sidebar"[\s\S]*?<\/nav>/u)?.[0] ?? '';
  assert.doesNotMatch(sidebar, /id="gui-theme-select"|id="gui-theme-status"/u,
    'Project/Session navigationへ無関係な全体表示設定を置かないでください');
  const themeOperation = electronMain.slice(electronMain.indexOf('const rendererResult = await'), electronMain.indexOf("reportGuiSmokeStage('画面初期化')"));
  assert.match(themeOperation, /settings-view-toggle[\s\S]{0,160}\.click\(\)/u,
    'GUI smokeで設定画面へ実際に切り替えてから表示項目を操作してください');
  assert.match(themeOperation, /display-settings-details[\s\S]{0,240}querySelector\(':scope > summary'\)\.click\(\)/u,
    'GUI smokeで表示設定のsummaryを操作してからテーマと表示を変更してください');
});

test('English localeでnavigation landmarkとskip linkのaccessible nameを翻訳する', () => {
  const attributes = new Map([['aria-label', 'プロジェクトとセッション']]);
  const workAreaAttributes = new Map([['aria-label', '主作業領域']]);
  const navigation = { hasAttribute: (name) => attributes.has(name), getAttribute: (name) => attributes.get(name),
    setAttribute: (name, value) => attributes.set(name, value) };
  const workArea = { hasAttribute: (name) => workAreaAttributes.has(name),
    getAttribute: (name) => workAreaAttributes.get(name), setAttribute: (name, value) => workAreaAttributes.set(name, value) };
  const skipLinkText = { data: '主作業領域へ移動' };
  let textVisited = false;
  const document = { documentElement: { lang: 'ja' }, body: {}, title: 'Ataraxia',
    createTreeWalker: () => ({ nextNode: () => {
      if (textVisited) return null;
      textVisited = true;
      return skipLinkText;
    } }), querySelectorAll: (selector) => selector === '[data-i18n]' ? [] : [navigation, workArea] };
  localizeStaticDocument(document, 'en', {}, {}, englishStaticLabels);
  assert.equal(document.documentElement.lang, 'en');
  assert.equal(attributes.get('aria-label'), 'Projects and sessions');
  assert.equal(workAreaAttributes.get('aria-label'), 'Main work area');
  assert.equal(skipLinkText.data, 'Skip to main work area');
});

test('キーボード利用者はTabの先頭から現在のprimary viewへ移動できる', () => {
  const skipLink = html.match(/<a\b(?=[^>]*\bid="skip-navigation-link")[^>]*>/u)?.[0] ?? '';
  const primaryView = html.match(/<div\b(?=[^>]*\bid="primary-view")[^>]*>/u)?.[0] ?? '';
  assert.match(skipLink, /href="#primary-view"/u);
  assert.ok(html.indexOf(skipLink) < html.indexOf('<header>'), 'skip linkをheaderと主navigationより前に配置してください');
  assert.match(primaryView, /role="region"\s+aria-label="主作業領域"\s+tabindex="-1"/u,
    'fragment移動先を名前付き作業領域として公開し、focus可能にしてください');
  assert.match(styles, /\.skip-navigation-link\s*\{[^}]*min-height:\s*2\.75rem;[^}]*\}/su,
    '表示時のskip linkに最低44 CSS pxの操作領域を与えてください');
  assert.match(styles, /\.skip-navigation-link:not\(:focus-visible\)\s*\{[^}]*clip-path:\s*inset\(50%\)[^}]*\}/su,
    '未focus時は視覚的に隠し、Tab focus時に表示してください');
});
