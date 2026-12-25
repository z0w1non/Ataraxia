import { createGoalControl, synchronizeGoalControl, transitionGoalControl } from '../domain/session-goal-control.js';
import { validateSessionGoalState } from '../domain/session-goal.js';

const fail = code => Object.assign(new Error('Session goal control: ' + code), { code: 'SESSION_GOAL_CONTROL_' + code });
const id = value => typeof value === 'string' && /^[A-Za-z0-9_.:-]{1,160}$/u.test(value);
const scheduleDefault = (delay, callback) => {
  const timer = setTimeout(callback, Math.min(delay, 2_147_483_647));
  timer.unref?.();
  return () => clearTimeout(timer);
};
const key = (project, session) => JSON.stringify([project, session]);

export function createSessionGoalControlApplication({ getSession, mutateSession, agentPermissions, now, hashText,
  checkRequestBudget, verifyUserIntent = async () => null, schedule = scheduleDefault, onCancel = () => {} } = {}) {
  if (![getSession, mutateSession, now, hashText, checkRequestBudget, verifyUserIntent, schedule, onCancel].every(port => typeof port === 'function')
      || typeof agentPermissions?.runAll !== 'function') throw fail('INVALID');
  const active = new Map(), initialized = new Set();
  function context(project, session) {
    if (!id(project) || !id(session)) throw fail('INVALID');
  }
  function goalKey(goal) {
    if (!goal) throw fail('REQUIRED');
    const state = validateSessionGoalState(goal);
    if (!state.goal) throw fail('REQUIRED');
    const digest = hashText(JSON.stringify(state.goal));
    if (!/^[a-f0-9]{64}$/u.test(digest)) throw fail('INVALID');
    return digest;
  }
  function synced(goal, control) {
    return synchronizeGoalControl(goal, control, goalKey(goal), now());
  }
  function cancel(project, session) {
    const location = key(project, session);
    initialized.delete(location);
    const entry = active.get(location);
    if (entry) {
      entry.controller.abort(fail('STOPPED'));
      entry.cancelTimer?.();
    }
    onCancel(project, session);
  }
  async function get(project, session) {
    context(project, session);
    const { goal, control } = await getSession(project, session);
    if (!goal?.goal) return null;
    return synced(goal, control);
  }
  async function update(project, session, event, expected, signal) {
    context(project, session);
    signal?.throwIfAborted();
    const result = await mutateSession(project, session, ({ goal, control }) => {
      signal?.throwIfAborted();
      return { control: transitionGoalControl(goal, control, goalKey(goal), event, now(), expected) };
    }, { workflow: true });
    if (result.status === 'paused' || result.status === 'stopped') cancel(project, session);
    else if (event.type === 'configure' && result.status === 'running') active.get(key(project, session))?.arm?.(result);
    return result;
  }
  function requests(project, session, requestId, operations, payload) {
    if (!id(requestId)) throw fail('INVALID');
    const payloadHash = hashText(JSON.stringify(payload));
    if (typeof payloadHash !== 'string' || !/^[a-f0-9]{64}$/u.test(payloadHash)) throw fail('INVALID');
    return operations.map(operation => ({ project, session, requestId, operation, target: { id: session, payloadHash } }));
  }
  async function tick(project, session) {
    const control = await get(project, session);
    if (!control) throw fail('REQUIRED');
    return update(project, session, { type: 'tick' }, { goalRevision: control.goal_revision, controlRevision: control.revision });
  }
  async function interrupt(project, session) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const control = await get(project, session);
      if (!control || control.status !== 'running') return;
      try {
        await update(project, session, { type: 'interrupt' },
          { goalRevision: control.goal_revision, controlRevision: control.revision });
        return;
      } catch (failure) { if (failure?.code !== 'SESSION_GOAL_CONTROL_STALE') throw failure; }
    }
  }
  return Object.freeze({
    get,
    configureUser: (project, session, settings, expected) => update(project, session, { ...structuredClone(settings), type: 'configure' }, expected),
    async configureAgent({ project, session, requestId, intentId, settings, expected, signal }) {
      const envelope = structuredClone({ project, session, requestId, intentId, settings, expected });
      const verified = await verifyUserIntent(structuredClone(envelope));
      if (!verified || verified.source !== 'user' || JSON.stringify(verified.envelope) !== JSON.stringify(envelope)) throw fail('INTENT_REQUIRED');
      return agentPermissions.runAll(requests(project, session, requestId, ['goal.limits.change'], envelope),
        authorized => update(project, session, { ...envelope.settings, type: 'configure' }, envelope.expected, authorized), { signal });
    },
    // These methods are trusted user or workflow ports. No model tool may call them directly.
    stop(project, session, expected) {
      context(project, session);
      cancel(project, session);
      return update(project, session, { type: 'stop' }, expected);
    },
    // Trusted continuation control can only reduce execution authority.
    pause: (project, session, reason, expected) => update(project, session, { type: 'pause', reason }, expected),
    async resume(project, session, expected) {
      const result = await update(project, session, { type: 'resume' }, expected);
      initialized.add(key(project, session));
      return result;
    },
    async onRestart(project, session, expected) {
      const result = await update(project, session, { type: 'restart' }, expected);
      initialized.add(key(project, session));
      return result;
    },
    tick,
    async authorizeDispatch({ project, session, requestId, goalRevision, controlRevision, signal } = {}) {
      context(project, session);
      if (!(signal instanceof AbortSignal)) return false;
      signal.throwIfAborted();
      const entry = active.get(key(project, session));
      if (!entry || entry.requestId !== requestId || entry.signal !== signal) return false;
      const current = await get(project, session);
      signal.throwIfAborted();
      return Boolean(current && current.status === 'running' && current.active_request === requestId
        && current.goal_revision === goalRevision && current.revision === controlRevision);
    },
    async beginRequest({ project, session, requestId, expected, signal }) {
      context(project, session);
      const request = structuredClone(expected);
      const location = key(project, session);
      if (!initialized.has(location) || active.has(location)) throw fail('BLOCKED');
      const controller = new AbortController();
      const combined = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
      const entry = { controller, requestId, cancelTimer: null, signal: null };
      active.set(location, entry);
      let ready, failed, reserved = false;
      const reservation = new Promise((resolve, reject) => { ready = resolve; failed = reject; });
      entry.lease = agentPermissions.runAll(requests(project, session, requestId,
        ['agent.autonomous', 'goal.request.send'], { requestId, expected: request }),
      async authorized => {
          authorized.throwIfAborted();
          if (await checkRequestBudget({ project, session, requestId, goalRevision: request?.goalRevision, signal: authorized }) !== true) {
            throw fail('BUDGET');
          }
          authorized.throwIfAborted();
          const control = await update(project, session, { type: 'begin', requestId }, request, authorized);
          authorized.throwIfAborted();
          let onAbort;
          const held = new Promise((resolve, reject) => {
            entry.release = resolve;
            onAbort = () => reject(authorized.reason);
            authorized.addEventListener('abort', onAbort, { once: true });
          });
          reserved = true;
          ready({ control, signal: authorized });
          try { await held; } finally { authorized.removeEventListener('abort', onAbort); }
        }, { signal: combined }).catch(async failure => {
          const needsInterrupt = reserved && !controller.signal.aborted;
          controller.abort(failure);
          entry.cancelTimer?.();
          if (!reserved) {
            failed(failure);
            if (active.get(location) === entry) active.delete(location);
          }
          if (needsInterrupt) {
            try { await interrupt(project, session); } catch { /* the aborted lease still prevents dispatch */ }
          }
        });
      try {
        const { control, signal: authorized } = await reservation;
        authorized.throwIfAborted();
        entry.signal = authorized;
        entry.arm = current => {
          entry.cancelTimer?.();
          entry.cancelTimer = null;
          if (!current.limits.elapsed_minutes.enabled) return;
          const remaining = current.limits.elapsed_minutes.value * 60_000 - current.usage.elapsed_ms;
          entry.cancelTimer = schedule(remaining, () => {
            tick(project, session).then(result => {
              if (result.status === 'running') entry.arm(result);
            }).catch(() => controller.abort(fail('STOPPED')));
          });
        };
        entry.arm(control);
        // This reservation never sends a request. The eventual sender must recheck
        // the goal, control revision, permission and request budget before dispatch.
        return { control, signal: authorized };
      } catch (failure) {
        controller.abort(failure);
        entry.cancelTimer?.();
        if (!reserved && active.get(location) === entry) active.delete(location);
        throw failure;
      }
    },
    async finishRequest(project, session, requestId, outcome, expected) {
      if (!outcome || typeof outcome !== 'object' || Array.isArray(outcome)
          || Object.keys(outcome).some(name => !['progress', 'failure'].includes(name))) throw fail('INVALID');
      const result = await update(project, session, { type: 'finish', requestId, progress: outcome.progress,
        ...(outcome.failure !== undefined ? { failure: outcome.failure } : {}) }, expected);
      const location = key(project, session), entry = active.get(location);
      entry?.cancelTimer?.();
      entry?.release?.();
      await entry?.lease;
      if (entry) active.delete(location);
      return result;
    },
    async dispose() {
      const entries = [...active.entries()];
      for (const [location] of entries) {
        const [project, session] = JSON.parse(location);
        cancel(project, session);
      }
      await Promise.all(entries.map(async ([location, entry]) => {
        const [project, session] = JSON.parse(location);
        try { await interrupt(project, session); } finally { await entry.lease; }
      }));
      active.clear();
      initialized.clear();
    },
    cancel,
  });
}
