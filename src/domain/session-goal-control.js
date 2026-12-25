import { validateSessionGoalState } from './session-goal.js';

const error = code => Object.assign(new Error('Session goal control: ' + code), { code: 'SESSION_GOAL_CONTROL_' + code });
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const integer = value => Number.isSafeInteger(value) && value >= 0;
const identifier = value => typeof value === 'string' && /^[A-Za-z0-9_.:-]{1,160}$/u.test(value);
const keyValid = value => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
const defaults = { requests: 30, elapsed_minutes: 120, no_progress: 3, same_failure: 3 };
const limitNames = Object.keys(defaults);
const statuses = ['ready', 'running', 'paused', 'stopped'];
const reasons = [null, 'not_started', 'manual_stop', 'mode_disabled', 'goal_changed', 'restart', 'interrupted',
  'requests_limit', 'elapsed_minutes_limit', 'no_progress_limit', 'same_failure_limit',
  'evidence_required', 'user_input', 'permission_required', 'completed', 'execution_failed'];
const continuationPauses = ['evidence_required', 'user_input', 'permission_required', 'completed', 'execution_failed'];
function validLimit(value) {
  return record(value) && Object.keys(value).every(key => ['enabled', 'value'].includes(key))
    && typeof value.enabled === 'boolean' && integer(value.value) && value.value > 0 && value.value <= 1_000_000;
}
function checkTime(now) { if (!integer(now)) throw error('CLOCK'); }
function validate(control) {
  if (!record(control) || control.schema_version !== 1 || !integer(control.revision) || !integer(control.goal_revision)
      || !keyValid(control.goal_key) || !statuses.includes(control.status) || !reasons.includes(control.reason)
      || typeof control.restart_auto_resume !== 'boolean' || !record(control.limits)
      || Object.keys(control.limits).length !== limitNames.length || !limitNames.every(name => validLimit(control.limits[name]))
      || !record(control.usage) || !['requests', 'elapsed_ms', 'no_progress', 'same_failure'].every(name => integer(control.usage[name]))
      || !(control.usage.last_failure === null || identifier(control.usage.last_failure))
      || !(control.active_request === null || identifier(control.active_request))
      || !(control.started_ms === null || integer(control.started_ms))
      || (control.status === 'running' && (!control.active_request || control.started_ms === null))
      || (control.status !== 'running' && control.started_ms !== null)) throw error('INVALID');
  return structuredClone(control);
}

export function createGoalControl(goal, goalKey) {
  const state = validateSessionGoalState(goal);
  if (!state.goal || !keyValid(goalKey)) throw error('INVALID');
  return { schema_version: 1, revision: 0, goal_revision: state.revision, goal_key: goalKey,
    limits: Object.fromEntries(limitNames.map(name => [name, { enabled: true, value: defaults[name] }])),
    restart_auto_resume: false, status: 'paused', reason: 'not_started',
    usage: { requests: 0, elapsed_ms: 0, no_progress: 0, same_failure: 0, last_failure: null },
    active_request: null, started_ms: null };
}

export function synchronizeGoalControl(goal, control, goalKey, now) {
  checkTime(now);
  const state = validateSessionGoalState(goal);
  if (!state.goal || !keyValid(goalKey)) throw error('INVALID');
  if (control == null) return createGoalControl(state, goalKey);
  const current = validate(control);
  if (current.goal_key !== goalKey) {
    const fresh = createGoalControl(state, goalKey);
    fresh.revision = current.revision + 1;
    fresh.reason = 'goal_changed';
    return fresh;
  }
  if (current.goal_revision !== state.revision) {
    accrue(current, now, true);
    current.goal_revision = state.revision;
    current.revision++;
    if (current.status !== 'stopped') { current.status = 'paused'; current.reason = 'goal_changed'; }
    current.started_ms = null;
  }
  if (!state.mode_enabled && current.status !== 'stopped') {
    accrue(current, now);
    current.status = 'paused'; current.reason = 'mode_disabled'; current.started_ms = null;
    current.revision++;
  }
  return current;
}

function accrue(control, now, allowBackward = false) {
  if (control.started_ms === null) return;
  if (now < control.started_ms) {
    if (allowBackward) return;
    throw error('CLOCK');
  }
  const elapsed = control.usage.elapsed_ms + now - control.started_ms;
  if (!integer(elapsed)) throw error('INVALID');
  control.usage.elapsed_ms = elapsed;
  control.started_ms = now;
}
function limitReason(control, running = false) {
  const { limits, usage } = control;
  if (!running && limits.requests.enabled && usage.requests >= limits.requests.value) return 'requests_limit';
  if (limits.elapsed_minutes.enabled && usage.elapsed_ms >= limits.elapsed_minutes.value * 60_000) return 'elapsed_minutes_limit';
  if (limits.no_progress.enabled && usage.no_progress >= limits.no_progress.value) return 'no_progress_limit';
  if (limits.same_failure.enabled && usage.same_failure >= limits.same_failure.value) return 'same_failure_limit';
  return null;
}
function pause(control, reason) {
  control.status = 'paused'; control.reason = reason; control.started_ms = null;
}

export function transitionGoalControl(goal, control, goalKey, event, now, expected) {
  const current = synchronizeGoalControl(goal, control, goalKey, now);
  if (!expected || expected.goalRevision !== goal.revision || expected.controlRevision !== current.revision) throw error('STALE');
  if (!record(event) || !['configure', 'resume', 'stop', 'restart', 'begin', 'finish', 'tick', 'interrupt', 'pause'].includes(event.type)) throw error('INVALID');
  accrue(current, now, ['stop', 'interrupt', 'restart'].includes(event.type));
  switch (event.type) {
    case 'configure': {
      if (event.limits !== undefined) {
        if (!record(event.limits) || Object.keys(event.limits).some(name => !limitNames.includes(name))) throw error('INVALID');
        for (const [name, patch] of Object.entries(event.limits)) {
          if (!record(patch) || Object.keys(patch).some(key => !['enabled', 'value'].includes(key))) throw error('INVALID');
          const updated = { ...current.limits[name], ...patch };
          if (!validLimit(updated)) throw error('INVALID');
          current.limits[name] = updated;
        }
      }
      if (event.restart_auto_resume !== undefined) {
        if (typeof event.restart_auto_resume !== 'boolean') throw error('INVALID');
        current.restart_auto_resume = event.restart_auto_resume;
      }
      if (current.status === 'running' || current.status === 'ready') {
        const reason = limitReason(current, current.status === 'running');
        if (reason) pause(current, reason);
      }
      break;
    }
    case 'resume': {
      if (!goal.mode_enabled || current.active_request !== null) throw error('BLOCKED');
      const reason = limitReason(current);
      if (reason) throw error('LIMIT');
      current.status = 'ready'; current.reason = null; break;
    }
    case 'stop':
      current.status = 'stopped'; current.reason = 'manual_stop'; current.started_ms = null; break;
    case 'interrupt':
      if (current.status === 'running') pause(current, 'interrupted');
      break;
    case 'pause':
      if (!continuationPauses.includes(event.reason) || current.active_request !== null || current.status === 'stopped') throw error('BLOCKED');
      pause(current, event.reason); break;
    case 'restart': {
      if (current.status === 'stopped') break;
      if (current.active_request !== null) { pause(current, 'interrupted'); break; }
      if (current.status === 'paused' && continuationPauses.includes(current.reason)) break;
      const reason = limitReason(current);
      if (reason) pause(current, reason);
      else if (current.restart_auto_resume && goal.mode_enabled && (current.status === 'ready' || current.reason === 'restart')) {
        current.status = 'ready'; current.reason = null;
      } else pause(current, 'restart');
      break;
    }
    case 'begin':
      if (!identifier(event.requestId) || !goal.mode_enabled || current.status !== 'ready'
          || current.active_request !== null || limitReason(current)) throw error('BLOCKED');
      current.usage.requests++;
      current.active_request = event.requestId; current.started_ms = now; current.status = 'running'; current.reason = null;
      break;
    case 'finish': {
      if (!identifier(event.requestId) || current.active_request !== event.requestId || typeof event.progress !== 'boolean'
          || !(event.failure === undefined || event.failure === null || identifier(event.failure))) throw error('INVALID');
      current.usage.no_progress = event.progress ? 0 : current.usage.no_progress + 1;
      current.usage.same_failure = event.failure
        ? (current.usage.last_failure === event.failure ? current.usage.same_failure + 1 : 1) : 0;
      current.usage.last_failure = event.failure ?? null;
      current.active_request = null; current.started_ms = null;
      if (current.status === 'running') {
        const reason = limitReason(current);
        if (reason) pause(current, reason);
        else { current.status = 'ready'; current.reason = null; }
      }
      break;
    }
    case 'tick': {
      if (current.status === 'running') {
        const reason = limitReason(current, true);
        if (reason) pause(current, reason);
      }
      break;
    }
  }
  current.revision++;
  return validate(current);
}
