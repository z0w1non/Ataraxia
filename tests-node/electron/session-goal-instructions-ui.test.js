import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionGoalInstructionsUi } from '../../src/electron/session-goal-instructions-ui.js';
import { registerSessionGoalInstructionsIpc } from '../../src/electron/session-goal-instructions-ipc.js';

class Element {
  constructor(tag) { this.tag = tag; this.children = []; this.events = new Map(); this.value = ''; }
  append(...items) { this.children.push(...items); }
  setAttribute(name, value) { this[name] = value; }
  addEventListener(name, fn) { this.events.set(name, fn); }
  async click() { return this.events.get('click')?.(); }
}

test('追加指示は専用画面で確定したときだけ保存する', async () => {
  const calls = []; let allowed = false, saved = 0;
  const ui = createSessionGoalInstructionsUi({ document: { createElement: tag => new Element(tag) }, canSave: () => allowed,
    onSaved: () => saved++, api: { get: async () => ({ revision: 2, version: 'v', instructions: ['既存'] }),
      save: async (...args) => { calls.push(args); return {}; } } });
  await ui.load('p', 's', { revision: 2, goal: {} }, '会話');
  assert.equal(ui.panel.hidden, true);
  await ui.load('p', 's', { revision: 2, goal: {} });
  const [, , , input, button] = ui.panel.children;
  assert.equal(input.value, '既存'); input.value = '確認\n追加';
  await button.click(); assert.equal(calls.length, 0);
  allowed = true; await button.click();
  assert.deepEqual(calls, [['p', 's', { revision: 2, version: 'v', instructions: ['確認', '追加'] }]]);
  assert.equal(saved, 1);
  await ui.load(); assert.equal(ui.panel.hidden, true);
});

test('追加指示IPCは最上位画面の明示操作だけに公開し終了時に解除する', async () => {
  const handlers = new Map();
  const dispose = registerSessionGoalInstructionsIpc({ ipcMain: { handle: (name, fn) => handlers.set(name, fn),
    removeHandler: name => handlers.delete(name) }, application: { get: async (...args) => args },
    getMainWindow: () => ({ webContents: { id: 1, getURL: () => 'file://app' } }) });
  const get = handlers.get('ataraxia:goal-instructions:get');
  const event = { sender: { id: 1 }, senderFrame: { url: 'file://app', parent: null } };
  assert.throws(() => get({ ...event, sender: { id: 2 } }, 'p', 's'), { code: 'GOAL_INSTRUCTIONS_DENIED' });
  assert.throws(() => get({ ...event, senderFrame: { ...event.senderFrame, parent: {} } }, 'p', 's'));
  assert.deepEqual(await get(event, 'p', 's'), ['p', 's']);
  dispose(); assert.equal(handlers.size, 0);
});
