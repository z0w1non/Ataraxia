import { applySessionGoalChange, createSessionGoalState, validateSessionGoal, validateSessionGoalState } from '../domain/session-goal.js';

const denied = () => Object.assign(new Error('An explicit user request is required.'), { code: 'SESSION_GOAL_INTENT_REQUIRED' });
const identifier = value => typeof value === 'string' && value.length > 0 && value.length <= 256
  && !/[\u0000-\u001f\u007f]/u.test(value);
const actions = new Set(['set', 'edit', 'clear', 'enable', 'disable', 'set-and-enable']);

export function createSessionGoalApplication({ getSession, mutateSession, agentPermissions, hashText,
  verifyUserIntent = async () => null, onGoalChanged = () => {} } = {}) {
  if (![getSession, mutateSession, verifyUserIntent, hashText, onGoalChanged].every(port => typeof port === 'function')
      || typeof agentPermissions?.runAll !== 'function') throw new TypeError('Session goal application requires trusted ports.');
  function context(project, session) {
    if (!identifier(project) || !identifier(session)) throw denied();
  }
  async function get(project, session) {
    context(project, session);
    const state = await getSession(project, session);
    return state == null ? createSessionGoalState() : validateSessionGoalState(state);
  }
  async function change(project, session, proposal, revision, { workflow = false, signal } = {}) {
    context(project, session);
    signal?.throwIfAborted();
    const result = await mutateSession(project, session, current => {
      signal?.throwIfAborted();
      const state = applySessionGoalChange(current ?? createSessionGoalState(), proposal, revision);
      return { state };
    }, { workflow });
    onGoalChanged(project, session);
    return result;
  }
  // Direct calls are reserved for the trusted user interface.
  const userChange = (project, session, action, goal, revision) => change(project, session,
    goal === undefined ? { action } : { action, goal: validateSessionGoal(goal) }, revision);
  return Object.freeze({
    get,
    setGoal: (project, session, goal, revision) => userChange(project, session, 'set', goal, revision),
    editGoal: (project, session, goal, revision) => userChange(project, session, 'edit', goal, revision),
    clearGoal: (project, session, revision) => userChange(project, session, 'clear', undefined, revision),
    setMode(project, session, enabled, revision) {
      if (typeof enabled !== 'boolean') throw denied();
      return userChange(project, session, enabled ? 'enable' : 'disable', undefined, revision);
    },
    async applyUserRequest(project, session, input) {
      context(project, session);
      const proposal = structuredClone(input);
      if (!proposal || Object.keys(proposal).some(key => !['requestId', 'intentId', 'action', 'goal', 'revision'].includes(key))
          || !identifier(proposal.requestId) || !identifier(proposal.intentId) || !actions.has(proposal.action)
          || !Number.isSafeInteger(proposal.revision) || proposal.revision < 0) throw denied();
      const hasGoal = ['set', 'edit', 'set-and-enable'].includes(proposal.action);
      if (hasGoal) proposal.goal = validateSessionGoal(proposal.goal);
      else if (Object.hasOwn(proposal, 'goal')) throw denied();
      const envelope = { project, session, ...proposal };
      const verified = await verifyUserIntent(structuredClone(envelope));
      if (!verified || verified.source !== 'user' || ['project', 'session', 'requestId', 'intentId', 'action', 'revision']
        .some(key => verified[key] !== envelope[key])
          || (hasGoal && (verified.original !== proposal.goal.original
            || JSON.stringify(validateSessionGoal(verified.goal)) !== JSON.stringify(proposal.goal)))) throw denied();
      const current = await get(project, session);
      if (current.revision !== proposal.revision) {
        throw Object.assign(new Error('Session goal has changed.'), { code: 'SESSION_GOAL_STALE' });
      }
      const operations = {
        set: ['goal.set'], edit: ['goal.change'], clear: ['goal.clear'],
        enable: ['goal.mode.enable'], disable: ['goal.mode.disable'],
        'set-and-enable': [current.goal === null ? 'goal.set' : 'goal.change', 'goal.mode.enable'],
      }[proposal.action];
      const payloadHash = hashText(JSON.stringify({ action: proposal.action, revision: proposal.revision,
        ...(hasGoal ? { goal: proposal.goal } : {}) }));
      if (typeof payloadHash !== 'string' || !/^[a-f0-9]{64}$/u.test(payloadHash)) throw denied();
      const requests = operations.map(operation => ({ project, session, requestId: proposal.requestId,
        operation, target: { id: session, payloadHash } }));
      return agentPermissions.runAll(requests, signal => change(project, session,
        hasGoal ? { action: proposal.action, goal: proposal.goal } : { action: proposal.action },
        proposal.revision, { workflow: true, signal }));
    },
  });
}
