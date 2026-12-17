import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { renderSessionBranchMapList } from '../../src/electron/session-branch-map-renderer.js';

class Element {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.dataset = {};
    this.attributes = {};
    this.listeners = {};
    this.classList = { add: (...names) => { this.classes = [...(this.classes ?? []), ...names]; } };
  }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(name, listener) { this.listeners[name] = listener; }
  click() { this.listeners.click?.(); }
}

test('分岐マップの親は選択と独立して子だけを折りたたみ、再展開できる', () => {
  const document = { createElement: (tag) => new Element(tag) };
  const list = new Element('ul');
  renderSessionBranchMapList({ document, list, navigation: { current_id: 'child', sessions: [
    { id: 'parent', title: '親' }, { id: 'child', title: '子', parent_session_id: 'parent', is_current: true },
  ] }, branchLabel: '会話の分岐', currentLabel: (title) => `現在: ${title}` });
  const [row, children] = list.children[0].children;
  const [toggle, parent] = row.children;
  assert.equal(toggle.attributes['aria-expanded'], 'true');
  assert.equal(toggle.attributes['aria-controls'], children.id);
  assert.equal(parent.dataset.sessionBranchChoice, 'parent');
  assert.equal(children.children[0].children[0].children[0].attributes['aria-current'], 'true');
  toggle.click();
  assert.equal(toggle.attributes['aria-expanded'], 'false');
  assert.equal(children.hidden, true);
  assert.equal(parent.attributes['aria-pressed'], 'false');
  toggle.click();
  assert.equal(toggle.attributes['aria-expanded'], 'true');
  assert.equal(children.hidden, false);
});

test('分岐の開閉ボタンは縮小表示でも操作対象を44px以上に保つ', async () => {
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  const rule = css.match(/\.session-branch-map-list button\.session-branch-map-toggle\s*\{([^}]+)\}/u)?.[1] ?? '';
  assert.match(rule, /min-height:\s*44px/u);
  assert.match(rule, /min-width:\s*44px/u);
});
