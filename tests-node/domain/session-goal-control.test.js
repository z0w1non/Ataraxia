import test from 'node:test';
import assert from 'node:assert/strict';
import { createGoalControl, synchronizeGoalControl, transitionGoalControl } from '../../src/domain/session-goal-control.js';

const goal = { schema_version: 1, revision: 2, goal: { original: 'Report', conditions: [], constraints: [] },
  mode_enabled: true, progress: null };
const key = 'a'.repeat(64);
const change = (control, event, now = 100, state = goal) =>
  transitionGoalControl(state, control, key, event, now, { goalRevision: state.revision, controlRevision: control.revision });

test('evidence and completion pauses cannot restart automatically', () => {
  for (const reason of ['evidence_required', 'user_input', 'permission_required', 'completed', 'execution_failed']) {
    let control = change(createGoalControl(goal, key), { type: 'resume' });
    control = change(control, { type: 'configure', restart_auto_resume: true });
    control = change(control, { type: 'pause', reason });
    control = change(control, { type: 'restart' });
    assert.equal(control.status, 'paused');
    assert.equal(control.reason, reason);
  }
});

test('limits default independently and can be disabled and re-enabled without losing values', () => {
  let control = createGoalControl(goal, key);
  assert.deepEqual(Object.values(control.limits).map(item => item.value), [30, 120, 3, 3]);
  assert.equal(control.restart_auto_resume, false);
  control = change(control, { type: 'configure', limits: { requests: { enabled: false, value: 42 } } });
  assert.equal(control.limits.elapsed_minutes.enabled, true);
  control = change(control, { type: 'configure', limits: { requests: { enabled: true } } });
  assert.deepEqual(control.limits.requests, { enabled: true, value: 42 });
  assert.throws(() => change(control, { type: 'configure', limits: { requests: { value: 0 } } }));
});

test('virtual clock runs 120 cycles and enforces individual limits and manual stop', () => {
  let control = createGoalControl(goal, key);
  control = change(control, { type: 'configure', limits: Object.fromEntries(
    Object.keys(control.limits).map(name => [name, { enabled: false }])) });
  control = change(control, { type: 'resume' });
  for (let i = 0; i < 120; i++) {
    control = change(control, { type: 'begin', requestId: 'r' + i }, i * 10 + 100);
    control = change(control, { type: 'finish', requestId: 'r' + i, progress: true }, i * 10 + 105);
  }
  assert.equal(control.usage.requests, 120);
  assert.equal(control.usage.elapsed_ms, 600);
  control = change(control, { type: 'stop' }, 2000);
  control = change(control, { type: 'configure', restart_auto_resume: true }, 2000);
  control = change(control, { type: 'restart' }, 2000);
  assert.equal(control.status, 'stopped');
  assert.throws(() => change(control, { type: 'begin', requestId: 'extra' }, 2000));
});

test('limits pause at boundaries and preserve counters across restart and stale changes', () => {
  let control = createGoalControl(goal, key);
  control = change(control, { type: 'configure', limits: { requests: { value: 1 } } });
  control = change(control, { type: 'resume' });
  control = change(control, { type: 'begin', requestId: 'r' });
  control = change(control, { type: 'finish', requestId: 'r', progress: false, failure: 'network' }, 120);
  assert.equal(control.status, 'paused');
  assert.equal(control.reason, 'requests_limit');
  assert.throws(() => change(control, { type: 'resume' }, 120));
  assert.throws(() => transitionGoalControl(goal, control, key, { type: 'stop' }, 120,
    { goalRevision: 1, controlRevision: control.revision }), { code: 'SESSION_GOAL_CONTROL_STALE' });
  const changed = synchronizeGoalControl({ ...goal, revision: 3, goal: { ...goal.goal, original: 'New' } },
    control, 'b'.repeat(64), 120);
  assert.equal(changed.usage.requests, 0);
  assert.notEqual(changed.status, 'ready');
});

test('elapsed, no-progress and repeated-failure limits stop independently', () => {
  for (const name of ['elapsed_minutes', 'no_progress', 'same_failure']) {
    let control = createGoalControl(goal, key);
    control = change(control, { type: 'configure', limits: {
      ...Object.fromEntries(Object.keys(control.limits).map(limit => [limit, { enabled: limit === name }])),
      [name]: { enabled: true, value: 1 },
    } });
    control = change(control, { type: 'resume' });
    control = change(control, { type: 'begin', requestId: 'r' });
    if (name === 'elapsed_minutes') control = change(control, { type: 'tick' }, 60_100);
    else control = change(control, { type: 'finish', requestId: 'r', progress: name !== 'no_progress',
      ...(name === 'same_failure' ? { failure: 'network' } : {}) }, 110);
    assert.equal(control.status, 'paused');
    assert.equal(control.reason, name + '_limit');
  }
});

test('manual stop remains durable even when the clock moves backwards', () => {
  let control = createGoalControl(goal, key);
  control = change(control, { type: 'resume' }, 100);
  control = change(control, { type: 'begin', requestId: 'r' }, 200);
  control = change(control, { type: 'stop' }, 150);
  assert.equal(control.status, 'stopped');
  assert.equal(control.started_ms, null);
  assert.equal(change(control, { type: 'restart' }, 150).status, 'stopped');
});

test('restart never resumes an interrupted request even when opted in', () => {
  let control = createGoalControl(goal, key);
  control = change(control, { type: 'configure', restart_auto_resume: true });
  control = change(control, { type: 'resume' });
  control = change(control, { type: 'begin', requestId: 'r' });
  control = change(control, { type: 'restart' }, 200);
  assert.equal(control.status, 'paused');
  assert.equal(control.reason, 'interrupted');
  assert.equal(control.active_request, 'r');
  assert.throws(() => change(control, { type: 'resume' }, 200));
  control = change(control, { type: 'finish', requestId: 'r', progress: false }, 200);
  assert.equal(change(control, { type: 'resume' }, 200).status, 'ready');
});
