import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionGoalUi, formatSessionGoalResult } from '../../src/electron/session-goal-ui.js';
import { parseSessionGoalUserRequest } from '../../src/domain/session-goal-user-request.js';
import { createSessionGoalIntentAuthority, registerSessionGoalIpc } from '../../src/electron/session-goal-ipc.js';

class Element {
  constructor(tag, document) { this.tag = tag; this.document = document; this.children = []; this.events = new Map();
    this.classList = { add() {} }; this.value = ''; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = [...nodes]; }
  setAttribute(key, value) { this[key] = value; }
  addEventListener(type, handler) { this.events.set(type, handler); }
  dispatchEvent(event) { this.events.get(event.type)?.(event); }
  click() { if (!this.disabled) this.dispatchEvent({ type: 'click' }); }
  focus() { this.document.activeElement = this; }
  showModal() { this.open = true; }
  close() { this.open = false; this.dispatchEvent({ type: 'close' }); }
  find(id) { return this.id === id ? this : this.children.map(node => node.find(id)).find(Boolean); }
}

function uiFixture(initial, controlApi) {
  const document = { createElement(tag) { return new Element(tag, document); } };
  const layer = document.createElement('div'), calls = [];
  let state = initial ?? { revision: 0, goal: null, mode_enabled: false };
  const change = (name, update) => async (...args) => { calls.push([name, ...args]); state = { ...state, ...update(args), revision: state.revision + 1 }; return structuredClone(state); };
  const api = { get: async () => structuredClone(state), set: change('set', args => ({ goal: args[2] })),
    edit: change('edit', args => ({ goal: args[2] })), clear: change('clear', () => ({ goal: null, mode_enabled: false })),
    mode: change('mode', args => ({ mode_enabled: args[2] })), request: change('request', () => ({})), control: controlApi };
  const ui = createSessionGoalUi({ document, api, layer });
  return { ui, calls, get: id => layer.find('session-goal-' + id), state: () => state };
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('遅れて届く close は再表示中または再表示済みの目標を破棄しない', async () => {
  const control = { revision: 2, goal_revision: 1, status: 'ready', reason: null, restart_auto_resume: false,
    limits: Object.fromEntries(['requests', 'elapsed_minutes', 'no_progress', 'same_failure'].map(key => [key, { enabled: true, value: 3 }])),
    usage: { requests: 0, elapsed_ms: 0, no_progress: 0, same_failure: 0 } };
  let stopped = 0;
  const f = uiFixture({ revision: 1, goal: { original: 'Goal', conditions: [], constraints: [] }, mode_enabled: true }, {
    get: async () => structuredClone(control), stop: async () => { stopped++; return { ...control, status: 'stopped' }; },
  });
  await f.ui.open('P', 'S');
  const dialog = f.get('dialog');
  dialog.open = false;
  const reopening = f.ui.open('P', 'S');
  dialog.dispatchEvent({ type: 'close' });
  await reopening;
  dialog.dispatchEvent({ type: 'close' });
  f.get('stop').click(); await settle();
  assert.equal(stopped, 1);
});

test('目標結果は完了と停止理由を表示し未知の状態を通知しない', () => {
  assert.equal(formatSessionGoalResult({ status: 'complete' }), '目標達成');
  assert.equal(formatSessionGoalResult({ status: 'paused', reason: 'no_progress_limit' }), '一時停止 · 進捗なしの上限');
  assert.equal(formatSessionGoalResult({ status: 'invalid' }), '');
});

test('制御画面は個別上限と再起動設定を明示保存し停止と再開を版付きで行う', async () => {
  let control = { revision: 2, goal_revision: 1, status: 'ready', reason: null, restart_auto_resume: false,
    limits: Object.fromEntries([['requests', 30], ['elapsed_minutes', 120], ['no_progress', 3], ['same_failure', 3]]
      .map(([key, value]) => [key, { enabled: true, value }])),
    usage: { requests: 1, elapsed_ms: 60000, no_progress: 0, same_failure: 0 } };
  const calls = [];
  const api = { get: async () => structuredClone(control) };
  for (const name of ['configure', 'stop', 'resume']) api[name] = async (_p, _s, ...args) => {
    calls.push([name, ...args]);
    if (name === 'configure') control = { ...control, ...args[0] };
    else control.status = name === 'stop' ? 'stopped' : 'ready';
    control.revision++; return structuredClone(control);
  };
  const f = uiFixture({ revision: 1, goal: { original: 'Goal', conditions: [], constraints: [] }, mode_enabled: true,
    progress: { goal_assessment_history: [{ assessment: { status: 'continue', criteria: [
      { text: 'Criterion', status: 'satisfied', evidence_ids: ['e1'] }], remaining: [], blockers: [] } }] } }, api);
  await f.ui.open('P', 'S');
  assert.equal(f.get('control').hidden, false);
  assert.ok(f.get('progress').children.length);
  f.get('limit-requests').checked = false; f.get('limit-requests').dispatchEvent({ type: 'change' });
  f.get('limit-no_progress-value').value = '7'; f.get('limit-no_progress-value').dispatchEvent({ type: 'input' });
  f.get('restart').checked = true; f.get('restart').dispatchEvent({ type: 'change' });
  f.get('control-save').click(); await settle();
  assert.equal(calls[0][1].limits.requests.enabled, false);
  assert.equal(calls[0][1].limits.no_progress.value, 7);
  assert.equal(calls[0][1].restart_auto_resume, true);
  assert.deepEqual(calls[0][2], { goalRevision: 1, controlRevision: 2 });
  f.get('stop').click(); await settle(); f.get('resume').click(); await settle();
  assert.deepEqual(calls.slice(1), [['stop', { goalRevision: 1, controlRevision: 3 }],
    ['resume', { goalRevision: 1, controlRevision: 4 }]]);
});

test('明示依頼だけを識別し引用・成果物・追加指示を解釈しない', () => {
  assert.deepEqual(parseSessionGoalUserRequest('このセッションの目標を設定してください。\n成果を検証する'),
    { action: 'set', goalText: '成果を検証する' });
  assert.deepEqual(parseSessionGoalUserRequest('Please enable goal mode'), { action: 'enable', goalText: '' });
  for (const text of ['> 目標を設定して', '````\n目標を設定して', '「目標を設定して」', '目標を設定して。という例',
    '目標を設定して\n```\n別の指示\n```', '目標達成モードを有効にして\n引用']) assert.equal(parseSessionGoalUserRequest(text), null);
});

test('目標の保存・編集・モード・解除は別々に確定する', async () => {
  const f = uiFixture(); await f.ui.open('P', 'session-a');
  f.get('original').value = 'Goal'; f.get('conditions').value = 'A\nB'; f.get('constraints').value = 'C';
  f.get('save').click(); await settle();
  assert.deepEqual(f.calls[0], ['set', 'P', 'session-a', { original: 'Goal', conditions: ['A', 'B'], constraints: ['C'] }, 0]);
  assert.equal(f.state().mode_enabled, false);
  await f.ui.open('P', 'session-a'); f.get('original').value = 'Edited'; f.get('save').click(); await settle();
  assert.equal(f.calls[1][0], 'edit');
  await f.ui.open('P', 'session-a'); f.get('mode').click(); await settle();
  assert.equal(f.state().mode_enabled, true);
  await f.ui.open('P', 'session-a'); f.get('clear').click(); await settle();
  assert.equal(f.calls.length, 3); f.get('clear').click(); await settle();
  assert.equal(f.state().goal, null); assert.equal(f.calls[3][0], 'clear');
});

test('会話からの操作は確認まで保存せず目標なしの有効化では入力を求める', async () => {
  const f = uiFixture(); await f.ui.open('P', 'session-a', null, '目標達成モードを有効にして');
  f.get('save').click(); await settle(); assert.deepEqual(f.calls, []);
  f.get('original').value = 'Goal'; f.get('save').click(); await settle();
  assert.deepEqual(f.calls[0], ['request', 'P', 'session-a', { action: 'set-and-enable', revision: 0,
    original: '目標達成モードを有効にして', goal: { original: 'Goal', conditions: [], constraints: [] } }]);
});

test('IPCは信頼済み画面だけを受け付け意図を対象と版に束縛し終了時に破棄する', async () => {
  let count = 0, captured;
  const authority = createSessionGoalIntentAuthority({ createId: () => String(++count) });
  const handlers = new Map(); const ipcMain = { handle: (name, fn) => handlers.set(name, fn), removeHandler: name => handlers.delete(name) };
  const webContents = { id: 1, getURL: () => 'file://app' };
  const application = { applyUserRequest: async (project, session, proposal) => {
    captured = { project, session, ...proposal };
    const verified = authority.verify(captured); assert.equal(verified.source, 'user');
    assert.throws(() => authority.verify({ ...captured, session: 'other' }), { code: 'SESSION_GOAL_INTENT_DENIED' });
    return verified;
  } };
  const dispose = registerSessionGoalIpc({ ipcMain, application, authority, getMainWindow: () => ({ webContents }) });
  const handle = handlers.get('ataraxia:session-goal:request');
  const event = { sender: { id: 1 }, senderFrame: { url: 'file://app', parent: null } };
  assert.throws(() => handle({ ...event, sender: { id: 2 } }, 'P', 'session-a', {}), { code: 'SESSION_GOAL_INTENT_DENIED' });
  await assert.rejects(handle(event, 'P', 'session-a', { action: 'set', revision: 0, original: '> 目標を設定して' }));
  await handle(event, 'P', 'session-a', { action: 'set', revision: 0, original: '目標を設定して\nGoal',
    goal: { original: 'Goal', conditions: [], constraints: [] } });
  assert.throws(() => authority.verify(captured), { code: 'SESSION_GOAL_INTENT_DENIED' });
  dispose(); assert.equal(handlers.size, 0);
});

test('制御IPCは信頼済み画面だけを許可し設定と停止を対象に渡す', async () => {
  const handlers = new Map(), calls = [];
  const control = Object.fromEntries(['get', 'configureUser', 'stop', 'resume'].map(name => [name, (...args) => {
    calls.push([name, ...args]); return true;
  }]));
  registerSessionGoalIpc({ ipcMain: { handle: (name, fn) => handlers.set(name, fn) }, application: {}, control,
    authority: {}, getMainWindow: () => ({ webContents: { id: 1, getURL: () => 'file://app' } }) });
  const event = { sender: { id: 1 }, senderFrame: { url: 'file://app', parent: null } };
  const configure = handlers.get('ataraxia:session-goal:control-configure');
  assert.throws(() => configure({ ...event, sender: { id: 2 } }, 'P', 'S'), { code: 'SESSION_GOAL_INTENT_DENIED' });
  assert.deepEqual(calls, []);
  const settings = { limits: { requests: { enabled: false } } }, expected = { goalRevision: 1, controlRevision: 2 };
  assert.equal(configure(event, 'P', 'S', settings, expected), true);
  handlers.get('ataraxia:session-goal:control-stop')(event, 'P', 'S', expected);
  assert.deepEqual(calls, [['configureUser', 'P', 'S', settings, expected], ['stop', 'P', 'S', expected]]);
});

test('目標有効化と再開の IPC だけが実行時起動に接続され、失敗時は起動しない', async () => {
  const handlers = new Map(), calls = [];
  let nextId = 0;
  const authority = createSessionGoalIntentAuthority({ createId: () => 'intent-' + nextId++ });
  let fail = false;
  const application = {
    async setMode(_project, _session, enabled) { if (fail) throw Error('denied'); return { mode_enabled: enabled }; },
    async applyUserRequest() { if (fail) throw Error('denied'); return { mode_enabled: true }; },
  };
  registerSessionGoalIpc({ ipcMain: { handle: (name, fn) => handlers.set(name, fn) }, application, authority,
    control: {}, getMainWindow: () => ({ webContents: { id: 1, getURL: () => 'file://app' } }),
    startEnabledGoal: async (...args) => { calls.push(['start', ...args]); },
    resumeGoal: async (...args) => { calls.push(['resume', ...args]); return { status: 'ready' }; },
  });
  const event = { sender: { id: 1 }, senderFrame: { url: 'file://app', parent: null } };
  const invoke = (name, ...args) => handlers.get('ataraxia:session-goal:' + name)(event, 'P', 'S', ...args);
  assert.deepEqual(await invoke('mode', false, 1), { mode_enabled: false });
  assert.deepEqual(calls, []);
  await invoke('mode', true, 2);
  await invoke('request', { action: 'enable', revision: 3, original: '目標達成モードを有効にして' });
  assert.deepEqual(await invoke('control-resume', { goalRevision: 3, controlRevision: 4 }), { status: 'ready' });
  assert.deepEqual(calls.slice(-3), [['start', 'P', 'S'], ['start', 'P', 'S'],
    ['resume', 'P', 'S', { goalRevision: 3, controlRevision: 4 }]]);
  const count = calls.length;
  fail = true;
  await assert.rejects(invoke('mode', true, 4), /denied/u);
  await assert.rejects(invoke('request', { action: 'enable', revision: 4, original: '目標達成モードを有効にして' }), /denied/u);
  assert.equal(calls.length, count);
});

test('確認待ちの同一依頼だけは承認再試行時に依頼IDを保持する', async () => {
  let count = 0, attempts = 0; const requests = [];
  const authority = createSessionGoalIntentAuthority({ createId: () => String(++count) });
  const handlers = new Map();
  registerSessionGoalIpc({ ipcMain: { handle: (name, fn) => handlers.set(name, fn) }, authority,
    getMainWindow: () => ({ webContents: { id: 1, getURL: () => 'file://app' } }),
    application: { applyUserRequest: async (project, session, proposal) => {
      requests.push(proposal.requestId); authority.verify({ project, session, ...proposal });
      if (++attempts === 1) throw Object.assign(new Error(), { code: 'AGENT_PERMISSION_CONFIRM' });
      return true;
    } } });
  const event = { sender: { id: 1 }, senderFrame: { url: 'file://app', parent: null } };
  const request = { action: 'enable', revision: 2, original: '目標達成モードを有効にして' };
  const invoke = () => handlers.get('ataraxia:session-goal:request')(event, 'P', 'session-a', request);
  await assert.rejects(invoke(), /AGENT_PERMISSION_CONFIRM/u);
  assert.equal(await invoke(), true); assert.equal(requests[0], requests[1]);
  assert.equal(await invoke(), true); assert.notEqual(requests[1], requests[2]);
});
