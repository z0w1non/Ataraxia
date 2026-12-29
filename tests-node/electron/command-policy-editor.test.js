import test from 'node:test';
import assert from 'node:assert/strict';
import { connectCommandPolicyEditor } from '../../src/electron/command-policy-editor.js';

class Element extends EventTarget {
  constructor(document) { super(); this.ownerDocument = document; this.children = []; this.value = ''; }
  append(...children) { this.children.push(...children); }
  before(node) { this.previousSibling = node; }
  replaceChildren(...children) { this.children = children; }
  setAttribute() {}
  get lastElementChild() { return this.children.at(-1); }
  querySelector(tag) {
    for (const child of this.children) {
      if (child.tag === tag) return child;
      const found = child.querySelector(tag);
      if (found) return found;
    }
    return null;
  }
  focus() { this.ownerDocument.focused = this; }
}

function setup() {
  const document = { createElement(tag) { const element = new Element(this); element.tag = tag; return element; } };
  const container = document.createElement('div');
  const json = document.createElement('textarea');
  const add = document.createElement('button');
  const editor = connectCommandPolicyEditor({ container, json, add, translate: value => value });
  return { document, container, json, add, editor };
}

test('rule fields update the candidate and validation rejects invalid edits before saving', () => {
  const { container, json, add, editor } = setup();
  const original = [{ id: 'status', executable: 'git', arguments_regex: '^status$', timeout_seconds: 30 }];
  editor.load(original);
  const timeout = container.children[0].children[4];
  timeout.value = '42';
  timeout.dispatchEvent(new Event('input'));
  assert.equal(editor.read()[0].timeout_seconds, 42);
  assert.equal(original[0].timeout_seconds, 30);
  editor.addRule();
  assert.equal(JSON.parse(json.value).length, 2);
  assert.throws(() => editor.read());
  container.children[1].children.at(-1).dispatchEvent(new Event('click'));
  assert.equal(editor.read().length, 1);
  const currentTimeout = container.children[0].children[4];
  currentTimeout.value = '0';
  currentTimeout.dispatchEvent(new Event('input'));
  assert.throws(() => editor.read());
});

test('advanced editing rejects unsupported fields and malformed input without discarding the text', () => {
  const { container, json, editor } = setup();
  for (const text of ['{', '[{"id":"x","extra":true}]']) {
    json.value = text;
    json.dispatchEvent(new Event('input'));
    assert.equal(container.hidden, true);
    assert.equal(json.value, text);
    assert.throws(() => editor.read());
  }
  json.value = '[]';
  json.dispatchEvent(new Event('input'));
  assert.deepEqual(editor.read(), []);
});
