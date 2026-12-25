import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionGoalState, applySessionGoalChange } from '../../src/domain/session-goal.js';

const goal = { original: '  Make the report.\n', conditions: ['Report exists'], constraints: ['No external upload'] };
test('goal text and extracted conditions remain separate and setting does not enable the mode', () => {
  const initial = createSessionGoalState();
  const state = applySessionGoalChange(initial, { action: 'set', goal }, 0);
  assert.deepEqual(state.goal, goal);
  assert.equal(state.mode_enabled, false);
  assert.equal(state.revision, 1);
  assert.deepEqual(initial, createSessionGoalState());
});

test('editing invalidates progress and clearing preserves no active mode', () => {
  const state = applySessionGoalChange(createSessionGoalState(), { action: 'set-and-enable', goal }, 0);
  const edited = applySessionGoalChange({ ...state, progress: { status: 'complete' } },
    { action: 'edit', goal: { ...goal, original: 'Revised goal' } }, 1);
  assert.equal(edited.progress, null);
  const cleared = applySessionGoalChange(edited, { action: 'clear' }, 2);
  assert.equal(cleared.goal, null);
  assert.equal(cleared.mode_enabled, false);
});

test('missing goals, invalid content and stale revisions fail without mutation', () => {
  const initial = createSessionGoalState();
  assert.throws(() => applySessionGoalChange(initial, { action: 'enable' }, 0), { code: 'SESSION_GOAL_REQUIRED' });
  assert.throws(() => applySessionGoalChange(initial, { action: 'set', goal: { ...goal, conditions: [null] } }, 0),
    { code: 'SESSION_GOAL_INVALID' });
  assert.throws(() => applySessionGoalChange(initial, { action: 'set', goal }, 1), { code: 'SESSION_GOAL_STALE' });
  assert.deepEqual(initial, createSessionGoalState());
});
