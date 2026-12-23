import test from 'node:test';
import assert from 'node:assert/strict';
import { collectWorkflowClarification as collectWithRuntime } from '../../src/electron/workflow-clarification-dialog.js';
import { createElement, isValidElement } from 'react';
import { WorkflowClarificationForm } from '../../src/electron/react-workflow-clarification.js';

function collectWorkflowClarification(pending, options) {
  const page = options.document;
  const render = (node) => {
    if (!isValidElement(node)) return node;
    if (typeof node.type === 'function') return render(node.type(node.props));
    const target = page.createElement(node.type);
    for (const [key, value] of Object.entries(node.props)) {
      if (key === 'children' || key === 'ref') continue;
      if (key === 'className') for (const name of value.split(' ')) target.classList.add(name);
      else target[key] = value;
    }
    const children = [node.props.children].flat(Infinity).filter((child) => child != null);
    for (const child of children) {
      if (typeof child === 'string') target.textContent = (target.textContent ?? '') + child;
      else target.append(render(child));
    }
    node.props.ref?.(target);
    return target;
  };
  const reactRuntime = { createElement, WorkflowClarificationForm, flushSync: (callback) => callback(),
    createRoot: (host) => ({ render(node) { host.append(render(node)); }, unmount() { host.children = []; } }) };
  return collectWithRuntime(pending, { ...options, reactRuntime });
}

function fixture() {
  const document = { activeElement: null, createElement(tag) {
    const element = new EventTarget();
    Object.assign(element, { tag, children: [], ownerDocument: document, value: '', isConnected: true,
      classList: { values: new Set(), add(value) { this.values.add(value); }, contains(value) { return this.values.has(value); } },
      append(...children) { this.children.push(...children); },
      setAttribute(name, value) { this[name] = value; },
      focus() { document.activeElement = this; },
      showModal() { this.open = true; }, close() { this.open = false; },
      remove() { this.isConnected = false; document.body.children = document.body.children.filter((item) => item !== this); },
    });
    return element;
  } };
  document.body = document.createElement('body');
  document.querySelector = (selector) => selector === '#dialog-layer' ? document.body : null;
  const previous = document.createElement('button');
  previous.focus();
  return { document, previous };
}

test('確認ダイアログは上限件数を表示し超過時は要素を作らない', async () => {
  const { document } = fixture();
  const questions = Array.from({ length: 9 }, (_, index) => ({ id: 'q' + index, question: '確認' + index }));
  assert.throws(() => collectWorkflowClarification({ request_id: 'q-1', questions }, { document }), TypeError);
  assert.equal(document.body.children.length, 0);
  const result = collectWorkflowClarification({ request_id: 'q-1', questions: questions.slice(0, 8) }, { document });
  const dialog = document.body.children[0];
  assert.equal(dialog.children[0].children.filter((child) => child.tag === 'label').length, 8);
  dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
  assert.deepEqual(await result, { request_id: 'q-1', cancelled: true });
});

test('確認ダイアログは質問をテキストで表示し全回答を返してフォーカスを戻す', async () => {
  const { document, previous } = fixture();
  const promise = collectWorkflowClarification({ request_id: 'q-1', questions: [{ id: 'target', question: '<対象>' }] },
    { document, translate: (text) => text });
  const dialog = document.body.children[0], form = dialog.children[0];
  const label = form.children[1], input = label.children[0];
  assert.equal(input.classList.contains('ui-textarea'), true);
  assert.equal(label.classList.contains('ui-label'), true);
  assert.equal(label.textContent, '<対象>');
  assert.equal(document.activeElement, input);
  input.value = '合成対象';
  form.dispatchEvent(new Event('submit', { cancelable: true }));
  assert.deepEqual(await promise, { request_id: 'q-1', answers: [{ id: 'target', value: '合成対象' }] });
  assert.equal(document.activeElement, previous);
  assert.equal(document.body.children.length, 0);
});

test('確認ダイアログの取消は回答を送らない', async () => {
  const { document } = fixture();
  const promise = collectWorkflowClarification({ request_id: 'q-1', questions: [{ id: 'target', question: '対象' }] },
    { document, translate: (text) => text });
  document.body.children[0].dispatchEvent(new Event('cancel', { cancelable: true }));
  assert.deepEqual(await promise, { request_id: 'q-1', cancelled: true });
});

test('空回答では閉じず複数の質問への回答をそろえてから返す', async () => {
  const { document } = fixture();
  const promise = collectWorkflowClarification({ request_id: 'q-2', questions: [
    { id: 'first', question: '対象' }, { id: 'second', question: '範囲' },
  ] }, { document });
  const dialog = document.body.children[0], form = dialog.children[0];
  const first = form.children[1].children[0], second = form.children[2].children[0];
  first.value = '対象A';
  form.dispatchEvent(new Event('submit', { cancelable: true }));
  assert.equal(dialog.open, true);
  assert.equal(document.activeElement, second);
  second.value = '範囲B';
  form.dispatchEvent(new Event('submit', { cancelable: true }));
  assert.deepEqual(await promise, { request_id: 'q-2', answers: [
    { id: 'first', value: '対象A' }, { id: 'second', value: '範囲B' },
  ] });
});

test('確認ダイアログは共有ダイアログ層に配置する', async () => {
  const { document } = fixture();
  const layer = document.createElement('div');
  const promise = collectWorkflowClarification({ request_id: 'q-3', questions: [{ id: 'target', question: '対象' }] },
    { document, dialogLayer: layer });
  assert.equal(document.body.children.length, 0);
  const dialog = layer.children[0];
  assert.equal(dialog.id, 'workflow-clarification-dialog');
  dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
  assert.equal((await promise).cancelled, true);
});
