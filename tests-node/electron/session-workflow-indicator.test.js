import test from 'node:test';
import assert from 'node:assert/strict';
import { setSessionWorkflowIndicator } from '../../src/electron/session-workflow-indicator.js';

function control() {
  return { hidden: true, textContent: '', attributes: new Map(),
    get id() { return this.attributes.get('id') ?? ''; },
    setAttribute(name, value) { this.attributes.set(name, value); },
    getAttribute(name) { return this.attributes.get(name) ?? null; },
    removeAttribute(name) { this.attributes.delete(name); } };
}

test('Session row exposes running workflow visually and through its busy description', () => {
  const button = control(); const status = control(); status.setAttribute('id', 'session-workflow-source');
  setSessionWorkflowIndicator(button, status, { running: true, statusText: '実行中' });
  assert.equal(button.getAttribute('aria-busy'), 'true');
  assert.equal(button.getAttribute('aria-describedby'), 'session-workflow-source');
  assert.equal(status.hidden, false);
  assert.equal(status.textContent, '実行中');
});

test('Session row clears the running status on completion and preserves other descriptions', () => {
  const button = control(); button.setAttribute('aria-describedby', 'session-title');
  const status = control(); status.setAttribute('id', 'session-workflow-source');
  setSessionWorkflowIndicator(button, status, { running: true, statusText: '実行中' });
  setSessionWorkflowIndicator(button, status, { running: false, statusText: '実行中' });
  assert.equal(button.getAttribute('aria-busy'), 'false');
  assert.equal(button.getAttribute('aria-describedby'), 'session-title');
  assert.equal(status.hidden, true);
  assert.equal(status.textContent, '');
});
