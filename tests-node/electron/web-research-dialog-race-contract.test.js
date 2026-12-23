import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const [renderer, smoke] = await Promise.all([
  readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
]);

test('Web検索dialogを閉じた後に遅れて返る検索・ページ読込結果を破棄する', () => {
  assert.match(renderer, /let webResearchRequestRevision = 0;/u,
    '非同期Web操作の世代をdialog表示期間と関連付けてください');
  assert.ok(/webSearchDialog\.addEventListener\('cancel',\s*invalidateWebResearchOperation\)/u.test(renderer),
    'Escapeによる取消時に実行中結果を無効化してください');
  assert.ok(/function invalidateWebResearchOperation\(\) \{[^}]*webResearchRequestRevision \+= 1;[^}]*web-search-submit[^}]*\.disabled = false;[^}]*updateWebActions\(\)/su.test(renderer),
    '取消後に検索buttonと結果操作状態を復帰してください');
  assert.ok(/webSearchForm\.addEventListener\('submit',[\s\S]{0,1000}const revision = \+\+webResearchRequestRevision;[\s\S]{0,900}if \(revision !== webResearchRequestRevision \|\| !webSearchDialog\.open\) return;/u.test(renderer),
    '検索結果の描画前に要求世代とdialog表示状態を確認してください');
  assert.ok(/webPageRead\.addEventListener\('click',[\s\S]{0,700}const revision = \+\+webResearchRequestRevision;[\s\S]{0,900}if \(revision !== webResearchRequestRevision \|\| !webSearchDialog\.open\) return;/u.test(renderer),
    'ページ読込結果の描画前にも要求世代とdialog表示状態を確認してください');
  assert.ok(smoke.includes('webResearchGuiResult'), 'GUI検索の既存受入れ経路を保持してください');
});

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((accept, decline) => { resolve = accept; reject = decline; });
  return { promise, resolve, reject };
}

function control(initial = {}) {
  const listeners = new Map();
  return { disabled: false, textContent: '', value: '', open: false, children: [], checked: false, ...initial,
    addEventListener(name, callback) { listeners.set(name, callback); },
    listener(name) { return listeners.get(name); },
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = [...children]; },
    querySelectorAll(selector) {
      return selector === 'input[type="checkbox"]:checked' ? this.children.filter((item) => item.checked) : [];
    },
    reportValidity() { return true; },
    showModal() { this.open = true; },
    close(value) { this.open = false; this.returnValue = value; },
    focus() { this.focused = true; },
  };
}

async function createWebResearchHarness({ getSettings = async () => ({ enabled: true }) } = {}) {
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const extract = (pattern, label) => {
    const handler = source.match(pattern)?.[0];
    assert.ok(handler, `実Rendererの${label}handlerを抽出できること`);
    return handler;
  };
  const handlers = [
    extract(/webSearchOpen\.addEventListener\('click', async \(\) => \{[\s\S]*?\n\}\);/u, 'dialog再表示'),
    extract(/webSearchForm\.addEventListener\('submit', async \(event\) => \{[\s\S]*?\n\}\);/u, '検索'),
    extract(/webPageRead\.addEventListener\('click', async \(\) => \{[\s\S]*?\n\}\);/u, 'ページ読込'),
    extract(/webSearchDialog\.addEventListener\('cancel', invalidateWebResearchOperation\);/u, 'Escape取消'),
    extract(/document\.querySelector\('#web-search-close'\)\.addEventListener\('click', \(\) => \{[\s\S]*?\n\}\);/u, '閉じる操作'),
  ];
  const invalidation = extract(/function invalidateWebResearchOperation\(\) \{[\s\S]*?\n\}/u, 'operation取消');
  const searchResult = deferred();
  const pageResult = deferred();
  const searchSubmit = control();
  const closeButton = control();
  const dialog = control();
  const searchForm = control();
  const results = control();
  const pagePreview = control();
  const query = control({ value: 'synthetic query' });
  const status = control();
  const pageRead = control();
  const resultsInsert = control();
  const pageInsert = control();
  const selectedWebResultIds = () => results.children.flatMap((label) => label.children)
    .filter((input) => input.checked).map((input) => input.value);
  const elements = new Map([
    ['#web-search-submit', searchSubmit], ['#web-search-close', closeButton],
  ]);
  const context = {
    webResearchRequestRevision: 0,
    currentWebResults: [],
    currentWebPage: undefined,
    selectedSession: { id: 'synthetic-session' },
    webSearchOpen: control(), webSearchSettingsOpen: control(), webSearchForm: searchForm, webSearchQuery: query,
    webSearchResults: results, webSearchDialog: dialog, webPagePreview: pagePreview,
    renderReactElements(target, elements) { if (elements.length === 0) target.replaceChildren(); },
    reactRuntime: { createElement() {}, CheckboxRows: {} },
    webResearchStatus: status, webPageRead: pageRead, webResultsInsert: resultsInsert,
    webPageInsert: pageInsert,
    conversationRequest: { value: 'draft' },
    window: { ataraxia: { webResearch: {
      getSettings,
      search: () => searchResult.promise,
      readPage: () => pageResult.promise,
    } } },
    document: { querySelector: (selector) => elements.get(selector) ?? null,
      createElement: () => control() },
    selectedWebResultIds,
    updateWebActions() {
      const selected = selectedWebResultIds();
      pageRead.disabled = selected.length !== 1;
      resultsInsert.disabled = selected.length === 0;
      pageInsert.disabled = !context.currentWebPage;
    },
    translate: (text) => text,
    formatUi: (strings, ...values) => strings.reduce((output, part, index) => output + part + (values[index] ?? ''), ''),
  };
  vm.runInNewContext(`var webResearchRequestRevision = 0; var currentWebResults = []; var currentWebPage;
    ${invalidation}
    ${handlers.join('\n')}
    globalThis.revision = () => webResearchRequestRevision;`, context);
  return { context, searchResult, pageResult, searchSubmit, closeButton, dialog, searchForm, results,
    pagePreview, status, pageRead };
}

for (const closeMode of ['Escape', '閉じるbutton']) {
  test(`検索中に${closeMode}でdialogを閉じて再表示した後も検索操作を再実行できる`, async () => {
    const harness = await createWebResearchHarness();
    harness.dialog.open = true;
    const search = harness.searchForm.listener('submit')({ preventDefault() {} });
    assert.equal(harness.searchSubmit.disabled, true);
    if (closeMode === 'Escape') {
      harness.dialog.listener('cancel')();
      harness.dialog.open = false;
    } else harness.closeButton.listener('click')();
    await harness.context.webSearchOpen.listener('click')();
    assert.equal(harness.dialog.open, true);
    assert.equal(harness.searchSubmit.disabled, false,
      '古い検索のfinallyに依存せず、dialog再表示時点で検索buttonを有効にしてください');
    harness.searchResult.resolve([{ id: 'late-result', title: 'Late result', url: 'https://example.invalid/' }]);
    await search;
    assert.equal(harness.results.children.length, 0, '閉じる前の検索結果を新しいdialogへ描画しないこと');
    assert.equal(harness.status.textContent, '', '古い結果で新しいdialogのstatusを上書きしないこと');
    assert.equal(harness.searchSubmit.disabled, false, '遅延した古い要求のfinallyが新UIを再び無効化しないこと');
  });
}

test('ページ読込中にEscapeで閉じて再表示した後は古い本文を表示しない', async () => {
  const harness = await createWebResearchHarness();
  harness.dialog.open = true;
  harness.context.currentWebResults = [{ id: 'selected-result', title: 'Selected', url: 'https://example.invalid/' }];
  const pageRead = harness.pageRead.listener('click')();
  harness.dialog.listener('cancel')();
  harness.dialog.open = false;
  await harness.context.webSearchOpen.listener('click')();
  harness.pageResult.resolve({ title: 'Late page', url: 'https://example.invalid/', text: 'stale body' });
  await pageRead;
  assert.equal(harness.pagePreview.textContent, '');
  assert.equal(harness.context.currentWebPage, undefined);
  assert.equal(harness.status.textContent, '');
});

test('再表示後の設定読込は前の画面の遅延応答で上書きしない', async () => {
  const old = deferred();
  let calls = 0;
  const harness = await createWebResearchHarness({ getSettings: () =>
    ++calls === 1 ? old.promise : Promise.resolve({ enabled: true }) });
  const first = harness.context.webSearchOpen.listener('click')();
  harness.closeButton.listener('click')();
  await harness.context.webSearchOpen.listener('click')();
  old.resolve({ enabled: false });
  await first;
  assert.equal(harness.searchSubmit.disabled, false);
  assert.equal(harness.context.webSearchQuery.disabled, false);
});
