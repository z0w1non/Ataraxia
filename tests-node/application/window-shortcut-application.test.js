import test from 'node:test';
import assert from 'node:assert/strict';
import { executeWindowShortcut } from '../../src/application/window-shortcut-application.js';

function fixture(overrides = {}) {
  const calls = [];
  const ports = {
    navigate: () => calls.push('conversation'), focusSearch: () => calls.push('search'),
    focusRequest: () => calls.push('request'), toggleSettings: () => calls.push('settings'),
    beginSession: (name) => calls.push(`session:${name}`),
    confirmDraft: async (name) => { calls.push(`confirm:${name}`); return false; }, ...overrides,
  };
  return { calls, ports };
}

test('window shortcut routes navigation and focus in order and ignores unknown actions', async () => {
  const { calls, ports } = fixture();
  for (const action of ['focus_session_search', 'focus_request', 'toggle_settings', 'unknown']) {
    await executeWindowShortcut(action, {}, ports);
  }
  assert.deepEqual(calls, ['conversation', 'search', 'conversation', 'request', 'settings']);
});

test('new session prefers pending project and cancellation prevents navigation and creation', async () => {
  const { calls, ports } = fixture();
  assert.equal((await executeWindowShortcut('new_session', {
    activeProject: 'active', pendingProject: ' pending ', hasDraft: true,
  }, ports)).status, 'cancelled');
  assert.deepEqual(calls, ['confirm:pending']);
  calls.length = 0;
  assert.equal((await executeWindowShortcut('new_session', {}, ports)).status, 'unavailable');
  assert.deepEqual(calls, []);
  assert.equal((await executeWindowShortcut('new_session', { activeProject: ' active ' }, ports)).status, 'executed');
  assert.deepEqual(calls, ['conversation', 'session:active']);
});

test('confirmed drafts navigate before creation and missing ports fail before navigation', async () => {
  const { calls, ports } = fixture();
  ports.confirmDraft = async (name) => { calls.push(`confirm:${name}`); return true; };
  const result = await executeWindowShortcut('new_session', { activeProject: 'active', hasDraft: true }, ports);
  assert.equal(result.status, 'executed');
  assert.deepEqual(calls, ['confirm:active', 'conversation', 'session:active']);
  calls.length = 0;
  await assert.rejects(executeWindowShortcut('focus_request', {}, { navigate: ports.navigate }), /focusRequest/u);
  assert.deepEqual(calls, []);
});
