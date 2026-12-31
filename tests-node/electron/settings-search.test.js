import test from 'node:test';
import { requireSettingsSearchSmoke, isStableSearchLayout } from '../../src/electron/gui-smoke-settings-search.js';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { resolveSettingsSearchGroup, resolveSettingsSearchGroups, resolveSettingsSearchTarget, connectSettingsSearch, renderConfigurationSettingReferences,
  scheduleSettingsFrame, connectSettingsSearchInset } from '../../src/electron/settings-search.js';
import { createLocaleTextTranslator } from '../../src/electron/ui-localization.js';
import { collectSettingsSearchEntries, searchSettingsEntries } from '../../src/electron/settings-search-index.js';
import { assessSettingsSearchSmoke, settingsSearchSmokeScript, inspectSettingsSearchStickyNavigation, inspectFocusedSettingsSearch } from '../../src/electron/gui-smoke-settings-search.js';

test('設定検索は非表示タブも索引に含め、部分入力で対象を返す', () => {
  const control = label => ({ tagName: 'H3', textContent: label, getAttribute: () => null,
    closest: selector => selector === '[data-settings-subpage]' ? { dataset: { settingsSubpage: 'workflow' } } : null });
  const first = control('表示設定'), second = control('構造化状態の定義');
  const root = {
    querySelectorAll: () => [
      { hidden: false, dataset: { settingsContent: 'display' }, querySelectorAll: () => [first] },
      { hidden: true, dataset: { settingsContent: 'structured-state' }, querySelectorAll: () => [second] },
    ],
    querySelector: selector => ({ textContent: selector }),
  };
  const entries = collectSettingsSearchEntries(root);
  assert.deepEqual(searchSettingsEntries(entries, '構造化状').map(entry => entry.target), [second]);
  assert.equal(searchSettingsEntries(entries, '構造化状')[0].page, 'structured-state');
  assert.deepEqual(searchSettingsEntries(entries, '存在しない'), []);
});

test('作業手順の自動設計は生成設定の実際の操作へ移動する', () => {
  for (const query of ['作業手順を自動設計する', 'Design work steps automatically']) {
    assert.equal(resolveSettingsSearchGroup(query), 'generation');
    assert.equal(resolveSettingsSearchTarget(query), 'core-workflow-enabled');
  }
});

test('局所設定検索は実入力の表示と解除後の復元を確認する', async () => {
  const group = { open: false, checkVisibility: () => true };
  const status = { textContent: '' };
  const scroll = { scrollTop: 17 };
  const input = { value: '', dispatchEvent() {
    group.open = Boolean(this.value);
    status.textContent = this.value;
    scroll.scrollTop = 80;
  } };
  const elements = {
    '#settings-search': input, '#settings-search-status': status, '#gui-auto-scroll': { checkVisibility: () => group.open },
    '#display-settings-details': group, '#settings-panel': { hidden: false },
  };
  const document = { querySelector: (key) => elements[key], scrollingElement: scroll };
  const inspect = runInNewContext('(' + inspectFocusedSettingsSearch.toString() + ')', { document, Event, Date, setTimeout });
  const waitForDom = async (predicate, options) => {
    assert.equal(options.timeoutMs, 5000);
    return Boolean(predicate());
  };
  assert.equal(await inspect(waitForDom), true);
  assert.equal(group.open, false);
  assert.equal(scroll.scrollTop, 17);
  input.value = '既存の検索';
  assert.equal(await inspect(waitForDom), false);
  assert.equal(input.value, '既存の検索');
});

test('設定検索の固定表示の実測は非表示スモークで必須とする', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const visible = main.slice(main.indexOf('async function runGuiSmoke'), main.indexOf('async function runGuiLocaleSmoke'));
  const hidden = main.slice(main.indexOf("=== 'hidden-smoke'"), main.indexOf("console.error('Hidden UI smoke failed"));
  assert.doesNotMatch(visible, /inspectSettingsSearchStickyNavigation\.toString\(\)/u);
  assert.match(hidden, /inspectSettingsSearchStickyNavigation\.toString\(\)/u);
  assert.match(hidden, /!result\.settingsSearchStickyZoom\?\.passed/u);
});

const settingsHtml = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
const projectUi = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
const staticEnglish = JSON.parse(await readFile(new URL('../../locales/electron-ui-static-en.json', import.meta.url), 'utf8'));
const localeJa = JSON.parse((await readFile(new URL('../../locales/ja.json', import.meta.url), 'utf8')).replace(/^\uFEFF/u, ''));
const localeEn = JSON.parse((await readFile(new URL('../../locales/en.json', import.meta.url), 'utf8')).replace(/^\uFEFF/u, ''));
const translateEnglishLabel = createLocaleTextTranslator(localeJa, localeEn, staticEnglish);

test('設定参照結果をテキストとして安全に描画し、空検索で隠す', () => {
  class Element {
    children = [];
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
  }
  const document = { createElement: () => new Element() };
  const container = { hidden: true };
  const list = new Element();
  renderConfigurationSettingReferences({ container, list, document, results: [{ path: 'gui.font_scale', label: '<script>文字サイズ</script>',
    purpose: '会話を読みやすくします。', current: 120, default: 100, constraints: { minimum: 80 },
    dependsOn: [], scope: ['global'], appliesAt: 'immediate', editable: true }] });
  assert.equal(container.hidden, false);
  assert.equal(list.children[0].children[0].textContent, '<script>文字サイズ</script>');
  assert.equal(list.children[0].children[2].children[1].textContent, 'gui.font_scale');
  assert.equal(list.children[0].children[2].children[3].textContent, '120');
  assert.equal(list.children[0].children[2].children[15].textContent, 'gui_yes');
  renderConfigurationSettingReferences({ container, list, document, results: [] });
  assert.equal(container.hidden, true);
  assert.deepEqual(list.children, []);
});

test('設定参照の非同期検索は古い入力結果を表示しない', async () => {
  let handler;
  const input = { value: '', addEventListener: (_name, callback) => { handler = callback; } };
  const status = { textContent: '' };
  const results = [];
  const pending = new Map();
  connectSettingsSearch({ input, status, groups: {}, searchReferences: (query) => new Promise((resolve) => pending.set(query, resolve)),
    onReferencesChanged: (value) => results.push(value) });
  input.value = 'old'; handler();
  input.value = 'new'; handler();
  await Promise.resolve();
  pending.get('new')([{ label: 'new', purpose: 'latest' }]);
  await Promise.resolve(); await Promise.resolve();
  pending.get('old')([{ label: 'old', purpose: 'stale' }]);
  await Promise.resolve(); await Promise.resolve();
  assert.deepEqual(results, [[{ label: 'new', purpose: 'latest' }]]);
});

test('参照結果で検索先が画面外へ移動した場合は現在の検索先だけを再表示する', async () => {
  const handlers = {};
  const input = { value: '', addEventListener: (name, callback) => { handlers[name] = callback; } };
  let top = 100;
  let scrolls = 0;
  let resolveReferences;
  const group = { open: false, getBoundingClientRect: () => ({ top, height: 200 }),
    scrollIntoView() { scrolls++; top = 160; } };
  connectSettingsSearch({ input, status: {}, groups: { 'web-search': group }, scrollContainer: { clientHeight: 600 },
    searchReferences: () => new Promise(resolve => { resolveReferences = resolve; }),
    onReferencesChanged: () => { top = 800; } });
  input.value = 'Web検索設定'; handlers.input();
  await Promise.resolve();
  resolveReferences([]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(scrolls, 2);
  assert.equal(top, 160);
});

test('固定検索欄の実寸を設定内容のスクロール余白へ反映し非表示時のゼロ寸法を無視する', async () => {
  let height = 72.3;
  let notify;
  let observed;
  let disconnected = false;
  const properties = new Map();
  class Observer {
    constructor(callback) { notify = callback; }
    observe(element) { observed = element; }
    disconnect() { disconnected = true; }
  }
  const searchArea = { getBoundingClientRect: () => ({ height }) };
  const content = { style: { setProperty: (key, value) => properties.set(key, value) } };
  const inset = connectSettingsSearchInset({ searchArea, content, ResizeObserverClass: Observer });
  assert.equal(observed, searchArea);
  assert.equal(properties.get('--settings-search-inset'), '73px');
  height = 95;
  notify();
  assert.equal(properties.get('--settings-search-inset'), '95px');
  height = 0;
  notify();
  assert.equal(properties.get('--settings-search-inset'), '95px');
  inset.disconnect();
  assert.equal(disconnected, true);
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.ok(css.includes('#settings-content :is([id], input, select, textarea, button, h3, h4, legend) { scroll-margin-block-start: calc(var(--settings-search-inset'));
  assert.ok(projectUi.includes('connectSettingsSearchInset({'));
  assert.ok(settingsSearchSmokeScript.includes('occludedBySearch'));
  assert.ok(settingsSearchSmokeScript.includes('!occludedBySearch'));
});

test('高倍率の設定検索検査は固定検索欄と移動先の実矩形を照合する', () => {
  const probe = inspectSettingsSearchStickyNavigation.toString();
  assert.ok(probe.includes('getBoundingClientRect'));
  assert.ok(probe.includes('searchBottom'));
  assert.ok(probe.includes('targetTop'));
  assert.ok(probe.includes('finally'));
  assert.doesNotMatch(probe, /setTimeout\(resolve, 20\)/u);
  assert.match(probe, /requestAnimationFrame/u);
  assert.match(probe, /await waitForDom\(/u);
});

test('検索通知の高さをスクロール直前に再計測する', () => {
  const events = {};
  const calls = [];
  const input = { value: 'Tokenizer API path', addEventListener: (name, fn) => { events[name] = fn; } };
  const status = { textContent: '' };
  const target = { scrollIntoView: () => calls.push('scroll') };
  connectSettingsSearch({ input, status, groups: { model: { open: false }, 'model-profile': { open: false } },
    targets: { 'model-profile-token-path': target }, requestFrame: (callback) => callback(),
    refreshScrollInset: () => { assert.ok(status.textContent); calls.push('measure'); } });
  events.input();
  assert.deepEqual(calls, ['measure', 'scroll']);
});

test('設定検索のフレーム予約は描画停止時も一度だけ実行する', () => {
  for (const first of ['frame', 'timer']) {
    let frame;
    let timer;
    let calls = 0;
    const cancelled = [];
    scheduleSettingsFrame(() => { calls++; }, {
      requestFrame: (callback) => { frame = callback; },
      schedule: (callback, delay) => { assert.equal(delay, 100); timer = callback; return 42; },
      cancel: (id) => cancelled.push(id),
    });
    (first === 'frame' ? frame : timer)();
    (first === 'frame' ? timer : frame)();
    assert.equal(calls, 1);
    assert.deepEqual(cancelled, [42]);
  }
});

test('設定検索smokeは全操作と配置の確認を必須にする', () => {
  const valid = {
    available: true, settingsViewVisible: true, generalOpened: true, modelOpened: true,
    generationOpened: true, toolsOpened: true, mcpTokenOpened: true,
    genericTokenDisambiguated: true, ambiguousSearchKeepsFocus: true, openApiOpened: true,
    webSearchOpened: true, commandOpened: true, profileOpened: true,
    connectionProfileOpened: true, settingsReferencesVerified: true, settingsSearchLabelRoutesPassed: true,
    tokenizerOpened: true, cleared: true, groupsRestored: true, statusCleared: true,
    settingsSearchScrollRestored: true, settingsSearchLayoutValid: true,
  };
  assert.equal(assessSettingsSearchSmoke(valid), true);
  for (const key of Object.keys(valid)) {
    assert.equal(assessSettingsSearchSmoke({ ...valid, [key]: false }), false, key);
    const missing = { ...valid };
    delete missing[key];
    assert.equal(assessSettingsSearchSmoke(missing), false, key);
  }
  assert.equal(assessSettingsSearchSmoke(null), false);
});

test('設定検索は旧WPFの用語を一般・モデル・ツールへ対応付ける', () => {
  assert.equal(resolveSettingsSearchGroup('  テーマ '), 'general');
  assert.equal(resolveSettingsSearchGroup('KOBOLD'), 'model');
  assert.equal(resolveSettingsSearchGroup('MCP server'), 'tools');
  assert.equal(resolveSettingsSearchGroup('unknown'), null);
  assert.equal(resolveSettingsSearchGroup('  '), null);
  assert.equal(resolveSettingsSearchGroups('Appearance')[0], 'general');
  assert.equal(resolveSettingsSearchGroup('Web検索の最大結果数'), 'web-search');
  assert.equal(resolveSettingsSearchGroup('Maximum Web search results'), 'web-search');
  assert.equal(resolveSettingsSearchTarget('Web検索の最大結果数'), 'web-search-maximum-results');
  assert.equal(resolveSettingsSearchTarget('Maximum Web search results'), 'web-search-maximum-results');
});

test('生成設定の検索はモデル接続と別のtabpanelへ移動する', () => {
  assert.equal(resolveSettingsSearchGroup('temperature'), 'generation');
  assert.equal(resolveSettingsSearchGroup('思考モード'), 'generation');
  assert.equal(resolveSettingsSearchGroup('モデルの最大生成トークン数'), 'generation');
  assert.equal(resolveSettingsSearchGroup('Maximum model output tokens'), 'generation');
  assert.equal(resolveSettingsSearchTarget('モデルの最大生成トークン数'), 'model-parameter-max_tokens');
  assert.equal(resolveSettingsSearchTarget('Maximum model output tokens'), 'model-parameter-max_tokens');
  assert.match(settingsHtml, /id="settings-page-generation"[^>]*data-settings-content="generation"/u);
  assert.match(projectUi, /generation: document\.querySelector\('#model-generation-settings-details'\)/u);
  assert.match(projectUi, /generation: 'generation'/u);
});

test('個別設定ラベルの検索は該当コントロールを検索先として解決する', () => {
  assert.equal(resolveSettingsSearchTarget('画面テーマ'), 'gui-theme-select');
  assert.equal(resolveSettingsSearchTarget('Appearance'), 'gui-theme-select');
  assert.equal(resolveSettingsSearchTarget('表示名'), 'model-profile-name');
  assert.equal(resolveSettingsSearchTarget('Model ID'), 'model-profile-model-id');
  assert.equal(resolveSettingsSearchTarget('Embedding Model ID'), 'model-profile-embedding-id');
  assert.equal(resolveSettingsSearchTarget('Completion API path'), 'model-profile-generate-path');
  assert.equal(resolveSettingsSearchTarget('Tokenizer API path'), 'model-profile-token-path');
  assert.equal(resolveSettingsSearchTarget('Embedding API path'), 'model-profile-embedding-path');
  assert.equal(resolveSettingsSearchTarget('接続をテスト'), 'model-profile-test-connection');
  assert.equal(resolveSettingsSearchTarget('操作するサーバー'), 'openapi-server-select');
  assert.equal(resolveSettingsSearchTarget('Bearer tokenまたはheader API key'), 'openapi-credential-secret');
  assert.equal(resolveSettingsSearchTarget('画像'), null);
});

test('English localeの可視設定ラベルは正しいsectionと実コントロールへ対応する', () => {
  const routes = [
    ['Display name', 'model-profile', 'model-profile-name'],
    ['Test connection', 'model-profile', 'model-profile-test-connection'],
    ['Server to operate on', 'openapi', 'openapi-server-select'],
    ['Bearer token or header API key', 'openapi', 'openapi-credential-secret'],
    ['Conversation text size', 'general', 'gui-font-scale'],
    ['Conversation width', 'general', 'gui-conversation-width'],
    ['Automatic detection or explicit selection', 'model', 'koboldcpp-build-request'],
    ['Local connection profiles', 'model', 'model-profile-select'],
    ['Loopback host', 'model-profile', 'model-profile-host'], ['Port', 'model-profile', 'model-profile-port'],
    ['Protocol', 'model-profile', 'model-profile-protocol'], ['Arguments JSON', 'tools', 'mcp-prompts-open'],
    ['Read only retrieval result', 'tools', 'mcp-prompts-open'], ['Read only content', 'tools', 'mcp-resources-open'],
    ['Allow rules JSON array', 'command', 'command-policy-json'],
    ['Security scheme name', 'openapi', 'openapi-credential-scheme'],
    ['Input JSON', 'openapi', 'openapi-operation-arguments'],
  ];
  const sourceLabelByEnglish = {
    'Display name': '表示名', 'Test connection': '接続をテスト', 'Server to operate on': '操作するサーバー',
    'Bearer token or header API key': 'Bearer tokenまたはheader API key',
    'Conversation text size': '会話の文字サイズ', 'Conversation width': '会話の幅',
    'Automatic detection or explicit selection': '自動判定または明示選択',
    'Local connection profiles': 'ローカル接続プロファイル', 'Loopback host': 'Loopback host',
    Port: 'Port', Protocol: 'Protocol', 'Arguments JSON': '引数JSON',
    'Read only retrieval result': '読み取り専用の取得結果', 'Read only content': '読み取り専用の本文',
    'Allow rules JSON array': '許可規則のJSON配列', 'Security scheme name': '認証スキーム名', 'Input JSON': '入力値JSON',
  };
  for (const [label, group, target] of routes) {
    const sourceLabel = sourceLabelByEnglish[label];
    assert.equal(translateEnglishLabel(sourceLabel), label, `${sourceLabel} English label`);
    assert.deepEqual(resolveSettingsSearchGroups(label), [group], `${label} section`);
    assert.equal(resolveSettingsSearchTarget(label), target, `${label} target`);
    assert.equal(resolveSettingsSearchTarget(sourceLabel), target, `${sourceLabel} Japanese target`);
  }
});

test('個別設定検索は親Disclosureを開いてから対象コントロールへ移動する', () => {
  let handler;
  const frames = [];
  const input = { value: '', addEventListener: (_name, callback) => { handler = callback; } };
  const status = { textContent: '' };
  const calls = [];
  const groups = { general: { open: false, scrollIntoView() { calls.push('general'); } },
    model: { open: false, scrollIntoView() { calls.push('model'); } },
    'model-profile': { open: false, scrollIntoView() { calls.push('profile'); } } };
  const targets = { 'model-profile-embedding-path': { scrollIntoView() { calls.push('field'); } } };
  connectSettingsSearch({ input, status, groups, targets, requestFrame: (callback) => frames.push(callback) });
  input.value = 'Embedding API path'; handler();
  assert.equal(groups.model.open, true);
  assert.equal(groups['model-profile'].open, true);
  assert.deepEqual(calls, [], 'Disclosureの展開前に対象へscrollしない');
  frames.shift()();
  assert.deepEqual(calls, ['field'], 'ラベルが示す実コントロールを優先する');
  input.value = ''; handler();
  input.value = '埋め込み'; handler();
  assert.deepEqual(calls, ['field', 'model'], '個別項目を特定できない語はsectionへ移動する');
  input.value = 'Embedding API path'; handler();
  const staleFieldNavigation = frames.shift();
  input.value = 'auto-scroll'; handler();
  staleFieldNavigation();
  assert.deepEqual(calls, ['field', 'model', 'general'], '後続入力の前に予約した古い対象scrollは破棄する');
});

test('設定検索のEnterは曖昧でない検索先へキーボードフォーカスを移す', () => {
  let inputHandler;
  let keydownHandler;
  const input = { value: '', addEventListener: (name, callback) => {
    if (name === 'input') inputHandler = callback;
    if (name === 'keydown') keydownHandler = callback;
  } };
  const status = { textContent: '' };
  const focusCalls = [];
  const summary = { focus(options) { focusCalls.push(['summary', options]); } };
  const groups = { model: { open: false, scrollIntoView() {}, querySelector: () => summary },
    tools: { open: false, scrollIntoView() {}, querySelector: () => summary } };
  const targets = { 'model-profile-model-id': { disabled: false, scrollIntoView() {}, focus(options) { focusCalls.push(['field', options]); } } };
  connectSettingsSearch({ input, status, groups, targets });
  input.value = 'Model ID'; inputHandler();
  let prevented = false;
  keydownHandler({ key: 'Enter', preventDefault() { prevented = true; } });
  assert.deepEqual(focusCalls, [['field', { preventScroll: true }]]);
  assert.equal(prevented, true);
  assert.match(status.textContent, /Enter/u);

  input.value = 'token'; inputHandler();
  keydownHandler({ key: 'Enter', preventDefault() { prevented = true; } });
  assert.equal(focusCalls.length, 1, '曖昧な複数sectionから一方を黙ってfocusしない');
});

test('設定見出しにあるOpenAPI・Web検索・コマンド・接続プロファイル名を個別sectionへ対応付ける', () => {
  assert.equal(resolveSettingsSearchGroup('OpenAPI連携'), 'openapi');
  assert.equal(resolveSettingsSearchGroup('Web検索設定'), 'web-search');
  assert.equal(resolveSettingsSearchGroup('SearXNG互換API endpoint'), 'web-search');
  assert.equal(resolveSettingsSearchGroup('グローバルなコマンド許可規則'), 'command');
  assert.equal(resolveSettingsSearchGroup('接続プロファイルを管理'), 'model-profile');
  assert.equal(resolveSettingsSearchGroup('OpenAPI settings'), 'openapi');
  assert.equal(resolveSettingsSearchGroup('settings'), 'general');
});

test('複数語検索では一致語の文脈を合算しMCP tokenをMCP設定へ導く', () => {
  assert.equal(resolveSettingsSearchGroup('MCP token'), 'tools');
  assert.equal(resolveSettingsSearchGroup('model token'), 'model');
});

test('token単独は一致するモデル・MCP設定を併記し、文脈語があれば一方へ絞る', () => {
  assert.deepEqual(resolveSettingsSearchGroups('token'), ['model', 'tools']);
  assert.deepEqual(resolveSettingsSearchGroups('MCP token'), ['tools']);
  assert.deepEqual(resolveSettingsSearchGroups('model token'), ['model']);

  let handler;
  const input = { value: '', addEventListener: (_name, callback) => { handler = callback; } };
  const status = { textContent: '' };
  const groups = Object.fromEntries(['general', 'model', 'tools'].map((id) => [id, {
    open: false, scrollCount: 0, scrollIntoView() { this.scrollCount += 1; },
  }]));
  const translate = createLocaleTextTranslator({}, {}, staticEnglish);
  connectSettingsSearch({ input, status, groups, translate,
    findEntries: () => [{ target: groups.model }, { target: groups.tools }] });
  input.value = 'token'; handler();
  assert.equal(groups.model.open, true);
  assert.equal(groups.tools.open, true);
  assert.equal(groups.general.open, false);
  assert.equal(groups.model.scrollCount, 1);
  assert.equal(groups.tools.scrollCount, 0, '複数候補を開いてもscrollIntoViewは先頭候補だけに行う');
  assert.equal(status.textContent, 'Multiple settings matched. Review the matching settings.');
});

test('表示設定の自動追従は日本語・英語の表記から検索できる', () => {
  for (const query of ['自動追従', '追従', 'auto-scroll', 'auto scroll', 'follow']) {
    assert.equal(resolveSettingsSearchGroup(query), 'general', query);
  }
});

test('モデル設定の実ラベルである画像・音声・Embedding・GGUF・ビルド語から検索できる', () => {
  for (const query of ['音声認識', 'transcription', 'Embedding', '埋め込み', 'GGUF', 'ビルド', 'build']) {
    assert.equal(resolveSettingsSearchGroup(query), 'model', query);
  }
  for (const query of ['画像', 'image', '音声', 'audio']) {
    assert.deepEqual(new Set(resolveSettingsSearchGroups(query)), new Set(['model-profile', 'model']), query);
  }
});

test('Tokenizer API pathの検索はnestedな接続プロファイル管理を開く', () => {
  for (const query of ['tokenizer', 'Tokenizer API path', 'TOKENIZER API']) {
    assert.equal(resolveSettingsSearchGroup(query), 'model-profile', query);
  }
  assert.equal(resolveSettingsSearchGroup('connection profile'), 'model-profile');
});

test('設定の実ラベルは長い複合語を優先し、認証・接続先・profile項目へ正しく誘導する', () => {
  const expectedRoutes = [
    ['表示名', 'model-profile'], ['Model ID', 'model-profile'], ['Completion API path', 'model-profile'],
    ['Embedding Model ID', 'model-profile'], ['Embedding API path', 'model-profile'],
    ['接続をテスト', 'model-profile'], ['操作するサーバー', 'openapi'],
    ['Bearer tokenまたはheader API key', 'openapi'],
  ];
  for (const [label, expected] of expectedRoutes) {
    assert.ok(resolveSettingsSearchGroups(label).includes(expected), `${label} → ${expected}`);
  }
  assert.deepEqual(resolveSettingsSearchGroups('ローカル接続プロファイル'), ['model']);
  for (const term of ['画像', 'image', '音声', 'audio']) {
    assert.deepEqual(new Set(resolveSettingsSearchGroups(term)), new Set(['model-profile', 'model']), term);
  }
});

test('設定参照結果は固定検索領域の外に置く', async () => {
  const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
  const start = html.indexOf('<div id="settings-search-area">');
  const status = html.indexOf('id="settings-search-status"', start);
  const end = html.indexOf('</div>', status);
  const results = html.indexOf('<section id="settings-reference-results"', status);
  assert.ok(start >= 0 && status > start && end > status && results > end,
    '参照結果が固定検索領域を拡張して移動先を覆わないようにしてください');
});

test('設定検索のElectron smokeはTokenizer API pathの表示領域も実測する', () => {
  const main = settingsSearchSmokeScript;
  assert.match(main, /search\('Tokenizer API path', 'model-profile', 'model-profile-token-path'\)/u);
  assert.match(main, /tokenizerOpened/u);
  assert.match(main, /search\('MCP token', 'tools'\)/u);
  assert.match(main, /mcpTokenOpened[\s\S]{0,160}!mcpTokenState\.model/u);
  assert.match(main, /search\('token',\s*'model'\)/u);
  assert.match(main, /genericTokenDisambiguated/u);
  assert.match(main, /search\('connection profile',\s*'model-profile'\)/u);
  assert.match(main, /connectionProfileOpened/u);
  assert.match(main, /const labelRouteCases\s*=\s*\[/u);
  for (const label of ['表示名', 'Model ID', 'Completion API path', 'Embedding Model ID',
    'Embedding API path', '接続をテスト', '操作するサーバー', 'Bearer tokenまたはheader API key',
    'ローカル接続プロファイル', '画像', '音声', 'Display name', 'Test connection',
    'Server to operate on', 'Bearer token or header API key']) {
    assert.ok(main.includes(`query: '${label}'`), `GUI smokeの実ラベル経路が不足しています: ${label}`);
  }
  for (const label of ['Conversation text size', 'Conversation width', 'Automatic detection or explicit selection',
    'Local connection profiles', 'Loopback host', 'Port', 'Protocol', 'Arguments JSON',
    'Read only retrieval result', 'Read only content', 'Allow rules JSON array', 'Security scheme name', 'Input JSON']) {
    assert.ok(main.includes(`query: '${label}'`), `GUI smokeのEnglish設定経路が不足しています: ${label}`);
  }
  assert.match(main, /settingsSearchLabelRoutesPassed/u);
  assert.match(main, /settingsReferencesVerified/u);
  assert.match(main, /search\('モデルの最大生成トークン数', 'generation', 'model-parameter-max_tokens'\)/u);
  assert.match(main, /search\('Web検索の最大結果数', 'web-search', 'web-search-maximum-results'\)/u);
  assert.match(main, /settingsSearchPlacements\.length\s*===\s*labelRouteCases\.length\s*\+\s*15/u);
  assert.match(main, /targetControlId/u, '実ラベルの検索先コントロール矩形を回収してください');
  assert.match(main, /const settingsSearchGroupTabs = \{/u, 'group検索は可視の設定タブを位置検査してください');
  assert.match(main, /const measuredTarget = control \?\? \(target === targetIds\[0\] \? scrollTarget : null\)/u);
  assert.match(main, /const rect = measureTarget\(scrollTarget\)/u, '実際の検索移動先が表示されてから配置を測ってください');
  assert.match(main, /control:\s*'openapi-credential-secret'/u);
  assert.match(main, /keyboardTargetFocused/u, 'GUI smokeではEnter後の実コントロールfocusも確認してください');
  assert.match(main, /ambiguousSearchKeepsFocus/u, '曖昧検索では暗黙のfocus移動を拒否してください');
});

test('設定詳細のレイアウトsmokeは必須グループと追加の開閉領域を検査する', () => {
  assert.match(main, /requiredDetails\.some\(id => !details\.some\(detail => detail\.id === id\)\)/u);
  assert.match(main, /querySelectorAll\('\[data-static-group\]'\) \?\? \[\]\)\].filter\(\(detail\) => !detail\.closest\('dialog'\)\)/u);
  assert.match(main, /const subpage = detail\.closest\('\[data-settings-subpage\]'\)/u);
  assert.match(main, /sections\.length === details\.length/u);
  assert.match(main, /const hasNestedDetails = detail\.querySelectorAll\('\[data-static-group\]'\)\.length > 0/u);
  assert.match(main, /section\.targetCount > 0\s*\|\|\s*section\.hasNestedDetails/u);
  assert.match(main, /pageState: placements\.length === 0 \? \{ id: page\?\.dataset\.settingsContent, hidden: page\?\.hidden,\s*rectCount: page\?\.getClientRects\(\)\.length/u,
    '設定詳細の操作対象がない場合に親tabpanelの選択・可視状態を記録してください');
  assert.match(main, /let activeSettingsPage = selectedPage/u);
  assert.match(main, /page\.dataset\.settingsContent !== activeSettingsPage/u,
    '監査ループ内のタブ変更を現在選択中のtabpanelへ追従させてください');
  assert.match(main, /activeSettingsPage = pageId/u);
  assert.match(main, /settingsDetailLayoutResult\s*=\s*\{[\s\S]*?\n\s*const settingsReturnedToConversationAfterDetailAudit/u);
  assert.match(main, /if \(!panel\.hidden\) document\.querySelector\('#settings-close'\)\.click\(\)/u);
});

test('設定関連のElectron smokeは設定画面を開いてから操作する', () => {
  const audit = settingsSearchSmokeScript;
  const setup = main.slice(main.indexOf("reportGuiSmokeStage('画面初期化')"), main.indexOf('const modelSettingsResult'));
  assert.match(setup, /const policySettingsView = await mainWindow\.webContents\.executeJavaScript/u);
  assert.match(setup, /if \(panel\.hidden\) document\.querySelector\('#settings-view-toggle'\)\.click\(\)/u);
  assert.match(setup, /if \(!policySettingsView\.visible\) throw new Error/u);
  assert.match(audit, /const settingsViewVisible = !document\.querySelector\('#settings-panel'\)\?\.hidden/u);
  assert.match(audit, /if \(!settingsViewVisible\) return \{ available: false, settingsViewVisible \}/u);
});

test('8つの実設定見出しはそれぞれ対応する検索グループへ解決される', () => {
  const expected = {
    'display-settings-details': 'general',
    'model-management-details': 'model',
    'model-generation-settings-details': 'generation',
    'model-profile-manager': 'model-profile',
    'mcp-settings-details': 'tools',
    'command-policy-details': 'command',
    'openapi-settings-details': 'openapi',
    'web-search-settings-details': 'web-search',
  };
  const summaries = Object.fromEntries([...settingsHtml.matchAll(/<div id="([^"]+)"[^>]*>\s*<h3\b[^>]*>([\s\S]*?)<\/h3>/gu)]
    .map(([, id, label]) => [id, label.replace(/<[^>]+>/gu, '').trim()]));
  // 内容見出しへ移した名称はタブの表示名を使用する。
  const tabTitles = { 'display-settings-details': 'display', 'model-generation-settings-details': 'generation',
    'mcp-settings-details': 'mcp', 'command-policy-details': 'command-policy',
    'openapi-settings-details': 'openapi', 'web-search-settings-details': 'web-search' };
  for (const [id, tab] of Object.entries(tabTitles)) {
    const match = settingsHtml.match(new RegExp('<button id="settings-tab-' + tab + '"[^>]*>([^<]+)</button>', 'u'));
    if (match) summaries[id] = match[1].trim();
  }
  for (const [id, group] of Object.entries(expected)) {
    assert.ok(summaries[id], `${id}の検索対象見出しが存在してください`);
    assert.equal(resolveSettingsSearchGroup(summaries[id]), group, summaries[id]);
  }
});

test('English localeに表示される全設定labelから所属sectionを検索できる', () => {
  const sectionByDetailsId = {
    'display-settings-details': 'general', 'model-settings-details': 'model', 'model-generation-settings-details': 'generation',
    'application-resources-details': 'application', 'application-paths-details': 'application',
    'model-profile-manager': 'model-profile',
    'mcp-settings-details': 'tools', 'command-policy-details': 'command',
    'openapi-settings-details': 'openapi', 'web-search-settings-details': 'web-search',
  };
  const panelStart = settingsHtml.indexOf('id="settings-panel"');
  const panelEnd = settingsHtml.indexOf('<section id="conversation-panel"', panelStart);
  const panel = settingsHtml.slice(panelStart, panelEnd);
  const stack = [];
  const misses = [];
  const tokens = /<details\b([^>]*)>|<\/details>|<label\b[^>]*>([\s\S]*?)<\/label>/gu;
  for (const match of panel.matchAll(tokens)) {
    if (match[0].startsWith('</details')) {
      stack.pop();
      continue;
    }
    if (match[1] !== undefined) {
      stack.push(match[1].match(/\bid="([^"]+)"/u)?.[1] ?? null);
      continue;
    }
    const expectedGroup = [...stack].reverse().map((id) => sectionByDetailsId[id]).find(Boolean);
    if (!expectedGroup) continue;
    const japaneseLabel = match[2].replace(/<[^>]+>/gu, '').trim();
    if (!japaneseLabel) continue;
    const englishLabel = translateEnglishLabel(japaneseLabel);
    const resolved = resolveSettingsSearchGroups(englishLabel);
    const expectedGroups = ['画像', '音声'].includes(japaneseLabel)
      ? ['model-profile', 'model'] : [expectedGroup];
    if (JSON.stringify(resolved) !== JSON.stringify(expectedGroups)) {
      misses.push({ japaneseLabel, englishLabel, expectedGroups, resolved });
    }
  }
  assert.deepEqual(misses, [], JSON.stringify(misses, null, 2));
});

test('検索中は該当detailsを展開し、検索解除で検索前の開閉状態を復元する', () => {
  const handlers = {};
  const input = { value: '', addEventListener: (name, callback) => { handlers[name] = callback; } };
  const status = { textContent: '' };
  const groups = Object.fromEntries(['general', 'model', 'tools', 'openapi', 'web-search', 'command', 'model-profile'].map((id) => [id, {
    open: true, scrollCount: 0, scrollOptions: [], scrollIntoView(options) { this.scrollCount += 1; this.scrollOptions.push(options); },
  }]));
  connectSettingsSearch({ input, status, groups });
  input.value = '埋め込みモデル'; handlers.input();
  assert.deepEqual(Object.fromEntries(Object.entries(groups).map(([id, item]) => [id, item.open])), {
    general: false, model: true, tools: false, openapi: false, 'web-search': false, command: false, 'model-profile': false,
  });
  assert.equal(groups.model.scrollCount, 1);
  assert.deepEqual(groups.model.scrollOptions, [{ block: 'start', behavior: 'smooth' }]);
  assert.match(status.textContent, /該当する設定/);
  input.value = ''; handlers.input();
  assert.ok(Object.values(groups).every((item) => item.open));
  assert.equal(status.textContent, '');
});

test('検索解除で検索前の文書スクロール位置を復元し、連続検索でも初期位置を保つ', () => {
  let handler;
  const input = { value: '', addEventListener: (_name, callback) => { handler = callback; } };
  const status = { textContent: '' };
  const scrollContainer = { scrollTop: 275 };
  const groups = Object.fromEntries(['general', 'model', 'tools', 'openapi', 'web-search', 'command', 'model-profile'].map((id) => [id, {
    open: false,
    scrollIntoView() { scrollContainer.scrollTop = 900 + id.length; },
  }]));
  connectSettingsSearch({ input, status, groups, scrollContainer });
  input.value = 'モデル'; handler();
  assert.notEqual(scrollContainer.scrollTop, 275, '検索先への移動で初期位置が変わります');
  input.value = 'OpenAPI'; handler();
  assert.notEqual(scrollContainer.scrollTop, 275, '連続検索は一時移動を維持します');
  input.value = ''; handler();
  assert.equal(scrollContainer.scrollTop, 275, '検索を解除すると検索開始前の位置へ戻ります');
});

test('文書scroll復元は開閉後の描画フレームで行い、新しい検索が始まれば古い復元を破棄する', () => {
  let handler;
  const frames = [];
  const input = { value: '', addEventListener: (_name, callback) => { handler = callback; } };
  const status = { textContent: '' };
  const scrollContainer = { scrollTop: 275 };
  const groups = Object.fromEntries(['general', 'model', 'tools', 'openapi', 'web-search', 'command', 'model-profile'].map((id) => [id, {
    open: false, scrollIntoView() { scrollContainer.scrollTop = 900 + id.length; },
  }]));
  connectSettingsSearch({ input, status, groups, scrollContainer, requestFrame: (callback) => frames.push(callback) });
  input.value = 'モデル'; handler();
  input.value = ''; handler();
  scrollContainer.scrollTop = 275 - 44;
  frames.shift()();
  assert.equal(scrollContainer.scrollTop, 275, 'scroll anchoring後の値を検索開始位置へ戻します');

  input.value = 'モデル'; handler();
  input.value = ''; handler();
  input.value = 'OpenAPI'; handler();
  const staleRestore = frames.shift();
  scrollContainer.scrollTop = 900 + 'openapi'.length;
  staleRestore();
  assert.equal(scrollContainer.scrollTop, 907, '古い解除frameが新しい検索位置を動かさないでください');
});

test('設定検索は実画面の文書scrollportへ復元規則を接続する', () => {
  const wiring = projectUi.match(/connectSettingsSearch\(\{[\s\S]*?\n\}\);/u)?.[0] ?? '';
  assert.match(wiring, /scrollContainer:\s*document\.scrollingElement/u,
    '仮想DOMだけでなくElectronの文書scrollportを渡してください');
  assert.match(wiring, /requestFrame:\s*\(callback\)\s*=>\s*scheduleSettingsFrame\(callback,[\s\S]*?window\.requestAnimationFrame\(run\)/u,
    '展開/折り畳み後にscroll anchoringが落ち着く表示frameで位置を戻してください');
  assert.match(wiring, /targets:\s*Object\.fromEntries/u, 'ラベル検索が実コントロールを特定できるようにしてください');
  assert.ok(wiring.includes("'gui-theme-select'"), 'Appearance／画面テーマ検索からテーマselectへEnterで移動できるようにしてください');
  assert.match(wiring, /model-profile-embedding-path/u);
  for (const target of ['gui-font-scale', 'gui-conversation-width', 'koboldcpp-build-request', 'model-profile-host',
    'model-profile-port', 'model-profile-protocol', 'mcp-prompts-open', 'mcp-resources-open',
    'command-policy-json', 'openapi-credential-scheme', 'openapi-operation-arguments']) {
    assert.ok(wiring.includes(`'${target}'`), `English localeの検索先controlが未接続です: ${target}`);
  }
});

test('検索解除時は検索開始前の設定タブへ戻してからスクロールを復元する', () => {
  let handler;
  let page = 'display';
  const input = { value: '', addEventListener: (_name, callback) => { handler = callback; } };
  const status = { textContent: '' };
  const scrollContainer = { scrollTop: 275 };
  const groups = { model: { open: false, scrollIntoView() { scrollContainer.scrollTop = 900; } } };
  const restored = [];
  connectSettingsSearch({ input, status, groups, scrollContainer,
    getNavigationState: () => page,
    restoreNavigationState: (previous) => { page = previous; restored.push(previous); },
    onGroupSelected: () => { page = 'model-connection'; } });
  input.value = 'モデル'; handler();
  assert.equal(page, 'model-connection');
  input.value = ''; handler();
  assert.equal(page, 'display');
  assert.deepEqual(restored, ['display']);
  assert.equal(scrollContainer.scrollTop, 275);
});

test('検索配置smokeは日本語接続先の実control矩形を測る', () => {
  const main = settingsSearchSmokeScript;
  assert.match(main, /name: 'active-connection-profile', query: 'ローカル接続プロファイル', target: 'model', control: 'model-profile-select'/u,
    'ローカル接続プロファイル検索ではsection見出しでなく実selectの矩形を測定してください');
});

test('動きを減らす設定中の検索移動はsmooth scrollを強制しない', () => {
  let handler;
  let reduceMotion = true;
  const input = { value: '', addEventListener: (_name, callback) => { handler = callback; } };
  const status = { textContent: '' };
  const groups = Object.fromEntries(['general', 'model', 'tools', 'openapi', 'web-search', 'command', 'model-profile'].map((id) => [id, {
    open: false, scrollOptions: [], scrollIntoView(options) { this.scrollOptions.push(options); },
  }]));
  connectSettingsSearch({ input, status, groups, reduceMotion: () => reduceMotion });
  input.value = 'モデル'; handler();
  assert.deepEqual(groups.model.scrollOptions, [{ block: 'start', behavior: 'instant' }]);
  reduceMotion = false;
  input.value = 'テーマ'; handler();
  assert.deepEqual(groups.general.scrollOptions, [{ block: 'start', behavior: 'smooth' }]);
});

test('検索sectionがネストしている場合は親も展開し、他の設定sectionは閉じる', () => {
  let handler;
  const input = { value: '', addEventListener: (_name, callback) => { handler = callback; } };
  const status = { textContent: '' };
  const groups = Object.fromEntries(['general', 'model', 'tools', 'openapi', 'web-search', 'command', 'model-profile'].map((id) => [id, {
    open: false, scrollIntoView() {},
  }]));
  connectSettingsSearch({ input, status, groups });
  input.value = '接続プロファイル'; handler();
  assert.equal(groups.model.open, true);
  assert.equal(groups['model-profile'].open, true);
  assert.equal(groups.general.open, false);
  assert.equal(groups.openapi.open, false);
});

test('検索結果の通知は指定されたロケールの翻訳関数を通る', () => {
  let handler;
  const input = { value: 'テーマ', addEventListener: (_name, callback) => { handler = callback; } };
  const status = { textContent: '' };
  const groups = { general: { open: false, scrollIntoView() {} } };
  const calls = [];
  connectSettingsSearch({ input, status, groups, translate: (text) => { calls.push(text); return `EN:${text}`; } });
  handler();
  assert.deepEqual(calls, ['該当する設定を表示しました。Enterキーで設定へ移動できます。']);
  assert.equal(status.textContent, 'EN:該当する設定を表示しました。Enterキーで設定へ移動できます。');
  input.value = 'unknown';
  handler();
  assert.equal(status.textContent, 'EN:該当する設定がありません。');
});

test('設定検索の失敗には未達の検査名を返す', () => {
  assert.throws(() => requireSettingsSearchSmoke({ available: true }), /settingsSearchLayoutValid/u);
});

test('検索描画の安定判定はスクロール・寸法・表示領域の変更を検出する', () => {
  const sample = { top: 10, height: 1000, width: 800, viewport: 600 };
  assert.equal(isStableSearchLayout(sample, { ...sample, top: 10.4 }), true);
  for (const change of [{ top: 12 }, { height: 1001 }, { width: 801 }, { viewport: 601 }]) {
    assert.equal(isStableSearchLayout(sample, { ...sample, ...change }), false);
  }
  assert.equal(isStableSearchLayout(null, sample), false);
});

test('非表示画面でネイティブスクロールが動かない場合も検索先を表示する', () => {
  const handlers = {};
  const input = { value: '', addEventListener: (name, callback) => { handlers[name] = callback; } };
  const scrollContainer = { clientHeight: 600, scrollTop: 40 };
  const group = { open: false, scrollIntoView() {}, getBoundingClientRect: () => ({ top: 700, height: 30 }) };
  connectSettingsSearch({ input, status: {}, groups: { 'web-search': group }, scrollContainer });
  input.value = 'Web検索設定';
  handlers.input();
  assert.equal(scrollContainer.scrollTop, 620);
});

test('狭い画面では長い検索先の先頭を固定検索欄の下へ移動する', () => {
  const handlers = {};
  const input = { value: 'Synthetic group', addEventListener: (name, callback) => { handlers[name] = callback; } };
  const scrollContainer = { clientHeight: 367, scrollTop: 1139 };
  const target = { scrollIntoView() {}, getBoundingClientRect: () => ({ top: 0, bottom: 299, height: 299 }) };
  connectSettingsSearch({ input, status: {}, groups: {}, scrollContainer, getScrollInset: () => 110,
    findEntries: () => [{ target }] });
  handlers.input();
  assert.equal(scrollContainer.scrollTop, 1019);
});

test('参照情報の描画後も選択した検索先を再表示する', async () => {
  const handlers = {};
  const input = { value: '', addEventListener: (name, callback) => { handlers[name] = callback; } };
  let scrolls = 0, resolveReferences;
  const target = { scrollIntoView() { scrolls++; } };
  connectSettingsSearch({ input, status: {}, groups: {}, findEntries: () => [{ target }],
    searchReferences: () => new Promise(resolve => { resolveReferences = resolve; }) });
  input.value = 'Synthetic unique';
  handlers.input();
  assert.equal(scrolls, 1);
  await Promise.resolve();
  resolveReferences([]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(scrolls, 2);
});
