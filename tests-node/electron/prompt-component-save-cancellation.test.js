import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { formatUiTranslation, localeData } from './renderer-test-localization.js';

class Control {
  constructor() { this.listeners = new Map(); this.disabled = false; this.open = false; this.value = ''; }
  addEventListener(type, fn) {
    const listeners = this.listeners.get(type) ?? new Set();
    listeners.add(fn); this.listeners.set(type, listeners);
  }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  emit(type) {
    const event = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    return Promise.all([...(this.listeners.get(type) ?? [])].map((fn) => fn(event)));
  }
  showModal() { this.open = true; }
  close() { this.open = false; void this.emit('close'); }
  focus() {}
  replaceChildren(...children) { this.options = [...children]; }
  append(child) { (this.options ??= []).push(child); }
}

async function startSave() {
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const body = source.slice(source.indexOf('async function reviewPromptComponents('), source.indexOf('async function openMstyPromptImport('));
  const names = ['promptComponentImportJson', 'promptComponentImportSummary', 'promptComponentImportStatus',
    'promptComponentImportDialog', 'promptComponentImportForm', 'promptComponentImportCancel', 'promptComponentImportSave', 'projectStatus'];
  const controls = Object.fromEntries(names.map((name) => [name, new Control()]));
  const pending = [];
  const context = { ...controls, document: { querySelector: () => new Control() }, translate: (value) => value, formatUiTranslation, localeData,
    promptComponentEditor: { load() {}, focus() {}, read: () => JSON.parse(controls.promptComponentImportJson.value) },
    formatUi: (parts, ...values) => String.raw({ raw: parts }, ...values),
    window: { ataraxia: { promptComponents: { saveImport: () => new Promise((resolve, reject) => { pending.push({ resolve, reject }); }) } } } };
  runInNewContext(body + '; globalThis.review = reviewPromptComponents;', context);
  const done = context.review('project', 'Example', new Control(), { components: [], catalog_fingerprint: 'test' }, true);
  const submitted = controls.promptComponentImportForm.emit('submit');
  return { controls, pending, done, submitted };
}

test('保存開始後は完了まで取消を受け付けず失敗後は取消できる', async () => {
  const { controls, pending, done, submitted } = await startSave();
  assert.equal(controls.promptComponentImportSave.disabled, true);
  assert.equal(controls.promptComponentImportCancel.disabled, true);
  await controls.promptComponentImportCancel.emit('click');
  await controls.promptComponentImportDialog.emit('cancel');
  assert.equal(controls.promptComponentImportDialog.open, true);
  assert.equal(controls.projectStatus.textContent, undefined);
  pending[0].reject(new Error('保存失敗'));
  await submitted;
  assert.equal(controls.promptComponentImportSave.disabled, false);
  assert.equal(controls.promptComponentImportCancel.disabled, false);
  await controls.promptComponentImportCancel.emit('click');
  await done;
  assert.equal(controls.promptComponentImportDialog.open, false);
});

test('保存中の二重送信を防ぎ成功後だけ画面を閉じる', async () => {
  const { controls, pending, done, submitted } = await startSave();
  await controls.promptComponentImportForm.emit('submit');
  await controls.promptComponentImportCancel.emit('click');
  assert.equal(pending.length, 1);
  assert.equal(controls.promptComponentImportDialog.open, true);
  pending[0].resolve({ component_count: 2 });
  await submitted;
  await done;
  assert.equal(controls.promptComponentImportDialog.open, false);
  assert.ok(controls.projectStatus.textContent.includes('2'));
});

test('プロンプト履歴の保存中は閉鎖を待ち失敗後に再操作できる', async () => {
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const body = source.slice(source.indexOf('async function openPromptVersionManager('), source.indexOf('async function loadGuiTheme('));
  const names = ['promptVersionTarget', 'promptVersionStatus', 'promptVersionSelect', 'promptVersionName',
    'promptVersionConfirmOverwrite', 'promptVersionRestore', 'promptVersionDialog', 'promptVersionSave',
    'promptVersionClose', 'promptVersionForm', 'promptVersionImport', 'promptVersionImportSelect',
    'promptVersionImportPreview', 'promptVersionImportSave', 'projectStatus'];
  const controls = Object.fromEntries(names.map((name) => [name, new Control()]));
  let rejectSave, resolveRestore;
  const context = { ...controls, translate: (value) => value, formatUiTranslation, localeData, formatUi: (parts, ...values) => String.raw({ raw: parts }, ...values),
    reactOptions: { update(select, rows) { select.options = rows; } },
    window: { ataraxia: { promptVersions: { list: async () => [], save: () => new Promise((_, reject) => { rejectSave = reject; }),
      restore: () => new Promise((resolve) => { resolveRestore = resolve; }) } } } };
  runInNewContext(body + '; globalThis.open = openPromptVersionManager;', context);
  const done = context.open('project', 'Example', new Control());
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(controls.promptVersionDialog.open, true);
  controls.promptVersionName.value = 'v1';
  const saving = controls.promptVersionSave.emit('click');
  assert.equal(controls.promptVersionClose.disabled, true);
  await controls.promptVersionClose.emit('click');
  await controls.promptVersionDialog.emit('cancel');
  assert.equal(controls.promptVersionDialog.open, true);
  rejectSave(new Error('保存失敗'));
  await saving;
  assert.equal(controls.promptVersionClose.disabled, false);
  controls.promptVersionSelect.value = 'v1';
  controls.promptVersionConfirmOverwrite.checked = true;
  const restoring = controls.promptVersionRestore.emit('click');
  assert.equal(controls.promptVersionClose.disabled, true);
  await controls.promptVersionClose.emit('click');
  assert.equal(controls.promptVersionDialog.open, true);
  resolveRestore();
  await restoring;
  assert.equal(controls.promptVersionClose.disabled, false);
  await controls.promptVersionClose.emit('click');
  await done;
  assert.equal(controls.promptVersionDialog.open, false);
});
