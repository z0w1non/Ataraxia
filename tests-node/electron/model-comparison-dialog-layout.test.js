import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const [html, css, renderer] = await Promise.all([
  readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
]);

test('モデル比較の終了後は再描画された同じ依頼の操作へフォーカスを戻す', () => {
  assert.match(renderer, /connectDialogFocusReturn\(modelComparisonDialog, resolveModelComparisonFocus\)/u);
  assert.match(renderer, /modelComparisonFocusRequestId = entry\.entry_id/u);
  assert.match(renderer, /const origin = resolveModelComparisonFocus\(\) \?\? pending\.origin/u);
});

test('接続設定の遅延応答は切替後や新しい比較画面を上書きしない', async () => {
  const requests = [];
  let opened = 0, cleared = 0;
  const context = {
    selectedSession: { projectName: 'A', id: 'one' }, sessionSelectionRevision: 1,
    currentConversation: { entries: [{ turn_status: 'completed', entry_id: 'q',
      response_candidates: [{ id: 'a', response_text: 'answer' }], active_candidate_id: 'a' }] },
    modelComparisonProfiles: { replaceChildren() { cleared++; }, addEventListener() {} },
    renderReactElements(target, elements) { if (elements.length === 0) target.replaceChildren(); },
    reactRuntime: { createElement() {}, CheckboxRows: {} },
    modelComparisonStatus: {}, modelComparisonDialog: { showModal() { opened++; } },
    modelComparisonCancel: { focus() {} }, updateModelComparisonSelection() {}, translate: (s) => s,
    window: { ataraxia: { models: { getSettings: () => new Promise((resolve, reject) => requests.push({ resolve, reject })) } } },
  };
  const start = renderer.indexOf('async function openModelComparison(');
  const end = renderer.indexOf('async function cancelModelComparison(', start);
  runInNewContext('let modelComparisonOpenRevision = 0, pendingModelComparison;'
    + renderer.slice(start, end) + '; globalThis.open = openModelComparison;', context);
  const button = { dataset: { compareModelsEntryIndex: '0' } };
  const old = context.open(button);
  context.sessionSelectionRevision++;
  context.selectedSession = { projectName: 'B', id: 'two' };
  requests[0].resolve({ connection_profiles: [] });
  await old;
  assert.equal(opened, 0);
  const first = context.open(button), second = context.open(button);
  requests[2].resolve({ connection_profiles: [] });
  await second;
  requests[1].reject(new Error('stale'));
  await first;
  assert.equal(opened, 1);
  assert.equal(context.modelComparisonStatus.textContent, '');
  assert.equal(cleared, 3);
});

test('狭いdialogでモデル比較checkboxを縮退させず、全幅のlabelで選べる', () => {
  assert.match(html, /id="model-comparison-profiles"/u);
  assert.match(renderer, /renderReactElements\(modelComparisonProfiles,[\s\S]{0,150}CheckboxRows/u);
  const profileRule = css.match(/#model-comparison-profiles label\s*\{([^}]+)\}/u)?.[1] ?? '';
  assert.match(profileRule, /display:\s*grid/u);
  assert.match(profileRule, /grid-template-columns:\s*[^;]*minmax\(0,\s*1fr\)/u);
  assert.match(profileRule, /min-height:\s*44px/u);
  const sharedCheckboxRule = css.match(/input\.ui-input\[type="checkbox"\]\s*\{([^}]+)\}/u)?.[1] ?? '';
  assert.match(sharedCheckboxRule, /width:\s*1\.25rem/u,
    'モデル比較の選択欄も個別上書きでなく共有checkbox寸法を使ってください');
});
