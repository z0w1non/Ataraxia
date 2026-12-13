import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [html, ui, styles, main, preload, projectIpc] = await Promise.all([
  readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/preload.cjs', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/project-ipc.js', import.meta.url), 'utf8'),
]);

test('設定表示はプロジェクト欄を隠し、WPF風の同列設定ナビを持つ', () => {
  assert.match(ui, /projectSidebar\.hidden\s*=\s*settingsVisible/u);
  assert.match(html, /id="settings-navigation"[^>]*role="tablist"/u);
  for (const id of ['display', 'model-connection', 'generation', 'mcp', 'command-policy', 'openapi', 'web-search']) {
    assert.match(html, new RegExp(`data-settings-page="${id}"`, 'u'));
  }
  assert.match(html, /id="settings-tab-generation"[^>]*aria-controls="settings-page-generation"/u);
  assert.match(html, /id="settings-page-generation"[^>]*role="tabpanel"[^>]*data-settings-content="generation"/u,
    '生成設定をモデル接続と独立したtabpanelにしてください');
  assert.doesNotMatch(html.match(/<section id="settings-page-model-connection"[\s\S]*?<\/section>/u)?.[0] ?? '',
    /id="model-parameter-editor"/u, '生成parameterをモデル接続panelへ混在させないでください');
  assert.match(html, /id="model-parameter-stop"[^>]*form="model-settings-form"/u,
    '生成値の保存を共有model settings formへ関連付けてください');
  assert.match(styles, /#settings-navigation/u);
  assert.ok(html.indexOf('id="settings-search-area"') < html.indexOf('data-settings-content="display"'),
    '検索欄はページ切替対象の外で上部に固定してください');
  assert.doesNotMatch(html, /<label for="settings-search">/u, '検索入力へ重複ラベルを付けないでください');
  assert.doesNotMatch(html, /id="app-title"|id="app-description"/u);
  const tabIcons = ['dialog-text', 'settings', 'side-chat', 'run-task', 'menu', 'checkbox-checked', 'import', 'search'];
  const tabs = [...html.matchAll(/<button id="settings-tab-[^"]+"[^>]*>/gu)].map(([tag]) => tag);
  assert.equal(tabs.length, tabIcons.length, '設定タブの一覧を維持してください');
  for (const [index, icon] of tabIcons.entries()) assert.match(tabs[index], new RegExp(`data-icon="${icon}"`, 'u'));
  assert.match(styles, /#settings-navigation \[role="tab"\]\[data-icon\]::before\s*\{[^}]*background-color:\s*currentColor;[^}]*mask-size:\s*contain;/u,
    '設定タブのアイコンを共有SVGスタイルで描画してください');
  for (const icon of tabIcons) assert.match(styles, new RegExp(`settings-navigation \\[role="tab"\\]\\[data-icon="${icon}"\\]::before[^}]*ui-icons/${icon}\\.svg`, 'u'));
});

test('設定検索と状態表示の領域は背景を透過する', () => {
  assert.equal(/#settings-search-area\s*\{[^}]*background:\s*transparent;/su.test(styles), true,
    '設定検索領域の面を透過する');
  assert.equal(/\.search-input:has\(>\s*input#settings-search\)\s*\{[^}]*background:\s*transparent;/su.test(styles), true,
    '設定検索入力の外枠だけ背景を透過する');
  assert.equal(/#settings-search-status,\s*#model-settings-status,\s*#application-config-status\s*\{[^}]*background:\s*transparent;/su.test(styles), true,
    '設定の検索・モデル・全設定状態表示を透過する');
});

test('ショートカットはローカライズされたHelpメニューからモーダル表示する', () => {
  assert.match(html, /id="keyboard-shortcuts-dialog"/u);
  assert.match(preload, /onMenuKeyboardShortcuts/u);
  assert.match(main, /setApplicationMenu/u);
  assert.match(main, /Help|ヘルプ/u);
});

test('新規プロジェクトはアイコン起点の名前入力ダイアログで作成する', () => {
  assert.match(html, /<button[^>]*id="project-create-open"[^>]*>[\s\S]*?新しいプロジェクト[\s\S]*?<\/button>/u);
  assert.match(html, /id="project-create-open"[^>]*data-icon="new-project"/u);
  assert.match(html, /id="project-create-dialog"/u);
  assert.match(ui, /projectCreateDialog\.showModal\(\)/u);
  assert.doesNotMatch(ui, /projectStatus\.textContent\s*=\s*translate\('プロジェクトを作成しました。'\)/u);
});

test('Core workflow設定は全体設定に保存し、プロジェクト右クリックメニューに操作を置く', () => {
  assert.match(html, /id="core-workflow-enabled"/u);
  assert.match(main, /coreWorkflowPreference:\s*\{/u);
  assert.match(projectIpc, /ataraxia:ui:core-workflow:get/u);
  assert.match(projectIpc, /ataraxia:ui:core-workflow:set/u);
  assert.match(ui, /item\.addEventListener\('contextmenu'/u);
  assert.match(ui, /projectActionsMenu\.append\(createSessionButton\)/u);
  assert.match(ui, /projectActionsMenu\.append\(renameButton\)/u);
  assert.doesNotMatch(ui, /setCoreWorkflowEnabled\(name,/u);
});

test('検索構文の説明は検索入力欄の自前tooltipになる', () => {
  assert.match(html, /id="project-session-search"[^>]*data-tooltip="語句はすべて一致します/u);
  assert.doesNotMatch(html, /session-search-syntax-trigger|session-search-syntax-help|session-search-syntax-details/u);
});
