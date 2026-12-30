import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { connectDisplaySettingsPreview } from '../../src/electron/display-settings-preview.js';
import { connectMediaDirectoryEditor } from '../../src/electron/media-directory-editor.js';
import { mediaInputSchemas } from '../../src/electron/media-input-schemas.js';
import { connectStructuredJsonForm, refreshStructuredJsonForm } from '../../src/electron/structured-json-form.js';

test('メディア導入とサービス操作は意味に対応する異なる図柄を表示する', async () => {
  const read = path => readFile(new URL(path, import.meta.url), 'utf8');
  const html = await read('../../src/electron/index.html');
  const css = await read('../../src/electron/styles.css');
  const expected = {
    'managed-media-check': 'document-check', 'managed-media-install': 'download',
    'managed-media-repair': 'package-repair', 'comfy-backend-status': 'service-status',
    'comfy-backend-start': 'play', 'comfy-backend-stop': 'stop', 'comfy-backend-restart': 'refresh',
  };
  const drawings = new Set();
  for (const [id, icon] of Object.entries(expected)) {
    const button = [...html.matchAll(/<button\b[^>]*>/gu)].map(match => match[0])
      .find(tag => tag.includes(`id="${id}"`));
    assert.ok(button?.includes(`data-icon="${icon}"`), id);
    assert.ok(css.includes(`button[data-icon="${icon}"] { --ui-action-mask:`), icon);
    const svg = await read(`../../assets/ui-icons/${icon}.svg`);
    assert.match(svg, /<svg\b/u);
    drawings.add(svg);
  }
  assert.equal(drawings.size, Object.keys(expected).length);
});

test('表示サンプルは設定値を反映し、動きの抑制時は全文を表示する', () => {
  const controls = new Map();
  const properties = new Map(), events = new Map();
  const node = () => ({ dataset: {}, style: { setProperty: (key, value) => properties.set(key, value) },
    classList: { remove() {}, add() {} }, textContent: 'Sample answer',
    getAttribute() { return 'Preview'; }, setAttribute() {},
    addEventListener(name, callback) { events.set(name, callback); } });
  const root = node(), answer = node(), conversation = node(), button = node();
  const local = new Map([['.display-preview-answer', answer], ['.display-preview-conversation', conversation], ['button', button]]);
  root.querySelector = selector => {
    if (!local.has(selector)) local.set(selector, node());
    return local.get(selector);
  };
  root.querySelectorAll = () => [];
  const doc = { querySelector: selector => {
    if (selector === '#display-settings-preview') return root;
    if (!controls.has(selector)) controls.set(selector, { value: '100', checked: false });
    return controls.get(selector);
  }, addEventListener(name, callback) { events.set(name, callback); } };
  const preview = connectDisplaySettingsPreview({ document: doc, translate: value => value });
  controls.get('#gui-font-scale').value = '120';
  controls.get('#gui-conversation-width').value = '75';
  controls.get('#gui-reduce-motion').checked = true;
  preview.update();
  assert.equal(properties.get('--preview-font-size'), '16.8px');
  assert.equal(properties.get('--preview-max-width'), '54ch');
  assert.equal(root.dataset.reduceMotion, 'true');
  events.get('click')();
  assert.equal(answer.textContent, 'Sample answer');
});

test('保存先編集は選択と保存を分け、重複したパスを送信しない', async () => {
  class Element {
    constructor() { this.children = []; this.listeners = new Map(); this.value = ''; }
    append(...items) { this.children.push(...items); }
    replaceChildren(...items) { this.children = items; }
    setAttribute() {}
    addEventListener(name, fn) { this.listeners.set(name, fn); }
    dispatchEvent(event) { this.listeners.get(event.type)?.(event); }
    before(element) { this.host = element; }
  }
  const originalObserver = globalThis.MutationObserver;
  globalThis.MutationObserver = class { observe() {} };
  try {
    const input = new Element();
    input.ownerDocument = { createElement: () => new Element() };
    input.value = '[]';
    let submitted = 0;
    input.addEventListener('change', () => submitted++);
    connectMediaDirectoryEditor({ input, choose: async () => 'C:\\Models', translate: value => value });
    const [rows, add, browse, save, status] = input.host.children;
    await browse.listeners.get('click')();
    assert.equal(rows.children.length, 1);
    assert.equal(submitted, 0);
    await browse.listeners.get('click')();
    save.listeners.get('click')();
    assert.equal(submitted, 0);
    assert.match(status.textContent, /絶対パス/u);
    rows.children[1].children[2].listeners.get('click')();
    save.listeners.get('click')();
    assert.equal(submitted, 1);
    assert.deepEqual(JSON.parse(input.value), ['C:\\Models']);
    assert.equal(typeof add.listeners.get('click'), 'function');
  } finally { globalThis.MutationObserver = originalObserver; }
});

test('メディア入力スキーマは用途別の項目と音声種別を保持する', () => {
  assert.equal(mediaInputSchemas['image-goal-plan'].fields.items.item.type, 'object');
  const request = mediaInputSchemas['mixed-goal-plan'].fields.items.item.fields({ kind: 'audio' }).request;
  const audio = request.fields({ type: 'speech' });
  assert.deepEqual(audio.type.enum, ['music', 'effect', 'speech']);
  assert.equal(audio.settings.type, 'array');
  assert.equal(mediaInputSchemas['music-score'].item.fields.key.nullable, true);
});

test('構造化フォームは数値の編集と外部更新を元の入力へ反映する', () => {
  class Element {
    constructor(tag = '') { this.tagName = tag.toUpperCase(); this.children = []; this.listeners = new Map(); }
    focus() { this.focused = true; }
    append(...items) { this.children.push(...items); }
    replaceChildren(...items) { this.children = items; }
    setAttribute() {}
    addEventListener(name, fn) { this.listeners.set(name, fn); }
    dispatchEvent(event) { this.listeners.get(event.type)?.(event); }
  }
  const originalObserver = globalThis.MutationObserver;
  globalThis.MutationObserver = class { observe() {} };
  try {
    const doc = { createElement: tag => new Element(tag), createTextNode: text => ({ text }) };
    const field = new Element('div'), input = new Element('textarea');
    input.ownerDocument = doc; input.parentElement = field; input.value = '{"count":2}';
    connectStructuredJsonForm({ input, schema: { type: 'object', fields: {
      count: { type: 'integer', label: 'Count', min: 0, max: 10 }
    } } });
    const findNumber = node => node.type === 'number' ? node : node.children?.map(findNumber).find(Boolean);
    let number = findNumber(field);
    assert.equal(number.value, 2);
    number.value = '4'; number.validity = { valid: true }; number.dispatchEvent({ type: 'input' });
    assert.deepEqual(JSON.parse(input.value), { count: 4 });
    input.value = '{"count":7}'; refreshStructuredJsonForm(input);
    number = findNumber(field); assert.equal(number.value, 7);
    input.value = '{'; refreshStructuredJsonForm(input);
    assert.equal(findNumber(field), undefined);
    const host = field.children[0], mode = host.children[0], editor = host.children[1], status = host.children[3];
    assert.equal(input.hidden, true);
    mode.dispatchEvent({ type: 'click' });
    assert.equal(input.hidden, false); assert.equal(editor.hidden, true);
    mode.dispatchEvent({ type: 'click' });
    assert.equal(input.hidden, false); assert.equal(status.hidden, false);
    input.value = '{"count":6}'; input.dispatchEvent({ type: 'input' });
    mode.dispatchEvent({ type: 'click' });
    assert.equal(input.hidden, true); assert.equal(editor.hidden, false);
    assert.equal(findNumber(field).value, 6);
  } finally { globalThis.MutationObserver = originalObserver; }
});
