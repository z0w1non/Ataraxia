import test from 'node:test';
import assert from 'node:assert/strict';
import { registerMixedMediaGoalIpc } from '../../src/electron/mixed-media-goal-ipc.js';

test('混合目標 IPC は送信元と明示確認を検査し、取消後に実行しない', async () => {
  const handlers = new Map(), window = { webContents: { id: 2, getURL: () => 'app://local' } };
  const event = { sender: { id: 2 }, senderFrame: { parent: null, url: 'app://local' } };
  let calls = 0, approve = false;
  const goal = { read: async () => ({ revision: 1, plan: { mode: 'active' } }), save: async () => {},
    reconcile: async () => ({ ready: ['one'], remainingBudget: 1 }),
    run: async () => { calls++; }, retry: async () => { calls++; } };
  const dispose = registerMixedMediaGoalIpc({ ipcMain: {
    handle: (name, fn) => handlers.set(name, fn), removeHandler: name => handlers.delete(name)
  }, getMainWindow: () => window, goal, confirm: async () => approve });
  const handler = name => handlers.get('ataraxia:mixed-goal:' + name);
  assert.throws(() => handler('read')({ ...event, sender: { id: 3 } }));
  assert.equal(await handler('run')(event, { revision: 1 }), null);
  assert.equal(calls, 0);
  await assert.rejects(handler('run')(event, { revision: 2 }));
  approve = true;
  await handler('run')(event, { revision: 1 });
  assert.equal(calls, 1);
  dispose(); assert.equal(handlers.size, 0);
});

