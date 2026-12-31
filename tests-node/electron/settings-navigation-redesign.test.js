import { projectMenuGroups } from '../../src/electron/react-project-menu.js';
import { settingsSubpages, resolveSettingsSubpage } from '../../src/electron/settings-subpages.js';
import { connectLocalRuntimeSettings } from '../../src/electron/local-runtime-settings.js';
import { renderLocalBackendAction } from '../../src/electron/local-backend-action.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { inspectSettingsDrawers, assessSettingsDrawerStates } from '../../src/electron/gui-smoke-settings-drawers.js';
import { inspectGuiViewTransitions } from '../../src/electron/gui-smoke-view-transitions.js';

const [html, ui, styles, main, preload, projectIpc] = await Promise.all([
  readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/preload.cjs', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/project-ipc.js', import.meta.url), 'utf8'),
]);

test('起動管理は開始中の取消と停止失敗後の再操作を共通表示する', () => {
  const toggle = { dataset: {}, setAttribute(key, value) { this[key] = value; } };
  const indicator = { dataset: {} }, statusText = {};
  const render = state => renderLocalBackendAction({ toggle, indicator, statusText },
    { state, message: state, startLabel: '起動', stopLabel: '停止' });
  assert.equal(render('disconnected'), 'start');
  assert.equal(toggle['aria-label'], '起動');
  for (const state of ['starting', 'connected', 'stop_unconfirmed']) {
    assert.equal(render(state), 'stop');
    assert.equal(toggle['aria-label'], '停止');
    assert.equal(indicator.dataset.state, state);
    assert.equal(statusText.textContent, state);
  }
  render('stopping');
  assert.equal(toggle.disabled, true);
  render('disconnected');
  assert.equal(toggle.disabled, false);
  assert.match(ui, /\['running', 'starting', 'stop_unconfirmed'\]\.includes\(llamaState\)/u);
  assert.ok(html.includes('data-config-path="llama_cpp.startup_parameters"'));
  assert.ok(html.includes('id="llama-cpp-inspect"'));
});

test('実行環境の表示は接続から独立し起動可否だけが連動する', () => {
  const panels = ['koboldcpp', 'llama-cpp'].map(localRuntimeBackend => ({ dataset: { localRuntimeBackend } }));
  const status = {}, selector = { id: 'local-runtime-backend' };
  let change;
  const buttons = { '#koboldcpp-toggle': { dataset: { icon: 'kobold-start' } },
    '#llama-cpp-toggle': { dataset: { icon: 'kobold-start' } } };
  const settings = connectLocalRuntimeSettings({ addEventListener(_event, listener) { change = () => listener({ target: selector }); }, querySelector: id => ({
    ...buttons, '#local-runtime-backend': selector, '#local-runtime-active': status,
  })[id], querySelectorAll: () => panels });
  settings.synchronize({ local_backend: 'unconfigured' });
  assert.deepEqual(panels.map(panel => panel.hidden), [true, false]);
  assert.equal(settings.canStart('llama-cpp'), false);
  settings.synchronize({ local_backend: 'llama-cpp', protocol: 'openai-chat-completions' });
  assert.deepEqual(panels.map(panel => panel.hidden), [true, false]);
  settings.reveal({ closest: () => panels[0] });
  settings.synchronize({ local_backend: 'koboldcpp', protocol: 'koboldcpp' });
  assert.deepEqual(panels.map(panel => panel.hidden), [false, true]);
  assert.equal(buttons['#llama-cpp-toggle'].disabled, true);
  settings.synchronize({ local_backend: 'llama-cpp', protocol: 'openai-chat-completions', token_count_request_format: 'llama-cpp' });
  assert.deepEqual(panels.map(panel => panel.hidden), [false, true]);
  assert.equal(buttons['#koboldcpp-toggle'].disabled, true);
  assert.equal(buttons['#llama-cpp-toggle'].disabled, false);
  selector.value = 'llama-cpp';
  change();
  assert.deepEqual(panels.map(panel => panel.hidden), [true, false]);
  assert.equal(settings.reveal({ closest: () => panels[0] }), true);
  assert.deepEqual(panels.map(panel => panel.hidden), [false, true]);
  settings.resetPreview();
  assert.deepEqual(panels.map(panel => panel.hidden), [false, true]);
  assert.equal(settings.canStart('llama-cpp'), true);
  buttons['#koboldcpp-toggle'].dataset.icon = 'kobold-stop';
  settings.updateActions();
  assert.equal(buttons['#koboldcpp-toggle'].disabled, false);
  settings.synchronize({ local_backend: 'external', protocol: 'openai-chat-completions', token_count_request_format: 'messages' });
  assert.deepEqual(panels.map(panel => panel.hidden), [false, true]);
  assert.equal(settings.canStart('llama-cpp'), false);
  assert.match(status.textContent, /起動管理なし/u);
  assert.equal(html.includes('id="local-runtime-backend"'), true);
  assert.equal(settingsSubpages['model-connection'].find(([id]) => id === 'runtime')[1], '実行環境');
  for (const id of ['koboldcpp-toggle', 'koboldcpp-build-request', 'koboldcpp-executable',
    'llama-cpp-toggle', 'llama-cpp-build', 'llama-cpp-install']) {
    assert.equal(html.split('id="' + id + '"').length - 1, 1, id);
  }
});

test('Settings remember the last selected subpage for each parent', () => {
  assert.equal(resolveSettingsSubpage('model-connection'), 'connection');
  assert.equal(resolveSettingsSubpage('media-generation', 'video', 'audio'), 'video');
  assert.equal(resolveSettingsSubpage('media-generation', 'models', 'audio'), 'audio');
  assert.equal(resolveSettingsSubpage('generation', undefined, 'scope'), 'scope');
  assert.equal(resolveSettingsSubpage('generation', 'diagnostics', 'scope'), 'diagnostics');
  assert.equal(resolveSettingsSubpage('generation', 'models', 'scope'), 'scope');
  assert.equal(resolveSettingsSubpage('display', 'scope'), null);
  for (const [page, entries] of Object.entries(settingsSubpages)) {
    const section = html.match(new RegExp('<section id="settings-page-' + page + '"[\\s\\S]*?</section>', 'u'))?.[0];
    assert.ok(section);
    assert.equal(new Set(entries.map(([id]) => id)).size, entries.length);
    for (const [id] of entries) assert.ok(section.includes('data-settings-subpage="' + id + '"')
      || [...section.matchAll(/data-settings-shared="([^"]+)"/gu)].some(([, values]) => values.split(' ').includes(id)), page + '/' + id);
  }
});

function subpageFixtures(pages, getActive) {
  let selected = '';
  const rect = visible => ({ length: visible ? 1 : 0 });
  const groups = Object.fromEntries(Object.entries(settingsSubpages).map(([page, entries]) => [page,
    entries.map(([id]) => ({ dataset: { settingsSubpage: id }, getClientRects: () => rect(getActive() === page && selected === id) }))]));
  for (const page of pages) page.querySelectorAll = () => groups[page.id.replace(/^settings-page-|^page-/u, '')] ?? [];
  return () => (groups[getActive()] ?? []).map(group => ({
    textContent: group.dataset.settingsSubpage,
    dataset: { settingsSubpageButton: group.dataset.settingsSubpage },
    getBoundingClientRect: () => ({ left: 0 }),
    click: () => { selected = group.dataset.settingsSubpage; },
    getAttribute: () => selected === group.dataset.settingsSubpage ? 'page' : null,
  }));
}

function addHeadingFixture(document, tabs, subpages, getActive) {
  const query = document.querySelector;
  document.querySelector = selector => {
    const selected = subpages().find(button => button.getAttribute('aria-current') === 'page');
    const tab = tabs.find(item => item.dataset.settingsPage === getActive());
    const currentTab = tab && { ...tab, textContent: tab.dataset.settingsPage };
    if (selector === '[data-settings-subpage-button][aria-current="page"]') return selected ?? null;
    if (selector === '#settings-navigation [role="tab"][aria-selected="true"]') return currentTab;
    if (selector === '#settings-content-title') return {
      textContent: (selected ?? currentTab)?.textContent, getClientRects: () => ({ length: 1 }),
    };
    return query(selector);
  };
  return document;
}

function localRuntimeFixtures() {
  const selector = { value: 'koboldcpp' };
  const panels = ['koboldcpp', 'llama-cpp'].map(backend => {
    const panel = { dataset: { localRuntimeBackend: backend }, hidden: backend !== 'koboldcpp',
      getClientRects: () => ({ length: panel.hidden ? 0 : 1 }),
      querySelectorAll: () => Array.from({ length: 4 }, (_, index) => ({
        getBoundingClientRect: () => ({ top: index * 24, bottom: index * 24 + 12 }),
      })) };
    return panel;
  });
  return { selector, panels };
}

const navigationGeometry = {
  createRange: () => ({ selectNodeContents() {}, getBoundingClientRect: () => ({ left: 30 }) }),
};
const navigationComputedStyle = () => ({ rowGap: '12px', borderLeftWidth: '0px', paddingLeft: '30px', justifyContent: 'flex-start',
  transitionDuration: '0.22s', backgroundColor: 'selected' });

test('狭幅の設定副項目は右列の親タブに揃う', () => {
  const narrow = styles.match(/@media \(max-width: 54\.99rem\)\s*\{([\s\S]*?)\n\}/u)?.[1];
  assert.ok(narrow);
  assert.match(narrow, /grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/u);
  assert.match(narrow, /\.settings-subpages:nth-child\(odd\)\s*\{[^}]*margin-inline-start:\s*calc\(\(100% \+ 0\.25rem\) \/ 2\)/u);
});

test('Settings tab audit rejects multiple panels and incorrect associations', () => {
  const states = Array.from({ length: 8 }, (_, index) => ({ pageId: String(index), selected: true, pageVisible: true,
    searchAlwaysVisible: true, generationVisible: true, titleMatches: true, visiblePageCount: 1, selectedTabCount: 1, controlsMatch: true }));
  assert.equal(assessSettingsDrawerStates(states, 8), true);
  for (const mutation of [{ visiblePageCount: 2 }, { selectedTabCount: 2 }, { controlsMatch: false }, { titleMatches: false }]) {
    assert.equal(assessSettingsDrawerStates([{ ...states[0], ...mutation }, ...states.slice(1)], 8), false);
  }
});

test('Settings tab audit waits for rendering before checking visibility', async () => {
  const ids = ['display', 'application', 'model-connection', 'generation', 'mcp', 'command-policy', 'openapi', 'web-search'];
  let active = 'display', frame = 0, clickedFrame = 0;
  const tabs = ids.map((id) => ({ id: 'tab-' + id, dataset: { settingsPage: id },
    click: () => { active = id; clickedFrame = frame; },
    getAttribute: (name) => name === 'aria-controls' ? 'page-' + id : String(active === id) }));
  const pages = ids.map((id) => ({ id: 'page-' + id, getAttribute: () => 'tab-' + id,
    getClientRects: () => ({ length: active === id && frame >= clickedFrame + 2 ? 1 : 0 }) }));
  const subpages = subpageFixtures(pages, () => active);
  const runtime = localRuntimeFixtures();
  const document = {
    ...navigationGeometry,
    querySelectorAll: (selector) => selector === '[data-settings-content]' ? pages
      : selector === '[data-settings-subpage-button]' ? subpages()
      : selector === '[data-local-runtime-backend]' ? runtime.panels : tabs,
    querySelector: (selector) => {
      if (selector === '#local-runtime-backend') return runtime.selector;
      if (selector === '[data-settings-subpage-button="runtime"]') return subpages().find(item => item.dataset.settingsSubpageButton === 'runtime');
      if (selector === '#settings-tab-display') return tabs[0];
      if (selector === '#settings-search') return { getClientRects: () => ({ length: 1 }) };
      if (selector === '#model-parameter-editor') return { getClientRects: () => ({ length: active === 'generation' ? 1 : 0 }) };
      if (selector === '#koboldcpp-model-file-selection') return { getClientRects: () => ({ length: active === 'model-connection' ? 1 : 0 }) };
      if (selector === '#model-profile-manager') return { getClientRects: () => ({ length: active === 'model-connection' ? 1 : 0 }) };
      return pages.find((page) => selector === '[data-settings-content="' + page.id.slice(5) + '"]');
    },
  };
  const result = await runInNewContext('(' + inspectSettingsDrawers.toString() + ')(assessSettingsDrawerStates, waitForDom)', {
    document: addHeadingFixture(document, tabs, subpages, () => active), Event, assessSettingsDrawerStates, getComputedStyle: navigationComputedStyle,
    waitForDom: async (predicate) => {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        if (predicate()) return true;
        frame += 1;
      }
      return false;
    },
  });
  assert.equal(result.settingsDrawersOperated, true);
});

test('Navigation checks settings exclusivity and focus and closes on failure', async () => {
  for (const scenario of ['normal', 'visible-sidebar', 'inspection-error', 'disabled-request']) {
    const panel = { id: 'settings-panel', hidden: true };
    const sidebar = { hidden: false, getClientRects: () => ({ length: sidebar.hidden ? 0 : 1 }) };
    const search = { id: 'settings-search' };
    const request = { id: 'conversation-request', disabled: scenario === 'disabled-request' };
    const sessionSearch = { id: 'project-session-search' };
    const document = { activeElement: request, querySelector: (selector) => ({
      '#settings-panel': panel, '#project-panel': sidebar, '#settings-search': search,
      '#conversation-request': request, '#project-session-search': sessionSearch,
      '#settings-view-toggle': toggle, '#settings-close': close,
    })[selector] };
    const toggle = { getAttribute: (name) => name === 'aria-controls' ? panel.id : String(!panel.hidden),
      click: () => { panel.hidden = false; sidebar.hidden = scenario !== 'visible-sidebar'; document.activeElement = search; } };
    const expectedFocus = request.disabled ? sessionSearch : request;
    const close = { click: () => { panel.hidden = true; sidebar.hidden = false; document.activeElement = expectedFocus; } };
    const inspect = () => runInNewContext('(' + inspectGuiViewTransitions.toString() + ')(inspectSettings, waitForDom)', {
      document, setTimeout, clearTimeout, requestAnimationFrame: (fn) => setTimeout(fn, 0), cancelAnimationFrame: clearTimeout,
      waitForDom: async (predicate) => predicate(),
      inspectSettings: async () => { if (scenario === 'inspection-error') throw new Error('inspection failed'); },
    });
    if (scenario === 'inspection-error') {
      await assert.rejects(inspect, /inspection failed/u);
      assert.equal(panel.hidden, true);
      assert.equal(document.activeElement, expectedFocus);
      continue;
    }
    const result = await inspect();
    assert.equal(result.viewControlRelationshipValid, true);
    assert.equal(result.viewTransitionFocusValid, scenario !== 'visible-sidebar');
    assert.equal(panel.hidden, true);
    assert.equal(document.activeElement, expectedFocus);
  }
});

test('Settings audit checks each tab and search field and returns to display settings', async () => {
  for (const { hideSearch, brokenGeneration, brokenModel, leakedModel, brokenAlignment } of [
    {}, { hideSearch: true }, { brokenGeneration: true }, { brokenModel: true }, { leakedModel: true }, { brokenAlignment: true },
  ]) {
    const ids = ['display', 'application', 'model-connection', 'generation', 'mcp', 'command-policy', 'openapi', 'web-search'];
    let active = 'display';
    const tabs = ids.map((id) => ({
      dataset: { settingsPage: id },
      click: () => { active = id; },
      id: 'settings-tab-' + id,
      getAttribute: (name) => name === 'aria-controls' ? 'settings-page-' + id : String(active === id),
    }));
    const rects = (visible) => ({ length: visible ? 1 : 0 });
    const pages = ids.map((id) => ({ id: 'settings-page-' + id,
      getAttribute: () => 'settings-tab-' + id, getClientRects: () => rects(active === id) }));
    const subpages = subpageFixtures(pages, () => active);
    const runtime = localRuntimeFixtures();
    const document = {
      ...navigationGeometry,
      querySelectorAll: (selector) => selector === '[data-settings-content]' ? pages
        : selector === '[data-settings-subpage-button]' ? subpages()
        : selector === '[data-local-runtime-backend]' ? runtime.panels : tabs,
      querySelector: (selector) => {
        if (selector === '#local-runtime-backend') return runtime.selector;
        if (selector === '[data-settings-subpage-button="runtime"]') return subpages().find(item => item.dataset.settingsSubpageButton === 'runtime');
        if (selector === '#settings-tab-display') return tabs[0];
        if (selector === '#settings-search') return { getClientRects: () => rects(!hideSearch || active !== 'mcp') };
        if (selector === '#model-parameter-editor') return { getClientRects: () => rects(active === 'generation' && !brokenGeneration) };
        if (selector === '#koboldcpp-model-file-selection') return { getClientRects: () => rects(
          active === 'model-connection' && !brokenModel || active === 'generation' && leakedModel) };
        if (selector === '#model-profile-manager') return { getClientRects: () => rects(
          active === 'model-connection' && !brokenModel || active === 'generation' && leakedModel) };
        const id = selector.match(/data-settings-content="([^"]+)"/u)?.[1];
        return pages.find((page) => page.id === 'settings-page-' + id);
      },
    };
    const result = await runInNewContext('(' + inspectSettingsDrawers.toString() + ')(assessSettingsDrawerStates, waitForDom)', {
      document: addHeadingFixture(document, tabs, subpages, () => active), Event, assessSettingsDrawerStates, getComputedStyle: () => ({ ...navigationComputedStyle(),
        paddingLeft: brokenAlignment ? '45px' : '30px' }), waitForDom: async (predicate) => predicate(),
    });
    assert.equal(result.settingsDrawerStates.length, ids.length);
    assert.equal(result.settingsDrawersOperated, !(hideSearch || brokenGeneration || brokenModel || leakedModel || brokenAlignment));
    assert.equal(active, 'display');
  }
});

test('Settings audit returns to display settings after timeout or exception', async () => {
  for (const failure of ['timeout', 'error']) {
    let restored = false;
    const tab = { id: 'tab', dataset: { settingsPage: 'display' }, click() {}, getAttribute: () => 'true' };
    const page = { id: 'page', getAttribute: () => 'tab', getClientRects: () => ({ length: 1 }) };
    const document = {
      querySelectorAll: (selector) => selector === '[data-settings-content]' ? [page] : [tab],
      querySelector: (selector) => selector === '#settings-tab-display' ? { click: () => { restored = true; } } : page,
    };
    // 実際の検査と同じ DOM を隔離したコンテキストで使用する。
    const run = () => runInNewContext('(' + inspectSettingsDrawers.toString() + ')(assess, wait)', {
      document, assess: assessSettingsDrawerStates, wait: async () => {
        if (failure === 'error') throw new Error('待機失敗');
        return false;
      },
    });
    if (failure === 'error') await assert.rejects(run, /待機失敗/u);
    else assert.equal((await run()).settingsDrawerStates[0].pageVisible, false);
    assert.equal(restored, true);
  }
});

test('Settings hide the project pane and show sibling navigation', () => {
  assert.match(ui, /projectPanel\.hidden\s*=\s*settingsVisible/u);
  assert.match(html, /<nav id="settings-navigation" aria-label="設定項目">(?:(?!<\/nav>)[\s\S])*?<div id="settings-tab-list" role="tablist"[^>]*aria-orientation="vertical">/u,
    '設定drawerはnavigation landmarkの中にtablistを置き、二つの意味を保ってください');
  for (const id of ['display', 'application', 'model-connection', 'generation', 'mcp', 'command-policy', 'openapi', 'web-search']) {
    assert.match(html, new RegExp(`data-settings-page="${id}"`, 'u'));
  }
  assert.match(html, /id="settings-tab-generation"[^>]*aria-controls="settings-page-generation"/u);
  assert.match(html, /id="settings-page-generation"[^>]*role="tabpanel"[^>]*data-settings-content="generation"/u,
    '生成設定をモデル接続と独立したtabpanelにしてください');
  assert.doesNotMatch(html.match(/<section id="settings-page-model-connection"[\s\S]*?<\/section>/u)?.[0] ?? '',
    /id="model-parameter-editor"/u, '生成parameterをモデル接続panelへ混在させないでください');
  assert.match(styles, /#settings-navigation/u);
  assert.ok(html.indexOf('id="settings-search-area"') < html.indexOf('data-settings-content="display"'),
    '検索欄はページ切替対象の外で上部に固定してください');
  assert.doesNotMatch(html, /<label for="settings-search">/u, '検索入力へ重複ラベルを付けないでください');
  assert.doesNotMatch(html, /id="app-title"|id="app-description"/u);
  const tabIcons = ['application', 'application', 'display-settings', 'landscape', 'roleplay', 'structured-state', 'model', 'model-connection', 'media-generation', 'generation-settings', 'server-link', 'permission-rules', 'api-link', 'web-access', 'web-search'];
  const tabs = [...html.matchAll(/<button id="settings-tab-[^"]+"[^>]*>/gu)].map(([tag]) => tag);
  assert.equal(tabs.length, tabIcons.length, '設定タブの一覧を維持してください');
  for (const [index, icon] of tabIcons.entries()) assert.match(tabs[index], new RegExp(`data-icon="${icon}"`, 'u'));
  assert.match(styles, /#settings-navigation \[role="tab"\]\[data-icon\]::before\s*\{[^}]*background-color:\s*currentColor;[^}]*mask-size:\s*contain;/u,
    '設定タブのアイコンを共有SVGスタイルで描画してください');
  for (const icon of tabIcons) assert.ok(styles.includes("ui-icons/" + icon + ".svg"), icon);
});

test('GUI smoke checks every settings tab including applications', () => {
  const probe = inspectSettingsDrawers.toString();
  assert.ok(probe.includes("const settingsTabs = [...document.querySelectorAll('#settings-navigation [role=\"tab\"]')];"),
    '実際の設定タブ一覧を使って切替確認してください');
  assert.ok(probe.includes('assessStates(settingsDrawerStates, settingsTabs.length)')
    && assessSettingsDrawerStates.toString().includes('states.length === tabCount'),
    'タブ数を固定値にせず、追加されたタブも含めてすべて確認してください');
  assert.match(main, /inspectSettingsDrawers\.toString\(\)/u);
  assert.match(html, /data-settings-page="application"/u,
    '全設定GUIを持つアプリケーション設定drawerも操作確認の対象です');
  assert.match(main, /coreWorkflowSettingUpdated:\s*toggleResult\.changed\s*&&\s*persistedAppConfig\.core_workflow_enabled\s*===\s*false/u,
    'global Core workflow preference must be checked in persisted application configuration');
});

test('Settings search stays fixed and spans search and history groups', () => {
  assert.equal(/#settings-search-area\s*\{[^}]*background:\s*transparent/su.test(styles), true,
    '固定検索領域の背景を透過する');
  assert.equal(/#settings-search-area\s*\{[^}]*position:\s*sticky;[^}]*top:\s*0;[^}]*z-index:\s*\d+/su.test(styles), true,
    '設定をスクロールしても検索領域を上部に固定する');
  assert.equal(/\.search-input:has\(>\s*input\.ui-input#settings-search\)\s*\{[^}]*background:\s*var\(--drawer,/su.test(styles), true,
    '設定検索入力の外枠をテーマの不透明色にする');
  assert.equal(/#settings-search-status,\s*#model-settings-status,\s*#application-config-status\s*\{[^}]*background:\s*transparent;/su.test(styles), true,
    '設定の検索・モデル・全設定状態表示を透過する');
});

test('Shortcuts open a modal from the localized Help menu', () => {
  assert.match(html, /id="keyboard-shortcuts-dialog"/u);
  assert.match(preload, /onMenuKeyboardShortcuts/u);
  assert.match(main, /setApplicationMenu/u);
  assert.match(main, /Help|ヘルプ/u);
});

test('New projects use an icon-triggered name dialog', () => {
  assert.match(html, /<button[^>]*id="project-create-open"[^>]*>[\s\S]*?新しいプロジェクト[\s\S]*?<\/button>/u);
  assert.match(html, /id="project-create-open"[^>]*data-icon="new-project"/u);
  assert.match(html, /id="project-create-dialog"/u);
  assert.match(ui, /projectCreateDialog\.showModal\(\)/u);
  assert.doesNotMatch(ui, /projectStatus\.textContent\s*=\s*translate\('プロジェクトを作成しました。'\)/u);
});

test('Core workflow settings are global and actions live in the project context menu', () => {
  assert.match(main, /coreWorkflowPreference:\s*\{/u);
  assert.match(projectIpc, /ataraxia:ui:core-workflow:get/u);
  assert.match(projectIpc, /ataraxia:ui:core-workflow:set/u);
  assert.deepEqual(projectMenuGroups(String)[0].map((a) => a.id), ['open-directory', 'rename', 'create']);
  assert.match(ui, /item\.addEventListener\('contextmenu'/u);
  assert.doesNotMatch(ui, /setCoreWorkflowEnabled\(name,/u);
});

test('Core workflow status identifies the feature in Japanese and English', async () => {
  const repositoryRoot = new URL('../..', import.meta.url);
  const [jaText, enText] = await Promise.all([
    readFile(new URL('locales/ja.json', repositoryRoot), 'utf8'),
    readFile(new URL('locales/en.json', repositoryRoot), 'utf8'),
  ]);
  const ja = JSON.parse(jaText.charCodeAt(0) === 0xfeff ? jaText.slice(1) : jaText);
  const en = JSON.parse(enText.charCodeAt(0) === 0xfeff ? enText.slice(1) : enText);
  assert.equal(ja.gui_core_workflow, '作業手順を自動設計する');
  assert.equal(en.gui_core_workflow, 'Design work steps automatically');
  assert.match(html, /id="core-workflow-enabled"[^>]*aria-label="作業手順を自動設計する"/u);
  const roleplay = html.match(/<section id="settings-page-roleplay"[\s\S]*?<\/section>/u)?.[0];
  assert.ok(roleplay);
  assert.doesNotMatch(roleplay, /core-workflow|作業手順を自動設計する/u);
  assert.match(html, /data-settings-subpage="workflow"[^>]*><input id="core-workflow-enabled"/u);
});

test('Settings tabs fill the available width and show state with shared button styles', () => {
  assert.match(html, /<button id="settings-tab-[^"]+"[^>]*class="ui-button"/u,
    '各設定タブを共通buttonテンプレートへ接続してください');
  assert.match(styles, /#settings-navigation :is\(\[role="tab"\], \.settings-subpage\)\s*\{[^}]*border-radius:\s*var\(--control-radius\)/su);
  assert.match(styles, /#settings-navigation :is\(\[role="tab"\], \.settings-subpage\)\s*\{[^}]*transition:[^;]*(?:2[0-9]{2}|[3-9][0-9]{2})ms/su,
    '設定タブの状態遷移は200ms以上にしてください');
  assert.match(styles, /#settings-navigation :is\(\[role="tab"\], \.settings-subpage\)\s*\{[^}]*width:\s*100%/su);
  assert.match(styles, /button\.ui-button:hover\s*\{\s*background:/su);
  assert.match(styles, /#settings-navigation :is\(\[role="tab"\]\[aria-selected="true"\], \.settings-subpage\[aria-current="page"\]\)\s*\{[^}]*background:\s*color-mix\([^;]*12%/su);
  assert.match(styles, /:is\(\[role="tab"\]\[aria-selected="true"\], \.settings-subpage\[aria-current="page"\]\):hover\s*\{[^}]*background:\s*color-mix\([^;]*18%/su);
});

test('Settings subpages indent by icon width and gap regardless of label length', () => {
  const rule = (selector) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    const match = styles.match(new RegExp(escaped + '\\s*\\{([^}]*)\\}', 'u'));
    assert.ok(match, selector);
    return match[1];
  };
  const tab = rule('#settings-navigation [role="tab"]');
  const icon = rule('#settings-navigation [role="tab"][data-icon]::before');
  const child = rule('.settings-subpages .settings-subpage');
  const axis = rule('.settings-subpages::before');
  assert.match(tab, /gap:\s*var\(--settings-nav-icon-gap\)/u);
  assert.match(icon, /width:\s*var\(--settings-nav-icon-size\)/u);
  assert.match(child, /justify-content:\s*flex-start/u);
  assert.match(child, /padding-inline-start:\s*calc\(var\(--control-padding-inline\) \+ var\(--settings-nav-icon-size\) \+ var\(--settings-nav-icon-gap\)\)/u);
  assert.doesNotMatch(styles, /\.settings-subpages \.settings-subpage::before\s*\{/u);
  assert.match(axis, /inset-inline-start:\s*calc\(var\(--control-padding-inline\) \+ var\(--settings-nav-icon-size\) \/ 2\)/u);
  assert.match(styles, /#settings-panel button\.ui-button:not\(\.icon-button\):not\(\.background-image-choice\):not\(\.settings-subpage\):not\(\[role="tab"\]\):not\(\[hidden\]\)/u,
    '一般の設定ボタンの中央揃えを子項目へ適用しない');
});

test('Search syntax help uses the search field tooltip', () => {
  assert.match(html, /id="project-session-search"[^>]*data-tooltip='複数の語はすべて一致します/u);
  assert.doesNotMatch(html, /session-search-syntax-trigger|session-search-syntax-help|session-search-syntax-details/u);
});
