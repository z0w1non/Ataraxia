import test from 'node:test';
import assert from 'node:assert/strict';
import { connectProjectAccordion } from '../../src/electron/project-accordion.js';

test('Projectアコーディオンは開閉操作と一覧の可視状態を同期する', () => {
  const listeners = new Map();
  const attributes = new Map();
  const trigger = {
    addEventListener(name, handler) { listeners.set(name, handler); },
    setAttribute(name, value) { attributes.set(name, value); },
    getAttribute(name) { return attributes.get(name) ?? null; },
  };
  const panel = { hidden: true };
  connectProjectAccordion(trigger, panel, true);
  assert.equal(attributes.get('aria-expanded'), 'true');
  assert.equal(panel.hidden, false);
  listeners.get('click')();
  assert.equal(attributes.get('aria-expanded'), 'false');
  assert.equal(panel.hidden, true);
  listeners.get('click')();
  assert.equal(attributes.get('aria-expanded'), 'true');
  assert.equal(panel.hidden, false);
});
