import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { localizeStaticDocument } from '../../src/electron/ui-localization.js';

const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
const englishStaticLabels = JSON.parse(await readFile(new URL('../../locales/electron-ui-static-en.json', import.meta.url), 'utf8'));
const projectUi = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const electronMain = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');

test('会話と設定の切替ボタンが表示状態に加えて制御対象panelを公開する', () => {
  const toggle = html.match(/<button\b(?=[^>]*\bid="settings-view-toggle")[^>]*>/u)?.[0] ?? '';
  const panel = html.match(/<div\b(?=[^>]*\bid="settings-panel")[^>]*>/u)?.[0] ?? '';
  assert.match(toggle, /aria-expanded="false"/u);
  assert.match(toggle, /aria-controls="settings-panel"/u,
    '切替状態を操作する要素から、表示対象の設定panelを参照可能にしてください');
  assert.match(panel, /\bhidden\b/u, '起動時はaria-expanded=falseと設定panelの非表示状態を一致させてください');
});

test('会話と設定の切替後に表示先の主要操作へキーボードfocusを移す', () => {
  const declaration = projectUi.match(/function setPrimaryView\(view\) \{[\s\S]*?\n\}/u)?.[0];
  assert.ok(declaration, '画面切替の状態遷移関数を定義してください');
  const createElement = (disabled = false) => ({ hidden: false, disabled, attributes: {}, textContent: '', focusCount: 0,
    focus() { this.focusCount += 1; } });
  const settingsPanel = createElement(true);
  const conversationPanel = createElement();
  const settingsSearch = createElement();
  const conversationRequest = createElement();
  const projectSessionSearch = createElement();
  const settingsViewToggle = { ...createElement(), setAttribute(name, value) { this.attributes[name] = value; } };
  const setPrimaryView = new Function('settingsPanel', 'conversationPanel', 'settingsSearch', 'conversationRequest',
    'projectSessionSearch', 'settingsViewToggle', 'translate', `${declaration}; return setPrimaryView;`)(settingsPanel,
    conversationPanel, settingsSearch, conversationRequest, projectSessionSearch, settingsViewToggle, (value) => value);

  setPrimaryView('settings');
  assert.equal(settingsPanel.hidden, false);
  assert.equal(conversationPanel.hidden, true);
  assert.equal(settingsViewToggle.attributes['aria-expanded'], 'true');
  assert.equal(settingsViewToggle.textContent, '会話へ戻る (Ctrl+,)');
  assert.equal(settingsSearch.focusCount, 1);
  assert.equal(conversationRequest.focusCount, 0);

  setPrimaryView('conversation');
  assert.equal(settingsPanel.hidden, true);
  assert.equal(conversationPanel.hidden, false);
  assert.equal(settingsViewToggle.attributes['aria-expanded'], 'false');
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
  assert.match(html, /<details id="agent-profile-tools-details" class="sidebar-secondary-tools">\s*<summary>作業プロフィール<\/summary>/u);
  const disclosure = html.match(/<details id="agent-profile-tools-details"[^>]*>([\s\S]*?)<\/details>/u)?.[1] ?? '';
  for (const control of ['agent-profile-manage-open', 'agent-profile-import-sillytavern', 'agent-profile-import-openwebui']) {
    assert.ok(disclosure.includes(`id="${control}"`), `${control}を同じ段階表示へまとめてください`);
  }
  assert.ok(html.indexOf('agent-profile-tools-details') < html.indexOf('recent-sessions-details')
    && html.indexOf('recent-sessions-details') < html.indexOf('id="project-list"'),
  '低頻度のプロフィール操作の後に、最近のSessionとProject一覧を配置してください');
  assert.ok(!/\bopen(?:\s|>)/u.test(html.match(/<details id="agent-profile-tools-details"[^>]*>/u)?.[0] ?? ''));
  const details = electronMain;
  const operation = details.indexOf("const profileManageButton = document.querySelector('#agent-profile-manage-open')");
  assert.ok(details.lastIndexOf("agentProfileToolsDetails.querySelector(':scope > summary')?.click()", operation) >= 0,
    'プロフィール操作smokeはdetailsを開いてから操作してください');
  const localeOperation = details.indexOf("const agentProfileImportButton = document.querySelector('#agent-profile-import-sillytavern')");
  assert.ok(details.lastIndexOf("agentProfileToolsDetails.querySelector(':scope > summary')?.click()", localeOperation) >= 0,
    'English locale smokeもdetailsを開いてから操作してください');
  assert.match(styles, /\.sidebar-secondary-tools\[open\]\s*\{[^}]*display:\s*grid;[^}]*gap:\s*0\.5rem/su);
});

test('画面テーマはProject navigationから表示設定へ属し、GUI smokeは設定画面を遷移して操作する', () => {
  const displaySettings = html.match(/<details id="display-settings-details">([\s\S]*?)<\/details>/u)?.[1] ?? '';
  assert.ok(displaySettings.includes('id="gui-theme-select"') && displaySettings.includes('id="gui-theme-status"'),
    '全体テーマを会話サイズ・動作と同じ表示設定へまとめてください');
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
    } }), querySelectorAll: () => [navigation, workArea] };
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
