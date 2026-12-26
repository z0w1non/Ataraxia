import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { formatUiTranslation, localeData } from './renderer-test-localization.js';

const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const handler = source.match(/quickRequestPicker\.addEventListener\('change', async \(\) => \{[\s\S]*?\n\}\);/u)?.[0];
assert.ok(handler, 'Quick Request pickerの実change handlerを取得できること');

function deferred() {
  let resolve;
  const promise = new Promise((accept) => { resolve = accept; });
  return { promise, resolve };
}

function createHarness() {
  const pendingFields = deferred();
  const template = { id: 'request-a', request: 'For {{project}}, inspect {{topic}}' };
  const listeners = {};
  const dialog = { open: false, showModal() { this.open = true; } };
  const inserted = [];
  const sandbox = {
    quickRequestPicker: { value: template.id, hidden: false, focus() {},
      addEventListener(name, callback) { listeners[name] = callback; } },
    quickRequestCatalogs: new Map([['Project A', [template]]]),
    selectedSession: { projectName: 'Project A', id: 'session-a', title: 'Session A' },
    sessionSelectionRevision: 7,
    conversationRequest: { focus() {} },
    pendingQuickRequest: undefined,
    quickRequestVariablesDialog: dialog,
    quickRequestVariableFields: { querySelector: () => ({ focus() {} }) },
    projectStatus: { textContent: '' },
    clearQuickRequestVariableForm() {},
    insertQuickRequest: async (...args) => { inserted.push(args); },
    translate: (value) => value,
    window: { ataraxia: { quickRequests: { getVariables: () => pendingFields.promise } } },
  };
  vm.runInNewContext(handler, sandbox);
  return { pendingFields, listeners, dialog, sandbox, inserted };
}

test('変数定義の取得中にSessionが切り替わったら旧Quick Request dialogを開かない', async () => {
  const harness = createHarness();
  const changing = harness.listeners.change();
  harness.sandbox.sessionSelectionRevision += 1;
  harness.sandbox.selectedSession = { projectName: 'Project B', id: 'session-b', title: 'Session B' };
  harness.pendingFields.resolve([{ name: 'topic', label: 'Topic', type: 'text', required: true }]);
  await changing;

  assert.equal(harness.dialog.open, false, '古いSessionのtemplateに基づく変数dialogを表示しないこと');
  assert.equal(harness.sandbox.pendingQuickRequest, undefined, '古いtemplateをpendingとして保持しないこと');
  assert.deepEqual(harness.inserted, [], '切替後のSessionへ旧templateを挿入しないこと');
});

test('変数不要のQuick Requestでも変数定義の取得中に切り替わったら挿入しない', async () => {
  const harness = createHarness();
  const changing = harness.listeners.change();
  harness.sandbox.sessionSelectionRevision += 1;
  harness.sandbox.selectedSession = { projectName: 'Project B', id: 'session-b', title: 'Session B' };
  harness.pendingFields.resolve([]);
  await changing;

  assert.deepEqual(harness.inserted, [], '切替後に旧templateの展開処理を呼ばないこと');
  assert.equal(harness.dialog.open, false);
});

test('template展開の待機中にSessionが切り替わったらComposerを書き換えない', async () => {
  const expand = deferred();
  const sourceFunction = source.match(/async function insertQuickRequest\(template, values,[\s\S]*?\n\}/u)?.[0];
  assert.ok(sourceFunction, '実Quick Request挿入関数を取得できること');
  const sandbox = {
    sessionSelectionRevision: 11,
    selectedSession: { projectName: 'Project A', id: 'session-a' },
    localQuickRequestContext: () => ({ project: 'Project A' }),
    window: { ataraxia: { quickRequests: { expand: () => expand.promise } } },
    conversationRequest: { value: 'Session B draft', dispatchEvent() { this.dispatched = true; },
      setSelectionRange() { this.selectionChanged = true; }, focus() { this.focused = true; } },
    Event,
  };
  vm.runInNewContext(sourceFunction, sandbox);
  const expectedSelection = sandbox.selectedSession;
  const inserting = sandbox.insertQuickRequest({ request: 'For {{project}}' }, {}, sandbox.sessionSelectionRevision, expectedSelection);
  sandbox.sessionSelectionRevision += 1;
  sandbox.selectedSession = { projectName: 'Project B', id: 'session-b' };
  expand.resolve('For Project A');

  assert.equal(await inserting, false, '古いSelectionの展開結果を破棄すること');
  assert.equal(sandbox.conversationRequest.value, 'Session B draft', '新Sessionの下書きを保持すること');
  assert.equal(sandbox.conversationRequest.dispatched, undefined, '入力変更イベントを発火しないこと');
  assert.equal(sandbox.conversationRequest.focused, undefined, '別SessionのComposerへfocusを奪わないこと');
});

function createMstyImportHarness({ failSave = false } = {}) {
  const importer = source.match(/async function openMstyPromptImport\(projectName, trigger\) \{[\s\S]*?\n\}/u)?.[0];
  assert.ok(importer, '実Msty取込handlerを取得できること');
  const listeners = new Map();
  const removedListeners = [];
  const imported = { id: 'msty-user', name: 'Imported request', request: 'For {{project}}' };
  const cached = new Map([['Project', [{ id: 'old', name: 'Old', request: 'Old request' }]]]);
  const dialog = { open: false, showModal() { this.open = true; }, close() { this.open = false; }, removeEventListener() {} };
  const preview = { status: 'preview', fingerprint: 'a'.repeat(64),
    catalog: { prompt_components: [], quick_requests: [imported], response_refinements: [] },
    imported: { prompt_components: [], quick_requests: [imported], response_refinements: [] }, ignored_files: [] };
  const sandbox = {
    quickRequestCatalogs: cached, formatUiTranslation, localeData,
    trigger: { disabled: false, focus() {} },
    mstyImportDialog: dialog,
    mstyImportJson: { value: '', focus() {} },
    mstyImportSummary: { textContent: '' },
    mstyImportStatus: { textContent: '' },
    projectStatus: { textContent: '' },
    reportProjectOperationFailure(message) { sandbox.projectFailure = message; },
    mstyImportSave: { disabled: false },
    mstyImportForm: {
      addEventListener(name, callback) { listeners.set(`form:${name}`, callback); },
      removeEventListener(name) { removedListeners.push(`form:${name}`); },
    },
    mstyImportCancel: {
      addEventListener(name, callback) { listeners.set(`cancel:${name}`, callback); },
      removeEventListener(name) { removedListeners.push(`cancel:${name}`); },
    },
    window: { ataraxia: { mstyPrompts: {
      previewImport: async () => preview,
      saveImport: async (value) => {
        sandbox.savedCatalog = value.catalog;
        if (failSave) throw new Error('synthetic save failure');
        return { prompt_component_count: 0, quick_request_count: value.catalog.quick_requests.length,
          response_refinement_count: 0, quick_requests: value.catalog.quick_requests.map(({ id, name, request }) => ({ id, name: name.trim(), request })) };
      },
    } } },
    translate: (value) => value,
    formatUi(strings, ...values) { return strings.reduce((result, part, index) => result + part + (values[index] ?? ''), ''); },
  };
  vm.runInNewContext(`${importer}\nglobalThis.openMstyPromptImport = openMstyPromptImport;`, sandbox);
  return { sandbox, listeners, removedListeners, cached, imported, dialog };
}

test('Msty取込保存後はQuick Request pickerのproject cacheへ即時反映する', async () => {
  const harness = createMstyImportHarness();
  const opening = harness.sandbox.openMstyPromptImport('Project', harness.sandbox.trigger);
  await new Promise((resolve) => setImmediate(resolve));
  const reviewed = JSON.parse(harness.sandbox.mstyImportJson.value);
  reviewed.quick_requests[0].name = ' Imported request ';
  reviewed.quick_requests[0].unexpected = 'discarded';
  harness.sandbox.mstyImportJson.value = JSON.stringify(reviewed);
  await harness.listeners.get('form:submit')({ preventDefault() {} });
  await opening;

  assert.deepEqual(JSON.parse(JSON.stringify(harness.cached.get('Project'))), [harness.imported],
    'MstyのQuick Requestを保存した直後にPicker用cacheへ反映してください');
  assert.equal(harness.dialog.open, false);
  assert.ok(harness.removedListeners.includes('form:submit'));
});

test('Msty取込保存に失敗した時はQuick Request picker cacheを変更しない', async () => {
  const harness = createMstyImportHarness({ failSave: true });
  const opening = harness.sandbox.openMstyPromptImport('Project', harness.sandbox.trigger);
  await new Promise((resolve) => setImmediate(resolve));
  await harness.listeners.get('form:submit')({ preventDefault() {} });
  await opening;

  assert.deepEqual(JSON.parse(JSON.stringify(harness.cached.get('Project'))), [
    { id: 'old', name: 'Old', request: 'Old request' },
  ], '保存に失敗した未確定catalogをPicker用cacheに反映しないこと');
  assert.equal(harness.dialog.open, true, '保存失敗を修正できるよう確認dialogを維持すること');
  assert.match(harness.sandbox.mstyImportStatus.textContent, /JSONまたはプロンプト内容/u);
});
