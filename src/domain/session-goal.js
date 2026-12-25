const fail = (code, message) => Object.assign(new TypeError(message), { code: 'SESSION_GOAL_' + code });
const invalid = () => fail('INVALID', 'Invalid session goal.');
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const keys = (value, allowed) => record(value) && Object.keys(value).every(key => allowed.includes(key));
const text = (value, limit) => typeof value === 'string' && value.trim().length > 0 && value.length <= limit
  && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value);
function clauses(value) {
  if (!Array.isArray(value) || value.length > 100 || value.some(item => !text(item, 2048))
      || new Set(value).size !== value.length) throw invalid();
  return [...value];
}

export function validateSessionGoal(goal) {
  if (!keys(goal, ['original', 'conditions', 'constraints']) || !text(goal.original, 65536)) throw invalid();
  return { original: goal.original, conditions: clauses(goal.conditions), constraints: clauses(goal.constraints) };
}

export function createSessionGoalState() {
  return { schema_version: 1, revision: 0, goal: null, mode_enabled: false, progress: null };
}

export function validateSessionGoalState(state) {
  if (!keys(state, ['schema_version', 'revision', 'goal', 'mode_enabled', 'progress']) || state.schema_version !== 1
      || !Number.isSafeInteger(state.revision) || state.revision < 0 || typeof state.mode_enabled !== 'boolean'
      || (state.mode_enabled && state.goal === null)
      || !(state.progress === null || (record(state.progress) && JSON.stringify(state.progress).length <= 65536))) throw invalid();
  return { schema_version: 1, revision: state.revision, goal: state.goal === null ? null : validateSessionGoal(state.goal),
    mode_enabled: state.mode_enabled, progress: structuredClone(state.progress) };
}

export function applySessionGoalChange(previous, change, expectedRevision) {
  const state = validateSessionGoalState(previous);
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision !== state.revision) {
    throw fail('STALE', 'Session goal has changed.');
  }
  if (!keys(change, ['action', 'goal']) || !['set', 'edit', 'clear', 'enable', 'disable', 'set-and-enable'].includes(change.action)) throw invalid();
  const { action } = change;
  if (['set', 'edit', 'set-and-enable'].includes(action)) {
    if (action === 'set' && state.goal !== null) throw fail('EXISTS', 'Session goal already exists.');
    if (action === 'edit' && state.goal === null) throw fail('REQUIRED', 'A session goal is required.');
    state.goal = validateSessionGoal(change.goal);
    // Editing the original goal preserves explicitly saved additional instructions.
    const instructions = action === 'edit' ? state.progress?.user_goal_instructions : undefined;
    state.progress = instructions === undefined ? null : { user_goal_instructions: instructions };
    if (action === 'set-and-enable') state.mode_enabled = true;
  } else {
    if (Object.hasOwn(change, 'goal')) throw invalid();
    if (action === 'clear') { state.goal = null; state.mode_enabled = false; state.progress = null; }
    if (action === 'enable') {
      if (state.goal === null) throw fail('REQUIRED', 'A session goal is required.');
      state.mode_enabled = true;
    }
    if (action === 'disable') state.mode_enabled = false;
  }
  if (state.revision === Number.MAX_SAFE_INTEGER) throw invalid();
  state.revision++;
  return state;
}
