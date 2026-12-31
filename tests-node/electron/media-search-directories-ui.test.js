import test from 'node:test';
import assert from 'node:assert/strict';
import { connectMediaSearchDirectories } from '../../src/electron/media-search-directories-ui.js';

test('探索先の追加と除外は絶対パスを検証し変更を通知する', async t => {
  const previousObserver = globalThis.MutationObserver;
  globalThis.MutationObserver = class { observe() {} };
  t.after(() => { if (previousObserver === undefined) delete globalThis.MutationObserver; else globalThis.MutationObserver = previousObserver; });
  class Element {
    constructor(tag) { this.tag = tag; this.children = []; this.listeners = new Map(); this.attributes = {}; }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    setAttribute(key, value) { this.attributes[key] = value; }
    addEventListener(key, fn) { this.listeners.set(key, fn); }
    dispatchEvent(event) { this.listeners.get(event.type)?.(event); }
    before(element) { this.previous = element; }
  }
  const doc = { createElement: tag => new Element(tag) };
  const input = new Element('input'); input.ownerDocument = doc; input.value = '[]';
  let changes = 0, chosen = 'C:\\Models';
  const opened = [];
  input.addEventListener('change', () => changes++);
  const ui = connectMediaSearchDirectories({ input, choose: async () => chosen, translate: value => value,
    open: (index, path) => opened.push([index, path]) });
  const [, add, list, status] = input.previous.children;
  await add.listeners.get('click')();
  assert.deepEqual(JSON.parse(input.value), ['C:\\Models']); assert.equal(changes, 1);
  await add.listeners.get('click')();
  assert.equal(changes, 1); assert.match(status.textContent, /重複/u);
  chosen = 'relative'; await add.listeners.get('click')(); assert.equal(changes, 1);
  input.disabled = true; chosen = 'D:\\Models'; await add.listeners.get('click')(); assert.equal(changes, 1);
  input.disabled = false;
  list.children[0].children.find(child => child.attributes['data-icon'] === 'folder-open').listeners.get('click')();
  assert.deepEqual(opened, [[0, 'C:\\Models']]);
  list.children[0].children.find(child => child.attributes['data-icon'] === 'remove-directory-reference').listeners.get('click')();
  assert.deepEqual(JSON.parse(input.value), []); assert.equal(changes, 2);
  input.value = JSON.stringify(['D:\\Models']); ui.sync(); assert.equal(list.children.length, 1);
  ui.setStandardDirectories(['C:\\Standard']);
  assert.equal(list.children[0].children.find(child => child.attributes.role === 'img').attributes['aria-label'], '標準');
  list.children[0].children.find(child => child.attributes['data-icon'] === 'folder-open').listeners.get('click')();
  assert.deepEqual(opened[1], [-1, 'C:\\Standard']);
  assert.equal(list.children[1].children.some(child => child.attributes['data-icon'] === 'remove-directory-reference'), true);
});
