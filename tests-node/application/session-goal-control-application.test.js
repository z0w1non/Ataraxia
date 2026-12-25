import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createSessionGoalControlApplication } from '../../src/application/session-goal-control-application.js';
import { createAgentPermissionApplication } from '../../src/application/agent-permission-application.js';

const goal = { schema_version: 1, revision: 2, goal: { original: 'Report', conditions: [], constraints: [] },
  mode_enabled: true, progress: null };
const hashText = text => createHash('sha256').update(text).digest('hex');
function fixture({ budget = true, allowed = true } = {}) {
  let control = null, time = 100, writes = 0;
  const permissions = createAgentPermissionApplication({
    loadPolicies: async () => [{ rules: ['agent.autonomous', 'goal.request.send', 'goal.limits.change']
      .map(operation => ({ operation, decision: allowed ? 'allow' : 'deny' })) }],
    now: () => time, createId: () => 'id', hashText, audit: async () => {},
  });
  const createApp = () => createSessionGoalControlApplication({
    getSession: async () => ({ goal, control }),
    mutateSession: async (_project, _session, mutate) => {
      const result = mutate({ goal, control }); control = result.control; writes++; return structuredClone(control);
    },
    agentPermissions: permissions, now: () => time, hashText, checkRequestBudget: async () => budget,
    schedule: () => () => {},
  });
  return { app: createApp(), createApp, permissions, setTime: value => { time = value; }, writes: () => writes };
}
const expected = control => ({ goalRevision: control.goal_revision, controlRevision: control.revision });
test('budget and permission are mandatory even when every limit is disabled', async () => {
  for (const options of [{ budget: false }, { allowed: false }]) {
    const f = fixture(options);
    let state = await f.app.get('p', 's');
    state = await f.app.configureUser('p', 's', { limits: Object.fromEntries(
      Object.keys(state.limits).map(name => [name, { enabled: false }])) }, expected(state));
    state = await f.app.resume('p', 's', expected(state));
    const writes = f.writes();
    await assert.rejects(f.app.beginRequest({ project: 'p', session: 's', requestId: 'r', expected: expected(state) }));
    assert.equal(f.writes(), writes);
  }
});
test('manual stop and permission revocation abort a live reservation', async () => {
  for (const revoke of [false, true]) {
    const f = fixture();
    let state = await f.app.get('p', 's');
    state = await f.app.resume('p', 's', expected(state));
    const reservation = await f.app.beginRequest({ project: 'p', session: 's', requestId: 'r', expected: expected(state) });
    if (revoke) f.permissions.invalidate();
    else await f.app.stop('p', 's', expected(reservation.control));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(reservation.signal.aborted, true);
    const stored = await f.app.get('p', 's');
    assert.equal(stored.status, revoke ? 'paused' : 'stopped');
    assert.equal(stored.reason, revoke ? 'interrupted' : 'manual_stop');
  }
});

test('dispatch requires the live reservation, matching signal and current revisions', async () => {
  const f = fixture();
  let state = await f.app.get('p', 's');
  state = await f.app.resume('p', 's', expected(state));
  const lease = await f.app.beginRequest({ project: 'p', session: 's', requestId: 'r', expected: expected(state) });
  const dispatch = { project: 'p', session: 's', requestId: 'r', goalRevision: 2,
    controlRevision: lease.control.revision, signal: lease.signal };
  assert.equal(await f.app.authorizeDispatch(dispatch), true);
  assert.equal(await f.app.authorizeDispatch({ ...dispatch, signal: new AbortController().signal }), false);
  await f.app.stop('p', 's', expected(lease.control));
  await assert.rejects(f.app.authorizeDispatch(dispatch));
  await f.app.dispose();
});

test('virtual elapsed limits cancel the reservation and retain its accounting', async () => {
  const f = fixture();
  let state = await f.app.get('p', 's');
  state = await f.app.configureUser('p', 's', { limits: { elapsed_minutes: { value: 1 } } }, expected(state));
  state = await f.app.resume('p', 's', expected(state));
  const reservation = await f.app.beginRequest({ project: 'p', session: 's', requestId: 'r', expected: expected(state) });
  f.setTime(60_100);
  const paused = await f.app.tick('p', 's');
  assert.equal(paused.reason, 'elapsed_minutes_limit');
  assert.equal(paused.usage.elapsed_ms, 60_000);
  assert.equal(reservation.signal.aborted, true);
  const finished = await f.app.finishRequest('p', 's', 'r', { progress: false }, expected(paused));
  assert.equal(finished.active_request, null);
  await assert.rejects(f.app.resume('p', 's', expected(finished)), { code: 'SESSION_GOAL_CONTROL_LIMIT' });
});

test('a fresh process cannot reserve from persisted ready state before restart handling', async () => {
  const f = fixture();
  let state = await f.app.get('p', 's');
  state = await f.app.resume('p', 's', expected(state));
  const restarted = f.createApp();
  await assert.rejects(restarted.beginRequest({ project: 'p', session: 's', requestId: 'r', expected: expected(state) }),
    { code: 'SESSION_GOAL_CONTROL_BLOCKED' });
  state = await restarted.onRestart('p', 's', expected(state));
  assert.equal(state.status, 'paused');
  assert.equal(state.reason, 'restart');
});

test('workflow outcomes cannot smuggle control events or change the request identity', async () => {
  const f = fixture();
  let state = await f.app.get('p', 's');
  state = await f.app.resume('p', 's', expected(state));
  const reservation = await f.app.beginRequest({ project: 'p', session: 's', requestId: 'r', expected: expected(state) });
  await assert.rejects(f.app.finishRequest('p', 's', 'r', { type: 'resume', progress: true }, expected(reservation.control)),
    { code: 'SESSION_GOAL_CONTROL_INVALID' });
  assert.equal((await f.app.get('p', 's')).status, 'running');
  await f.app.finishRequest('p', 's', 'r', { progress: true }, expected(reservation.control));
  await f.app.dispose();
});

test('unverified limit changes from a model do not write settings', async () => {
  const f = fixture();
  const state = await f.app.get('p', 's');
  await assert.rejects(f.app.configureAgent({ project: 'p', session: 's', requestId: 'r', intentId: 'i',
    settings: { limits: { requests: { enabled: false } } }, expected: expected(state) }),
  { code: 'SESSION_GOAL_CONTROL_INTENT_REQUIRED' });
  assert.equal(f.writes(), 0);
  assert.equal((await f.app.get('p', 's')).limits.requests.enabled, true);
});
