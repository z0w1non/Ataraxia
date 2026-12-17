import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { inspectSettingsDrawers } from '../../src/electron/gui-smoke-settings-drawers.js';

const [html, ui, styles, main, preload, projectIpc] = await Promise.all([
  readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/preload.cjs', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/project-ipc.js', import.meta.url), 'utf8'),
]);

test('設定タブ検査は各ページの選択と検索欄を確認して表示設定へ戻す', async () => {
  for (const hideSearch of [false, true]) {
    const ids = ['display', 'application', 'model-connection', 'generation', 'mcp', 'command-policy', 'openapi', 'web-search'];
    let active = 'display';
    const tabs = ids.map((id) => ({
      dataset: { settingsPage: id },
      click: () => { active = id; },
      getAttribute: () => String(active === id),
    }));
    const rects = (visible) => ({ length: visible ? 1 : 0 });
    const document = {
      querySelectorAll: () => tabs,
      querySelector: (selector) => {
        if (selector === '#settings-tab-display') return tabs[0];
        if (selector === '#settings-search') return { getClientRects: () => rects(!hideSearch || active !== 'mcp') };
        if (selector === '#model-parameter-editor') return { getClientRects: () => rects(active === 'generation') };
        if (selector === '#koboldcpp-model-file-selection') return { getClientRects: () => rects(active === 'model-connection') };
        const id = selector.match(/data-settings-content="([^"]+)"/u)?.[1];
        return { getClientRects: () => rects(active === id) };
      },
    };
    const result = await runInNewContext('(' + inspectSettingsDrawers.toString() + ')()', {
      document, setTimeout, clearTimeout, requestAnimationFrame: setImmediate, cancelAnimationFrame: clearImmediate,
    });
    assert.equal(result.settingsDrawerStates.length, ids.length);
    assert.equal(result.settingsDrawersOperated, !hideSearch);
    assert.equal(active, 'display');
  }
});

test('設定表示はプロジェクト欄を隠し、WPF風の同列設定ナビを持つ', () => {
  assert.match(ui, /projectSidebar\.hidden\s*=\s*settingsVisible/u);
  assert.match(html, /<nav id="settings-navigation" aria-label="設定項目">\s*<div id="settings-tab-list" role="tablist"[^>]*aria-orientation="vertical">/u,
    '設定drawerはnavigation landmarkの中にtablistを置き、二つの意味を保ってください');
  for (const id of ['display', 'application', 'model-connection', 'generation', 'mcp', 'command-policy', 'openapi', 'web-search']) {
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

test('GUI smokeはアプリケーションを含むすべての設定タブを操作確認する', () => {
  const probe = inspectSettingsDrawers.toString();
  assert.ok(probe.includes("const settingsTabs = [...document.querySelectorAll('#settings-navigation [role=\"tab\"]')];"),
    '実際の設定タブ一覧を使って切替確認してください');
  assert.ok(probe.includes('settingsDrawerStates.length === settingsTabs.length'),
    'タブ数を固定値にせず、追加されたタブも含めてすべて確認してください');
  assert.match(main, /inspectSettingsDrawers\.toString\(\)/u);
  assert.match(html, /data-settings-page="application"/u,
    '全設定GUIを持つアプリケーション設定drawerも操作確認の対象です');
  assert.match(main, /coreWorkflowSettingUpdated:\s*toggleResult\.changed\s*&&\s*persistedAppConfig\.core_workflow_enabled\s*===\s*false/u,
    'global Core workflow preference must be checked in persisted application configuration');
});

test('設定検索は固定表示を保ち、下の設定内容を隠す不透明な面を持つ', () => {
  assert.equal(/#settings-search-area\s*\{[^}]*background:\s*var\(--surface,/su.test(styles), true,
    '固定検索領域の背後に下の設定内容が透けない面を描画する');
  assert.equal(/#settings-search-area\s*\{[^}]*position:\s*sticky;[^}]*top:\s*0;[^}]*z-index:\s*\d+/su.test(styles), true,
    '設定をスクロールしても検索領域を上部に固定する');
  assert.equal(/\.search-input:has\(>\s*input\.ui-input#settings-search\)\s*\{[^}]*background:\s*transparent;/su.test(styles), true,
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

test('Core workflowの有効状態は日本語・英語で機能を明示する', async () => {
  const repositoryRoot = new URL('../..', import.meta.url);
  const [jaText, enText] = await Promise.all([
    readFile(new URL('locales/ja.json', repositoryRoot), 'utf8'),
    readFile(new URL('locales/en.json', repositoryRoot), 'utf8'),
  ]);
  const ja = JSON.parse(jaText.charCodeAt(0) === 0xfeff ? jaText.slice(1) : jaText);
  const en = JSON.parse(enText.charCodeAt(0) === 0xfeff ? enText.slice(1) : enText);
  assert.equal(ja.gui_core_workflow, 'Coreワークフローを有効にする');
  assert.equal(en.gui_core_workflow, 'Enable Core workflow');
  assert.match(html, /id="core-workflow-enabled"[^>]*aria-label="Coreワークフローを有効にする"/u);
});

test('設定タブは共通の丸みを使い、hover状態は完成色で200ms以上遷移する', () => {
  assert.match(html, /<button id="settings-tab-[^"]+"[^>]*class="ui-button"/u,
    '各設定タブを共通buttonテンプレートへ接続してください');
  assert.match(styles, /button\.ui-button\s*\{[^}]*border-radius:\s*var\(--control-radius\)/su,
    '選択中を含む設定タブの角丸を共通コントロールへ委ねてください');
  assert.match(styles, /#settings-navigation \[role="tab"\]\s*\{[^}]*transition:[^;]*(?:2[0-9]{2}|[3-9][0-9]{2})ms/su,
    '設定タブの状態遷移は200ms以上にしてください');
  assert.match(styles, /#settings-navigation \[role="tab"\]:hover:not\(\[aria-selected="true"\]\)\s*\{[^}]*background:\s*var\(--icon-hover,/su,
    '非選択タブhoverは半透明overlayを重ねず完成色を使ってください');
  assert.match(styles, /#settings-navigation \[role="tab"\]\[aria-selected="true"\]\s*\{[^}]*background:\s*var\(--accent,/su,
    '選択状態はhoverより優先しaccent色を維持してください');
});

test('検索構文の説明は検索入力欄の自前tooltipになる', () => {
  assert.match(html, /id="project-session-search"[^>]*data-tooltip='複数の語はすべて一致します/u);
  assert.doesNotMatch(html, /session-search-syntax-trigger|session-search-syntax-help|session-search-syntax-details/u);
});
