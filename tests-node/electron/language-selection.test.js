import test from 'node:test';
import assert from 'node:assert/strict';
import { getLanguageChoices, resolveLanguageChoice, initializeLanguageSelection, connectSearchableLanguageSelect } from '../../src/electron/language-selection.js';

let mountedLists = 0;
const reactRuntime = {
  createElement(type, props, children) { return { type, props, children }; },
  flushSync(callback) { callback(); },
  createRoot(list) {
    mountedLists++;
    return { render(elements) {
      list.replaceChildren(...elements.map(({ props, children }) => {
        const option = list.ownerDocument.createElement('button');
        Object.assign(option, { id: props.id, type: props.type, tabIndex: props.tabIndex, textContent: children });
        option.dataset.languageValue = props['data-language-value'];
        option.setAttribute('role', props.role);
        option.setAttribute('aria-selected', props['aria-selected']);
        option.addEventListener('pointerdown', props.onPointerDown);
        option.addEventListener('click', props.onClick);
        return option;
      }));
    }, unmount() { list.replaceChildren(); } };
  },
};

class Element extends EventTarget {
  constructor(document) { super(); this.ownerDocument = document; this.dataset = {}; this.children = []; this.value = ''; }
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children = items; }
  setAttribute(name, value) { this[name] = value; }
  removeAttribute(name) { delete this[name]; }
  click() { this.dispatchEvent(new Event('click')); }
  setCustomValidity(value) { this.error = value; }
  reportValidity() { return !this.error; }
  after(...items) { this.afterItems = items; }
}
const document = {
  createElement() { return new Element(this); },
  querySelector() { return this.label; },
  label: {},
};

test('言語候補の一覧はReactで描画する', () => {
  const input = document.createElement();
  const list = document.createElement();
  list.id = 'react-language-choices';
  const previous = mountedLists;
  initializeLanguageSelection(input, list, 'ja', reactRuntime);
  assert.equal(mountedLists, previous + 1);
});

test('言語の表示名は画面言語に従い内部値は一定である', () => {
  const ja = getLanguageChoices('ja');
  const en = getLanguageChoices('en');
  assert.equal(resolveLanguageChoice('英語', ja), 'English');
  assert.equal(resolveLanguageChoice('Japanese', en), 'Japanese');
  assert.equal(resolveLanguageChoice('unknown', ja), undefined);
  assert.deepEqual(ja.map((item) => item.value), en.map((item) => item.value));
});

test('翻訳先は一覧の値だけを返す', () => {
  const input = document.createElement();
  input.dataset.selectionError = '一覧から選択';
  const list = document.createElement();
  const selection = initializeLanguageSelection(input, list, 'ja', reactRuntime);
  selection.select('Japanese');
  assert.equal(selection.read(), 'Japanese');
  input.value = '自由入力';
  input.dispatchEvent(new Event('input'));
  assert.equal(selection.validate(), false);
  assert.equal(input.error, '一覧から選択');
  assert.equal(selection.read(), undefined);
  assert.ok(list.children.every((item) => item.dataset.languageValue));
});

test('設定の言語検索は選択肢の内部値を変更時だけ配送する', () => {
  const previous = globalThis.MutationObserver;
  globalThis.MutationObserver = class { observe() {} };
  try {
    const select = document.createElement();
    select.id = 'language';
    select.value = 'Japanese';
    select.options = [{ value: 'Japanese', textContent: '日本語' }, { value: 'English', textContent: '英語' }];
    let changes = 0;
    select.addEventListener('change', () => changes++);
    const controller = connectSearchableLanguageSelect(select, '一覧から選択', reactRuntime);
    const [input] = select.afterItems;
    assert.equal(select.hidden, true);
    assert.equal(input.value, '日本語');
    input.value = '不明';
    input.dispatchEvent(new Event('change'));
    assert.equal(changes, 0);
    assert.equal(input.error, '一覧から選択');
    input.value = '英語';
    input.dispatchEvent(new Event('change'));
    assert.equal(select.value, 'English');
    assert.equal(changes, 1);
    select.value = 'Japanese';
    controller.sync();
    assert.equal(input.value, '日本語');
  } finally { globalThis.MutationObserver = previous; }
});

test('言語候補は共有リストボックスで検索し候補のクリックで内部値を選ぶ', () => {
  const previous = globalThis.MutationObserver;
  globalThis.MutationObserver = class { observe() {} };
  try {
    const select = document.createElement();
    select.id = 'language';
    select.value = 'Japanese';
    select.options = [{ value: 'Japanese', textContent: '日本語' }, { value: 'English', textContent: '英語' }];
    connectSearchableLanguageSelect(select, '一覧から選択', reactRuntime);
    const [input, list] = select.afterItems;
    assert.equal(list.role, 'listbox');
    input.value = '英';
    input.dispatchEvent(new Event('input'));
    assert.equal(list.hidden, false);
    assert.equal(list.children.length, 1);
    list.children[0].dispatchEvent(new Event('click'));
    assert.equal(select.value, 'English');
    assert.equal(list.hidden, true);
  } finally { globalThis.MutationObserver = previous; }
});

test('言語候補は矢印とEnterで選択しEscapeで閉じる', () => {
  const input = document.createElement();
  const list = document.createElement();
  list.id = 'choices';
  const selection = initializeLanguageSelection(input, list, 'ja', reactRuntime);
  const key = (value) => {
    const event = new Event('keydown', { cancelable: true });
    Object.defineProperty(event, 'key', { value });
    input.dispatchEvent(event);
    return event;
  };
  input.value = '日本';
  input.dispatchEvent(new Event('input'));
  assert.equal(list.hidden, false);
  assert.equal(key('ArrowDown').defaultPrevented, true);
  assert.equal(key('Enter').defaultPrevented, true);
  assert.equal(selection.read(), 'Japanese');
  assert.equal(list.hidden, true);
  input.dispatchEvent(new Event('focus'));
  key('Escape');
  assert.equal(list.hidden, true);
});
