import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createSessionGoalApplication } from '../../src/application/session-goal-application.js';
import { createAgentPermissionApplication } from '../../src/application/agent-permission-application.js';

const goal = { original: 'Prepare report', conditions: ['Report saved'], constraints: [] };
function fixture({ verified = true, denied = false } = {}) {
  const states = new Map();
  let writes = 0;
  const operations = [];
  const app = createSessionGoalApplication({
    getSession: async (project, id) => structuredClone(states.get(JSON.stringify([project, id])) ?? null),
    mutateSession: async (project, id, mutate) => {
      const key = JSON.stringify([project, id]);
      const result = mutate(structuredClone(states.get(key) ?? null));
      states.set(key, result.state); writes++; return structuredClone(result.state);
    },
    agentPermissions: { async runAll(requests, execute) {
      operations.push(...requests.map(item => item.operation));
      if (denied) throw Object.assign(new Error('Denied'), { code: 'AGENT_PERMISSION_DENIED' });
      return execute(new AbortController().signal);
    } },
    hashText: text => createHash('sha256').update(text).digest('hex'),
    verifyUserIntent: async input => verified ? { ...input, source: 'user', original: goal.original } : { ...input, source: 'model' },
  });
  return { app, operations, writes: () => writes };
}
const intent = { requestId: 'r', intentId: 'i', action: 'set', goal, revision: 0 };

test('explicit conversation setting is authorized separately and never enables mode implicitly', async () => {
  const f = fixture();
  const state = await f.app.applyUserRequest('p', 's', intent);
  assert.equal(state.mode_enabled, false);
  assert.deepEqual(f.operations, ['goal.set']);
  assert.equal(f.writes(), 1);
});

test('quoted or automated requests and denied permissions never write', async () => {
  for (const f of [fixture({ verified: false }), fixture({ denied: true })]) {
    await assert.rejects(f.app.applyUserRequest('p', 's', intent));
    assert.equal(f.writes(), 0);
  }
});

test('combined requests require both permissions before a single mutation', async () => {
  const f = fixture();
  const state = await f.app.applyUserRequest('p', 's', { ...intent, action: 'set-and-enable' });
  assert.equal(state.mode_enabled, true);
  assert.deepEqual(f.operations, ['goal.set', 'goal.mode.enable']);
  assert.equal(f.writes(), 1);
});

test('trusted edits use revisions, clear the mode, and leave other sessions unchanged', async () => {
  const f = fixture();
  const initial = await f.app.get('p', 's');
  const set = await f.app.setGoal('p', 's', goal, initial.revision);
  const enabled = await f.app.setMode('p', 's', true, set.revision);
  const edited = await f.app.editGoal('p', 's', { ...goal, original: 'Revised report' }, enabled.revision);
  assert.equal(edited.mode_enabled, true);
  await assert.rejects(async () => f.app.clearGoal('p', 's', set.revision), { code: 'SESSION_GOAL_STALE' });
  const cleared = await f.app.clearGoal('p', 's', edited.revision);
  assert.equal(cleared.goal, null);
  assert.equal(cleared.mode_enabled, false);
  assert.equal((await f.app.get('p', 'other')).goal, null);
  assert.equal((await f.app.get('other', 's')).goal, null);
  assert.equal(f.writes(), 4);
  assert.deepEqual(f.operations, []);
});

test('a denied mode permission prevents the entire combined request', async () => {
  let writes = 0;
  const permissions = createAgentPermissionApplication({
    loadPolicies: async () => [{ rules: [
      { operation: 'goal.set', decision: 'allow' }, { operation: 'goal.mode.enable', decision: 'deny' },
    ] }],
    now: () => 100, createId: () => 'id', audit: async () => {},
    hashText: text => createHash('sha256').update(text).digest('hex'),
  });
  const app = createSessionGoalApplication({
    getSession: async () => null, mutateSession: async () => { writes++; },
    agentPermissions: permissions, hashText: text => createHash('sha256').update(text).digest('hex'),
    verifyUserIntent: async envelope => ({ ...envelope, source: 'user', original: goal.original }),
  });
  await assert.rejects(app.applyUserRequest('p', 's', { ...intent, action: 'set-and-enable' }),
    { code: 'AGENT_PERMISSION_DENIED' });
  assert.equal(writes, 0);
});
