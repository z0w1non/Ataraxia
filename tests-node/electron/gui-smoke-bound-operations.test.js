import test from 'node:test';
import { readFile as readSmokeSource } from 'node:fs/promises';

test('セッション切替の可視検証は対象依頼のロールだけを待機させる', async () => {
  const source = await readSmokeSource(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(source, /workflowGate\.matches\(input\)/u);
  assert.match(source, /createGuiSmokeWorkflowGate\('Synthetic workflow Session-switch request'\)/u);
});
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectConversationBranch, inspectExpandedComposer, inspectComposerSizing, inspectConversationPaging } from '../../src/electron/gui-smoke-conversation-checks.js';
import { assessGuiColorContrast } from '../../src/electron/gui-smoke-color-contrast.js';
import { assessGuiOperationCoverage } from '../../src/electron/gui-smoke-operation-audit.js';
import { inspectGuiSupplementalOperations, inspectGuiSettingsNavigation, assessGuiSettingsNavigation } from '../../src/electron/gui-smoke-supplemental-operations.js';
import { inspectKeyboardShortcutsDialog } from '../../src/electron/gui-smoke-keyboard-shortcuts.js';
import { createGuiObservedWait, createGuiSmokeBooleanWait, waitForGuiSmokeState } from '../../src/electron/gui-smoke-state-wait.js';
import { inspectCurrentModelComparisonControls } from '../../src/electron/gui-smoke-conversation-checks.js';

test('再描画された回答比較操作は依頼の識別と利用可能状態を検査する', () => {
  const previous = { document: globalThis.document, window: globalThis.window };
  const button = { dataset: { compareModelsEntryIndex: '2', compareModelsRequestId: 'request', icon: 'compare-text', tooltip: 'Compare' },
    getAttribute: () => 'Compare', disabled: false };
  const marked = [];
  try {
    globalThis.document = { querySelectorAll: () => [button] };
    globalThis.window = { __ataraxiaGuiSmokeMarkInspected: (...args) => marked.push(args) };
    inspectCurrentModelComparisonControls();
    assert.deepEqual(marked[0], [button, 'model-comparison-request-control', true]);
    button.dataset.compareModelsRequestId = '';
    assert.throws(inspectCurrentModelComparisonControls, /identify/u);
    assert.equal(marked.length, 1);
  } finally { Object.assign(globalThis, previous); }
});

test('GUI非同期状態はDOM通知で再読取し購読を解除する', async () => {
  const root = new EventTarget();
  let notify, disconnected = false, ready = false;
  class Observer {
    constructor(callback) { notify = callback; }
    observe() {}
    disconnect() { disconnected = true; }
  }
  const wait = createGuiObservedWait(waitForGuiSmokeState, { root, Observer });
  const pending = wait(async () => ready && { id: 'synthetic' });
  ready = true;
  notify();
  assert.deepEqual(await pending, { id: 'synthetic' });
  assert.equal(disconnected, true);
});

test('GUI状態待機は期限と条件評価失敗を呼出し元へ伝える', async () => {
  const timeout = createGuiObservedWait(async () => ({ matched: false }), { root: null });
  await assert.rejects(timeout(() => false, { message: 'synthetic timeout' }), /synthetic timeout/u);
  const failure = createGuiObservedWait(waitForGuiSmokeState, { root: null });
  await assert.rejects(failure(() => { throw new Error('synthetic failure'); }), /synthetic failure/u);
});

test('GUI真偽待機は通知時に成立し、期限未達はfalseを返して購読を解除する', async () => {
  let notify, disconnected = 0, ready = false;
  class Observer {
    constructor(callback) { notify = callback; }
    observe() {}
    disconnect() { disconnected++; }
  }
  const wait = createGuiSmokeBooleanWait(waitForGuiSmokeState, { root: {}, Observer });
  const pending = wait(() => ready, 1000);
  ready = true;
  notify();
  assert.equal(await pending, true);
  assert.equal(await wait(() => false, 0), false);
  await assert.rejects(wait(() => { throw new Error('synthetic'); }, 1000), /synthetic/u);
  assert.equal(disconnected, 3);
});

const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
const contrastSource = await readFile(new URL('../../src/electron/gui-smoke-color-contrast.js', import.meta.url), 'utf8').catch(() => '');

test('保存済み実行タイムラインは実キーで開閉して元のフォーカスを復元する', () => {
  assert.match(source, /workflowTimelineKeyboardOpened/u);
  assert.match(source, /workflowTimelineKeyboardClosed/u);
  assert.match(source, /while \(!timeline\.open && Date\.now\(\) < deadline\)/u);
  assert.match(source, /while \(state\.timeline\.open && Date\.now\(\) < deadline\)/u);
  assert.match(source, /workflowTimelineKeyboard[\s\S]{0,1800}sendInputEvent/u);
  assert.match(source, /inspectWaitingTimeline\.toString\(\)/u);
  assert.match(source, /inspectTimeline\(true\)/u);
  assert.match(source, /inspectTimeline\(false\)/u);
});

test('名前変更後の再生成されたプロジェクト操作を配布GUIの監査前に検査する', () => {
  const operation = source.indexOf('inspectRecreatedProjectControls.toString()');
  const coverage = source.indexOf('window.__ataraxiaGuiSmokeOperationCoverage?.()', operation);
  assert.ok(operation > 0 && coverage > operation);
});

test('英語GUIでも共有設定ナビゲーションの全検査を受け入れ条件にする', () => {
  const locale = source.slice(source.indexOf('async function runGuiLocaleSmoke()'));
  assert.match(locale, /inspectGuiSettingsNavigation\.toString\(\)/u);
  assert.match(locale, /assessGuiSettingsNavigation\.toString\(\)/u);
  assert.match(locale, /englishSettingsNavigationPassed/u);
});

test('英語GUIは共有追加操作を英語の参考文書名で検査する', () => {
  const locale = source.slice(source.indexOf('async function runGuiLocaleSmoke()'));
  assert.match(locale, /inspectGuiSupplementalOperations\.toString\(\)/u);
  assert.match(locale, /'reference-locale-smoke\.md'/u);
  assert.match(locale, /Object\.values\(englishSupplementalOperations\)\.every\(Boolean\)/u);
  assert.match(locale, /canContinueReporter\(continuationProject, selectedForContinuation\.dataset\.sessionId\)/u);
  assert.match(inspectGuiSupplementalOperations.toString(), /referenceName/u);
  assert.match(inspectGuiSupplementalOperations.toString(), /continuation\.disabled === !expectedContinuationAvailable/u);
});

test('セッション承認はメニューから開き保存後に閉じる', () => {
  const open = source.indexOf("approvalOpener.click()");
  const save = source.indexOf("document.querySelector('#command-approval-save').click()", open);
  const close = source.indexOf("document.querySelector('#command-approval-close').click()", save);
  assert.ok(open >= 0 && save > open && close > save);
  assert.match(source.slice(open, close), /approvalDialog\.open/u);
  assert.match(source.slice(close, close + 250), /!approvalDialog\.open/u);
});

test('ショートカットの閉じるボタンを操作して閉じることを確認する', async (t) => {
  const previous = globalThis.document;
  t.after(() => { if (previous === undefined) delete globalThis.document; else globalThis.document = previous; });
  let clicks = 0;
  const dialog = { open: true, matches: (selector) => selector === ':modal', close() { this.open = false; } };
  const button = { click() { clicks += 1; dialog.close(); } };
  globalThis.document = { querySelector: (selector) => selector === '#keyboard-shortcuts-dialog' ? dialog : button };
  assert.equal(await inspectKeyboardShortcutsDialog(async (predicate, options) => {
    assert.equal(options.timeoutMs, 3000);
    return Boolean(predicate());
  }), true);
  assert.equal(clicks, 1);
});

test('設定タブと開閉操作は全ページの表示・選択・復元を要求する', () => {
  const valid = { searchGroupTransparent: true, generationDisclosureOperated: true, resetCancelledWithoutChanges: true, modelConnectionFields: { editedAndRestored: true, saveFormAssociated: true, savedUnchanged: true, textModelCatalogOperated: true, runtimeSelectionIndependent: true }, pages: ['application', 'features', 'display', 'background', 'roleplay', 'structured-state', 'model-management', 'model-connection', 'media-generation', 'generation', 'mcp', 'command-policy', 'openapi', 'lan-web', 'web-search']
    .map((page) => ({ page, selected: true, exclusive: true, visible: true, disclosure: true })),
  restored: true, closed: true };
  assert.equal(assessGuiSettingsNavigation(valid), true);
  assert.equal(assessGuiSettingsNavigation({ ...valid, searchGroupTransparent: false }), false);
  assert.equal(assessGuiSettingsNavigation({ ...valid, resetCancelledWithoutChanges: false }), false);
  assert.equal(assessGuiSettingsNavigation({ ...valid, generationDisclosureOperated: false }), false);
  assert.equal(assessGuiSettingsNavigation({ ...valid, modelConnectionFields: { ...valid.modelConnectionFields, savedUnchanged: false } }), false);
  assert.equal(assessGuiSettingsNavigation({ ...valid, modelConnectionFields: { ...valid.modelConnectionFields, textModelCatalogOperated: false } }), false);
  assert.equal(assessGuiSettingsNavigation({ ...valid, modelConnectionFields: { ...valid.modelConnectionFields, runtimeSelectionIndependent: false } }), false);
  assert.equal(assessGuiSettingsNavigation({ ...valid, modelConnectionFields: { editedAndRestored: false, saveFormAssociated: true } }), false);
  for (const damage of [(value) => value.pages.pop(), (value) => { value.pages[0].visible = false; },
    (value) => { value.pages[1].disclosure = false; }, (value) => { value.restored = false; }]) {
    const value = structuredClone(valid);
    damage(value);
    assert.equal(assessGuiSettingsNavigation(value), false);
  }
  assert.match(inspectGuiSettingsNavigation.toString(), /#settings-content-title/u);
  assert.equal((source.match(/inspectGuiSettingsNavigation\.toString\(\)/gu) ?? []).length, 3);
});

test('追加操作の検査は非表示スモークに接続され、実操作と後始末を行う', () => {
  const probe = inspectGuiSupplementalOperations.toString();
  assert.match(source, /inspectGuiSupplementalOperations\.toString\(\)/u);
  assert.equal((source.match(/inspectGuiSupplementalOperations\.toString\(\)/gu) ?? []).length, 3);
  assert.match(source, /if \(!Object\.values\(supplementalOperationsAudit\)\.every\(Boolean\)\)/u);
  assert.match(probe, /recent\.querySelector\(':scope > summary'\)/u);
  assert.match(probe, /if \(!recentWasOpen\) recentSummary\?\.click\(\)/u);
  assert.match(probe, /recent\.open !== recentWasOpen\) recentSummary\?\.click\(\)/u);
  for (const selector of ['#skip-navigation-link', '#emoji-picker-open',
    '#conversation-attachment-pick', '#personal-memory-insert']) {
    assert.ok(probe.includes(`click('${selector}')`), selector);
  }
  assert.match(probe, /finally\s*\{[\s\S]*data-remove-reference-path[\s\S]*data-remove-workspace-media-path/u);
  assert.match(probe, /disabledWithDraft[\s\S]*__ataraxiaGuiSmokeMarkInspected/u);
});

test('操作監査は表示版と非表示版で共有し未検証の現行要素を拒否する', () => {
  const controls = [
    { operationState: 'visible', events: ['click'], inspections: [] },
    { operationState: 'closed-dialog', events: [], inspections: ['gui-smoke-closed-dialog'] },
  ];
  assert.equal(assessGuiOperationCoverage({ controlCount: 2, unverifiedCurrentControlCount: 0, controls }), true);
  assert.equal(assessGuiOperationCoverage({ controlCount: 2, unverifiedCurrentControlCount: 1, controls }), false);
  assert.equal(assessGuiOperationCoverage({ controlCount: 2, unverifiedCurrentControlCount: 0 }), false);
  assert.equal(assessGuiOperationCoverage({ controlCount: 2, unverifiedCurrentControlCount: 0,
    controls: [controls[0], { operationState: 'visible', events: ['focusin'], inspections: [] }] }), false);
  assert.equal(assessGuiOperationCoverage({ controlCount: 2, unverifiedCurrentControlCount: 0,
    controls: [controls[0]] }), false);
  assert.equal(assessGuiOperationCoverage({ controlCount: 0, unverifiedCurrentControlCount: 0 }), false);
  assert.equal(assessGuiOperationCoverage(null), false);
  assert.equal((source.match(/installGuiSmokeOperationAudit\.toString\(\)/gu) ?? []).length, 3);
});

test('配色検査は両テーマ・両画面・入力と文字と選択指標を共通検証する', () => {
  assert.match(contrastSource, /export async function inspectGuiColorContrast/u);
  for (const field of ['mainView', 'settingsView', 'darkMainView', 'darkSettingsView', 'textFailures', 'indicatorContrast', 'themeRestored']) {
    assert.ok(contrastSource.includes(field), field);
  }
  assert.equal((source.match(/inspectGuiColorContrast\.toString\(\)/gu) ?? []).length, 2);
});

test('配色検査は欠落・低コントラスト・復元失敗を拒否する', () => {
  const view = () => ({ controlCount: 2, visibleTextNodeCount: 3, failures: [], textFailures: [],
    indicatorContrast: { count: 1, failures: [] }, conversationIcons: [
      { id: 'settings-view-toggle', background: 'rgba(0, 0, 0, 0)', backgroundImage: 'none', hovered: false, active: false },
      { id: 'conversation-submit', background: 'rgba(0, 0, 0, 0)', backgroundImage: 'none', hovered: false, active: false }
    ] });
  const states = () => ({ normal: { visible: true, foreground: 'rgb(1, 2, 3)', background: 'rgb(4, 5, 6)', opacity: 1 },
    selected: { visible: true, foreground: 'rgb(7, 8, 9)', background: 'rgb(10, 11, 12)', selected: true },
    disabled: { visible: true, foreground: 'rgb(1, 2, 3)', background: 'rgb(4, 5, 6)', opacity: 0.5, disabled: true } });
  const audit = () => ({ mainView: view(), settingsView: view(), darkMainView: view(), darkSettingsView: view(),
    lightStates: states(), darkStates: states(),
    lightThemeApplied: true, darkThemeApplied: true, themeRestored: true, viewRestored: true });
  assert.equal(assessGuiColorContrast(audit()), true);
  for (const damage of [
    (value) => { delete value.darkSettingsView; },
    (value) => { value.mainView.failures.push({ ratio: 2 }); },
    (value) => { value.settingsView.textFailures.push({ ratio: 2 }); },
    (value) => { value.darkMainView.indicatorContrast.failures.push({ ratio: 1 }); },
    (value) => { value.darkSettingsView.indicatorContrast.count = 0; },
    (value) => { value.mainView.controlCount = 0; },
    (value) => { delete value.mainView.conversationIcons; },
    (value) => { value.darkMainView.conversationIcons[0].background = 'rgb(0, 0, 0)'; },
    (value) => { value.mainView.conversationIcons[0].backgroundImage = 'linear-gradient(red, blue)'; },
    (value) => { value.mainView.conversationIcons[0].id = 'other'; },
    (value) => { value.themeRestored = false; },
    (value) => { delete value.darkStates; },
  ]) {
    const value = audit();
    damage(value);
    assert.equal(assessGuiColorContrast(value), false);
  }
});

test('会話の追加読込は表示版と非表示版で同じ位置保持と末尾移動を検査する', () => {
  assert.match(inspectConversationPaging.toString(), /scrollPreserved[\s\S]*indexPreserved[\s\S]*movedToEnd/u);
  assert.equal((source.match(/inspectConversationPaging\.toString\(\)/gu) ?? []).length, 2);
});

test('Composer寸法検査は入力を復元し、表示版と非表示版で同じ契約を使う', () => {
  const originalEvent = globalThis.Event;
  const input = { value: 'original', dispatchEvent() {},
    getBoundingClientRect() { return { height: Math.min(6, 2 + this.value.split('\n').length - 1) }; },
    get clientHeight() { return 6; }, get scrollHeight() { return this.value.split('\n').length; } };
  const trigger = { get hidden() { return !input.value.includes('\n'); } };
  const documentRef = { documentElement: {}, querySelector: (selector) => selector === '#conversation-request' ? input : trigger };
  const style = { fontSize: '1px', minHeight: '3px', maxHeight: '10px', fieldSizing: 'content', overflowY: 'auto' };
  const result = inspectComposerSizing(documentRef, () => style);
  assert.equal(result.composerBoundedHeight, true);
  assert.equal(result.expansionHiddenForSingleLine, true);
  assert.equal(input.value, 'original');
  assert.equal(globalThis.Event, originalEvent);
  assert.equal((source.match(/inspectComposerSizing\.toString\(\)/gu) ?? []).length, 2);
});

test('Composerの表示寸法検査は自動サイズ・最小最大寸法・縦スクロールの退行を検出する', () => {
  const input = { value: 'original', dispatchEvent() {},
    getBoundingClientRect() { return { height: Math.min(10, 3 + this.value.split('\n').length - 1) }; },
    get clientHeight() { return 10; }, get scrollHeight() { return this.value.split('\n').length; } };
  const documentRef = { documentElement: {}, querySelector: (selector) => selector === '#conversation-request' ? input : {} };
  const valid = { fontSize: '1px', minHeight: '3px', maxHeight: '10px', fieldSizing: 'content', overflowY: 'auto' };
  assert.equal(inspectComposerSizing(documentRef, () => valid).composerBoundedHeight, true);
  for (const change of [{ fieldSizing: 'fixed' }, { minHeight: '2px' }, { maxHeight: '11px' }, { overflowY: 'hidden' }]) {
    assert.equal(inspectComposerSizing(documentRef, () => ({ ...valid, ...change })).composerBoundedHeight, false);
    assert.equal(input.value, 'original');
  }
});

test('会話smokeはpreset付きの対象依頼から分岐し、更新後も同じSession行の実行状態を待つ', () => {
  assert.ok(/closest\('li\[data-entry-kind="user_query"\]'\)[\s\S]{0,180}=== requestText/u.test(inspectConversationBranch.toString())
    && /inspectConversationBranch\.toString\(\)\}\)\([\s\S]{0,180}Synthetic GUI conversation request/u.test(source),
    'presetを設定して実行した依頼の行から分岐してください');
  assert.ok(/aria-busy'\)\s*!==\s*'false'/u.test(source),
    'Sessionへ戻る前に送信元Workflowの完了状態を待ってください');
});

test('保存後の候補検査は先頭依頼を使わず合成会話依頼と候補IDへ結び付ける', () => {
  assert.ok(/const persistedSmokeRequest\s*=\s*conversationAfterRename\.entries\.find\(\(entry\)\s*=>\s*entry\.kind\s*===\s*'user_query'\s*&&\s*entry\.body\s*===\s*'Synthetic GUI conversation request'\)/u.test(source));
  assert.ok(/candidate\.id\s*===\s*conversationResult\.candidateFavoriteId/u.test(source));
  assert.ok(/persistedSmokeRequest\?\.response_candidates/u.test(source));
});

test('閉じる操作後のfocus確認はBrowser dialogのclose処理完了を待つ', () => {
  assert.match(source, /inspectExpandedComposer\.toString\(\)/u);
  assert.match(inspectExpandedComposer.toString(), /while \(Date\.now\(\) < deadline && \(dialog\.open \|\| document\.activeElement !== expandButton\)\)/u);
  assert.ok(/autocompleteAcceptDeadline[\s\S]{0,360}document\.activeElement\s*!==\s*input/u.test(source));
  assert.ok(/conversationFocusDeadline[\s\S]{0,180}waitForDom\(\(\) => document\.activeElement\s*===\s*input/u.test(source));
});

test('会話スモークのDOM待機は操作より前に初期化し内側で再宣言しない', () => {
  const conversation = source.match(/const conversationResult = await mainWindow\.webContents\.executeJavaScript\([\s\S]*?\)\(\)`, true\);/u)?.[0];
  assert.ok(conversation);
  assert.equal((conversation.match(/const waitForDom =/gu) ?? []).length, 1);
  assert.ok(conversation.indexOf('const waitForDom =') < conversation.indexOf('await waitForDom('));
});

test('補完スモークは取消と古い候補の拒否後に固定時間を待たず操作結果を確認する', () => {
  const flow = source.match(/const autocompleteButton =[\s\S]*?const promptAutocompleteDetails =/u)?.[0];
  assert.ok(flow);
  assert.doesNotMatch(flow, /await new Promise\(\(resolve\) => setTimeout\(resolve, 20\)\);\s*autocompleteButton\.click/u);
  assert.match(flow, /waitForAutocompleteDom\([\s\S]*?autocompleteDialog\.open/u);
  assert.match(flow, /\$\{waitForGuiDomState\.toString\(\)\}/u);
  assert.match(flow, /autocompleteCancelPreservedDraft/u);
  assert.match(flow, /autocompleteStaleRejected/u);
  assert.match(flow, /autocompleteAccepted/u);
});
