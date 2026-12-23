import test from 'node:test';
import assert from 'node:assert/strict';
import { connectTextComparisonDialog } from '../../src/electron/text-comparison-dialog.js';
import { TextComparisonColumn } from '../../src/electron/react-text-comparison.js';

const reactRuntime = {
  createElement(type, props, children) { return { type, props, children }; },
  TextComparisonColumn,
  flushSync(callback) { callback(); },
  createRoot(target) {
    const document = target.ownerDocument;
    function materialize(element) {
      if (element.type === TextComparisonColumn) return materialize(TextComparisonColumn(element.props));
      const node = document.createElement(element.type);
      node.className = element.props?.className;
      node.dataset.kind = element.props?.['data-kind'];
      const children = element.children ?? element.props?.children;
      if (Array.isArray(children)) node.replaceChildren(...children.map(materialize));
      else node.textContent = children ?? '';
      return node;
    }
    return { render(elements) { target.replaceChildren(...elements.map(materialize)); }, unmount() { target.replaceChildren(); } };
  },
};

class FakeElement {
  constructor(document) {
    this.ownerDocument = document;
    this.listeners = new Map();
    this.children = [];
    this.dataset = {};
    this.disabled = false;
    this.open = false;
    this.value = '';
    this.textContent = '';
    this.isConnected = true;
  }
  addEventListener(type, listener) { const items = this.listeners.get(type) ?? []; items.push(listener); this.listeners.set(type, items); }
  async emit(type, event = {}) { for (const listener of this.listeners.get(type) ?? []) await listener(event); }
  append(child) { this.children.push(child); }
  replaceChildren(...children) { this.children = children; }
  showModal() { this.open = true; }
  close(returnValue = '') { this.returnValue = returnValue; this.open = false; void this.emit('close'); }
  focus() { this.ownerDocument.activeElement = this; }
  setSelectionRange(start, end) { this.selection = [start, end]; }
  dispatchEvent(event) { void this.emit(event.type, event); }
}

function setup() {
  const document = {
    activeElement: null,
    defaultView: { Event: class { constructor(type, options) { this.type = type; Object.assign(this, options); } } },
    createElement() { return new FakeElement(document); },
  };
  const elements = Object.fromEntries(['draft', 'openButton', 'dialog', 'proposalEditor', 'compareButton', 'applyButton',
    'closeButton', 'status', 'originalResult', 'proposedResult'].map((name) => [name, new FakeElement(document)]));
  elements.draft.value = 'before';
  elements.applyButton.disabled = true;
  const controller = connectTextComparisonDialog({ document, ...elements, reactRuntime });
  return { document, elements, controller };
}

test('compares edits without changing the draft, then applies only after explicit confirmation', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { document, elements } = setup();
  await elements.openButton.emit('click');
  elements.proposalEditor.value = 'after';
  await elements.proposalEditor.emit('input');
  await elements.compareButton.emit('click');
  assert.equal(elements.draft.value, 'before');
  assert.equal(elements.dialog.open, true);
  assert.equal(elements.applyButton.disabled, false);
  assert.equal(elements.status.textContent, '比較結果を表示しました。');
  assert.equal(elements.originalResult.children[0].children.find((item) => item.dataset.kind === 'removed').textContent, '− before');
  assert.equal(elements.proposedResult.children[0].children.find((item) => item.dataset.kind === 'added').textContent, '+ after');
  await elements.applyButton.emit('click');
  assert.equal(elements.draft.value, 'after');
  assert.deepEqual(elements.draft.selection, [5, 5]);
  assert.equal(document.activeElement, elements.draft);
  assert.equal(elements.dialog.open, false);
  t.mock.timers.tick(750);
  assert.equal(document.activeElement, elements.draft);
});

test('invalidates stale comparison after an edit and cancellation preserves the draft', async () => {
  const { elements } = setup();
  await elements.openButton.emit('click');
  elements.proposalEditor.value = 'after';
  await elements.compareButton.emit('click');
  elements.proposalEditor.value = 'changed after preview';
  await elements.proposalEditor.emit('input');
  await elements.applyButton.emit('click');
  assert.equal(elements.draft.value, 'before');
  assert.equal(elements.applyButton.disabled, true);
  await elements.closeButton.emit('click');
  assert.equal(elements.draft.value, 'before');
  assert.equal(elements.dialog.open, false);
});

test('renders proposed content as text nodes and reports bounded comparison failures', async () => {
  const { elements } = setup();
  await elements.openButton.emit('click');
  elements.proposalEditor.value = '<img src=x onerror=alert(1)>';
  await elements.compareButton.emit('click');
  const rendered = elements.proposedResult.children[0].children.find((item) => item.dataset.kind === 'added');
  assert.equal(rendered.textContent, `+ ${elements.proposalEditor.value}`);
  assert.equal(rendered.innerHTML, undefined);
  elements.proposalEditor.value = 'x'.repeat(65_537);
  await elements.compareButton.emit('click');
  assert.equal(elements.status.textContent, 'この文章を比較できません。');
  assert.equal(elements.applyButton.disabled, true);
});
