import test from 'node:test';
import { resolveTooltipPlacement } from '../../src/electron/tooltip-placement.js';

test('ツールチップは行全体を避け、画面内に収まる位置を選ぶ', () => {
  const row = { left: 20, right: 300, top: 100, bottom: 135 };
  const placement = resolveTooltipPlacement(row, { width: 180, height: 40 }, { width: 360, height: 250 });
  assert.ok(placement && placement.top >= row.bottom);
  assert.ok(placement.left >= 0 && placement.left + 180 <= 360);
  assert.equal(resolveTooltipPlacement({ left: 0, top: 0, right: 360, bottom: 250 },
    { width: 180, height: 40 }, { width: 360, height: 250 }), null);
});
import assert from 'node:assert/strict';
import { formatShortcutTooltip, initializeTooltipLayer } from '../../src/electron/tooltip-layer.js';

test('ショートカットを操作名に併記し重複を避ける', () => {
  assert.equal(formatShortcutTooltip('設定', 'Control+,'), '設定 · Ctrl+,');
  assert.equal(formatShortcutTooltip('検索 Ctrl+F', 'Control+F'), '検索 Ctrl+F');
  assert.equal(formatShortcutTooltip('', 'Control+F'), '');
  assert.equal(formatShortcutTooltip('入力', 'Enter Control+Enter'), '入力 · Enter / Ctrl+Enter');
});

function element(tagName = 'DIV') {
  const attributes = new Map();
  return { tagName, style: {}, children: [], hidden: false,
    setAttribute(name, value) { attributes.set(name, value); },
    getAttribute(name) { return attributes.get(name) ?? null; },
    removeAttribute(name) { attributes.delete(name); },
    append(child) {
      if (child.parent) child.parent.children = child.parent.children.filter((entry) => entry !== child);
      child.parent = this;
      this.children.push(child);
    },
    getBoundingClientRect() { return { left: 100, right: 120, top: 80, width: 40, height: 20 }; },
    showPopover() { this.open = true; }, hidePopover() { this.open = false; },
    matches(selector) { return (selector === ':popover-open' && this.open === true) || selector === ':focus-visible'; } };
}

test('クリック後のフォーカスでツールチップが残らず、再ホバーで表示される', () => {
  const layer = element(), button = element('BUTTON'), listeners = new Map();
  const document = { body: element(), querySelector: () => layer, querySelectorAll: () => [],
    createElement: (tag) => element(tag.toUpperCase()), addEventListener: (name, handler) => listeners.set(name, handler) };
  button.setAttribute('data-tooltip', '起動');
  button.closest = (selector) => selector.startsWith('[data-tooltip]') ? button : layer;
  initializeTooltipLayer(document, { innerWidth: 800, innerHeight: 600, addEventListener() {} });
  const tooltip = layer.children[0], event = { target: button, clientX: 200, clientY: 100 };
  listeners.get('pointerover')(event);
  assert.equal(tooltip.hidden, false);
  listeners.get('pointerdown')(event);
  listeners.get('focusin')(event);
  assert.equal(tooltip.hidden, true);
  listeners.get('pointerout')({ ...event, relatedTarget: null });
  assert.equal(tooltip.hidden, true);
  listeners.get('pointerover')(event);
  assert.equal(tooltip.hidden, false);
});

test('ダイアログの初期フォーカスでは表示せず、再フォーカスとホバーでは表示する', () => {
  const layer = element(), dialog = element(), button = element('BUTTON'), listeners = new Map();
  const document = { body: element(), querySelector: () => layer, querySelectorAll: () => [],
    createElement: (tag) => element(tag.toUpperCase()), addEventListener: (name, handler) => listeners.set(name, handler) };
  button.setAttribute('data-tooltip', '閉じる');
  button.setAttribute('autofocus', '');
  button.hasAttribute = (name) => button.getAttribute(name) !== null;
  button.closest = (selector) => selector.startsWith('[data-tooltip]') ? button : dialog;
  initializeTooltipLayer(document, { innerWidth: 800, innerHeight: 600, addEventListener() {} });
  const tooltip = layer.children[0];
  listeners.get('focusin')({ target: button });
  assert.equal(tooltip.hidden, true);
  listeners.get('focusout')({ target: button });
  listeners.get('focusin')({ target: button });
  assert.equal(tooltip.hidden, false);
  listeners.get('close')({ target: dialog });
  listeners.get('focusin')({ target: button });
  assert.equal(tooltip.hidden, true);
  listeners.get('pointerover')({ target: button, clientX: 200, clientY: 100 });
  assert.equal(tooltip.hidden, false);
});

test('ツールチップはモーダルとポップオーバーの閉鎖時に共有層と元の説明参照へ戻る', () => {
  const layer = element(), modal = element(), popover = element();
  const listeners = new Map();
  const document = { body: element(), querySelector: () => layer, querySelectorAll: () => [],
    createElement: (tag) => element(tag.toUpperCase()),
    addEventListener: (name, handler) => listeners.set(name, handler) };
  const window = { innerWidth: 800, innerHeight: 600, addEventListener() {} };
  const makeTarget = (host) => {
    const target = element('BUTTON');
    target.setAttribute('data-tooltip', '説明');
    target.setAttribute('aria-describedby', 'existing-description');
    target.closest = (selector) => selector.startsWith('[data-tooltip]') ? target : host;
    return target;
  };
  initializeTooltipLayer(document, window);
  const tooltip = layer.children[0];
  for (const [host, eventName, event] of [[modal, 'close', {}], [popover, 'toggle', { newState: 'closed' }]]) {
    const target = makeTarget(host);
    listeners.get('pointerover')({ target, clientX: 200, clientY: 100 });
    assert.equal(tooltip.parent, host);
    assert.equal(tooltip.open, true);
    assert.equal(target.getAttribute('aria-describedby'), 'existing-description shared-tooltip');
    listeners.get(eventName)({ ...event, target: host });
    assert.equal(tooltip.parent, layer);
    assert.equal(tooltip.hidden, true);
    assert.equal(tooltip.open, false);
    assert.equal(target.getAttribute('aria-describedby'), 'existing-description');
  }
});

test('別のPopover表示中はツールチップを次の描画へ延期し離脱後には開かない', () => {
  const layer = element(), frames = [];
  const document = { body: element(), querySelector: () => layer, querySelectorAll: () => [],
    createElement: (tag) => element(tag.toUpperCase()), addEventListener() {} };
  const window = { innerWidth: 800, innerHeight: 600, addEventListener() {},
    requestAnimationFrame(callback) { frames.push(callback); } };
  const controller = initializeTooltipLayer(document, window);
  const tooltip = layer.children[0];
  let blocked = true;
  tooltip.showPopover = function () {
    if (blocked) throw Object.assign(new Error('Popover transition in progress'), { name: 'InvalidStateError' });
    this.open = true;
  };
  const target = element('BUTTON');
  target.setAttribute('data-tooltip', '説明');
  target.closest = (selector) => selector.startsWith('[data-tooltip]') ? target : layer;
  assert.doesNotThrow(() => controller.show(target));
  assert.equal(frames.length, 1);
  controller.hide(target);
  blocked = false;
  frames.shift()();
  assert.equal(tooltip.open, undefined);
  assert.equal(tooltip.hidden, true);
  blocked = true;
  controller.show(target);
  blocked = false;
  frames.shift()();
  assert.equal(tooltip.open, true);
  assert.equal(tooltip.hidden, false);
});
