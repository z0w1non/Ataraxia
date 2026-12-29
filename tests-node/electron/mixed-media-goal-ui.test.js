import test from 'node:test';
import assert from 'node:assert/strict';
import { connectMixedMediaGoal } from '../../src/electron/mixed-media-goal-ui.js';

test('混合目標の進捗照合は重複せず終了後の応答を表示しない', async () => {
  const names = ['plan', 'status', 'load', 'example', 'save', 'check', 'run', 'cancel', 'retry-id', 'retry'];
  const elements = new Map(names.map(name => [name, { value: '', textContent: '', listeners: new Map(),
    addEventListener(event, fn) { this.listeners.set(event, fn); }, removeEventListener(event) { this.listeners.delete(event); } }]));
  const document = { querySelector: selector => elements.get(selector.replace('#mixed-goal-', '')) };
  const state = { revision: 1, plan: { mode: 'active', maxJobs: 1, items: [] } };
  let tick, finishRun, finishCheck, enterRun, enterCheck, checks = 0, cancelled;
  const running = new Promise(resolve => { enterRun = resolve; });
  const checking = new Promise(resolve => { enterCheck = resolve; });
  const result = id => ({ entries: [{ id, status: 'complete' }], remainingBudget: 0 });
  const dispose = connectMixedMediaGoal({ document, format: key => key,
    scheduleInterval: callback => { tick = callback; return 0; }, cancelInterval: id => { cancelled = id; },
    api: { read: async () => state, save: async () => state, retry: async () => {}, cancel: async () => {},
      run: async () => new Promise(resolve => { finishRun = resolve; enterRun(); }),
      check: async () => {
        if (++checks === 1) return new Promise(resolve => { finishCheck = resolve; enterCheck(); });
        return result('current');
      } } });
  const click = name => elements.get(name).listeners.get('click')();
  try {
    await click('load');
    const operation = click('run'); await running;
    const poll = tick(); await checking; await tick();
    assert.equal(checks, 1);
    finishRun({}); await operation;
    const status = elements.get('status').textContent;
    assert.match(status, /current/u); assert.equal(cancelled, 0);
    finishCheck(result('stale')); await poll;
    assert.equal(elements.get('status').textContent, status);
  } finally { dispose(); }
});
