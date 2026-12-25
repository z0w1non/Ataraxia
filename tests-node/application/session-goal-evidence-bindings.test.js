import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createSessionGoalEvidenceBindingsApplication } from '../../src/application/session-goal-evidence-bindings-application.js';
import { registerSessionGoalEvidenceBindingsIpc } from '../../src/electron/session-goal-evidence-bindings-ipc.js';

function fixture() {
  let state = { schema_version: 1, revision: 2, mode_enabled: true, progress: null,
    goal: { original: 'Report', conditions: ['Check'], constraints: ['No network'] } };
  let stopped = 0;
  const app = createSessionGoalEvidenceBindingsApplication({
    getGoal: async () => structuredClone(state),
    mutateSessionGoal: async (_p, _s, change) => { state = change(structuredClone(state)).state; return structuredClone(state); },
    hashText: value => createHash('sha256').update(value).digest('hex'), beforeChange: async () => { stopped++; },
  });
  return { app, state: () => state, stopped: () => stopped, change: value => { state = value; } };
}
const binding = { id: 'report', criterionId: 'goal:original', kind: 'artifact', path: 'report.md', sha256: 'a'.repeat(64) };

test('明示対応だけを版付きで保存し、目標編集と競合を拒否する', async () => {
  const f = fixture(), initial = await f.app.get('p', 's');
  const saved = await f.app.save('p', 's', { ...initial, bindings: [binding] });
  assert.equal(f.stopped(), 1);
  const plan = await f.app.loadBindings({ project: 'p', session: 's', revision: 2, goal: f.state().goal });
  assert.deepEqual(plan.bindings, [binding]);
  assert.deepEqual(plan.work.map(item => item.criterion_id), ['goal:original', 'condition:0']);
  await assert.rejects(f.app.save('p', 's', { ...initial, bindings: [] }), { code: 'GOAL_BINDINGS_STALE' });
  for (const bad of [{ ...binding, path: '../report.md' }, { ...binding, sha256: 'bad' }, { ...binding, criterionId: 'missing' }]) {
    await assert.rejects(f.app.save('p', 's', { ...saved, bindings: [bad] }), { code: 'GOAL_BINDINGS_INVALID' });
  }
  await assert.rejects(f.app.save('p', 's', { ...saved, bindings: [binding, binding] }), { code: 'GOAL_BINDINGS_INVALID' });
  f.change({ ...f.state(), revision: 3, progress: null });
  await assert.rejects(f.app.loadBindings({ project: 'p', session: 's', revision: 2, goal: f.state().goal }), { code: 'GOAL_BINDINGS_STALE' });
});

test('対応IPCはメイン画面の最上位フレームだけを許可し終了時に解除する', async () => {
  const handlers = new Map(), f = fixture();
  const dispose = registerSessionGoalEvidenceBindingsIpc({ ipcMain: { handle: (name, fn) => handlers.set(name, fn),
    removeHandler: name => handlers.delete(name) }, application: f.app,
    getMainWindow: () => ({ webContents: { id: 1, getURL: () => 'file://app' } }) });
  const get = handlers.get('ataraxia:goal-bindings:get');
  const event = { sender: { id: 1 }, senderFrame: { url: 'file://app', parent: null } };
  assert.throws(() => get({ ...event, sender: { id: 2 } }, 'p', 's'), { code: 'GOAL_BINDINGS_DENIED' });
  assert.throws(() => get({ ...event, senderFrame: { ...event.senderFrame, parent: {} } }, 'p', 's'));
  assert.deepEqual((await get(event, 'p', 's')).bindings, []);
  dispose(); assert.equal(handlers.size, 0);
});
