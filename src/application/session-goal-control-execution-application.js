import { getSessionGoalControlRoles, bindSessionGoalControlRole, validateSessionGoalControlOutput } from '../domain/session-goal-control-roles.js';
import { evaluateSessionGoal } from '../domain/session-goal-evaluation.js';
import { validateSessionGoalState } from '../domain/session-goal.js';

const fail = code => Object.assign(new Error('Goal control proposal could not be produced.'), {
  code: 'SESSION_GOAL_CONTROL_' + code,
});
const identifier = value => typeof value === 'string' && value.length > 0 && value.length <= 256
  && !/[\u0000-\u001f\u007f]/u.test(value);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));

// All ports are supplied by trusted composition. In particular, the model route and
// shared budget must never come from a model response or an individual proposal.
export function createSessionGoalControlExecutionApplication({ executeRole, agentPermissions, loadSnapshot, resolveModel, hashText } = {}) {
  if (![executeRole, loadSnapshot, resolveModel, hashText].every(port => typeof port === 'function')
      || typeof agentPermissions?.runAll !== 'function') throw fail('INVALID');
  const digest = value => {
    const hash = hashText(JSON.stringify(value));
    if (typeof hash !== 'string' || !/^[a-f0-9]{64}$/u.test(hash)) throw fail('INVALID');
    return hash;
  };
  async function snapshotFor(project, session, signal) {
    signal?.throwIfAborted();
    const snapshot = structuredClone(await loadSnapshot(project, session, signal));
    signal?.throwIfAborted();
    if (!record(snapshot) || snapshot.project !== project || snapshot.session !== session || !identifier(snapshot.version)) throw fail('INVALID');
    const state = validateSessionGoalState(snapshot.goalState);
    if (!state.mode_enabled || !state.goal) throw fail('DISABLED');
    if (snapshot.goalRevision !== state.revision) throw fail('STALE');
    return snapshot;
  }
  async function modelFor(project, session, requestId, goalRevision, roleId, signal) {
    signal?.throwIfAborted();
    const route = await resolveModel({ project, session, requestId, goalRevision, roleId, signal });
    signal?.throwIfAborted();
    if (!record(route) || !record(route.config) || !identifier(route.revision) || !identifier(route.dataType)
        || !identifier(route.endpoint) || !['prepare', 'finish', 'snapshot'].every(key => typeof route.modelBudget?.[key] === 'function')) throw fail('MODEL_UNAVAILABLE');
    let url;
    try { url = new URL(route.endpoint); } catch { throw fail('MODEL_UNAVAILABLE'); }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hash) throw fail('MODEL_UNAVAILABLE');
    return { ...route, config: structuredClone(route.config) };
  }
  const routeDigest = route => digest([route.endpoint, route.dataType, route.revision, route.config]);
  return Object.freeze({
    async propose({ project, session, requestId, roleId, prior = {}, signal } = {}) {
      if (![project, session, requestId, roleId].every(identifier) || !record(prior)
          || (signal !== undefined && !(signal instanceof AbortSignal))) throw fail('INVALID');
      const definition = getSessionGoalControlRoles().find(role => role.id === roleId);
      if (!definition) throw fail('ROLE');
      const suppliedPrior = structuredClone(prior);
      const needsAssessment = ['request_generator', 'recovery_planner'].includes(roleId);
      if (Object.keys(suppliedPrior).some(key => !needsAssessment || key !== 'proposal')
          || (needsAssessment && !record(suppliedPrior.proposal))) throw fail('INVALID');
      const request = operation => ({ project, session, requestId, operation, target: { id: session } });
      signal?.throwIfAborted();
      return agentPermissions.runAll([request('session.read'), request('agent.autonomous')], async authorized => {
        authorized.throwIfAborted();
        const snapshot = await snapshotFor(project, session, authorized);
        const snapshotHash = digest(snapshot);
        const assessment = needsAssessment ? evaluateSessionGoal(snapshot, suppliedPrior.proposal) : undefined;
        const route = await modelFor(project, session, requestId, snapshot.goalRevision, roleId, authorized);
        const modelHash = routeDigest(route);
        // The configured prompt resolver treats system_prompt as a file name. Use
        // the candidate's prompt as its purpose so the trusted fallback is used.
        const { system_prompt: prompt, ...role } = bindSessionGoalControlRole(definition, snapshot);
        role.purpose = prompt;
        role.output_schema.properties.role_text = { type: 'string', minLength: 1, maxLength: 4096 };
        role.output_schema.required.push('role_text');
        const input = { snapshot, prior: suppliedPrior };
        const payloadHash = digest({ roleId, role, input, modelHash });
        const network = { project, session, requestId, operation: 'network.send',
          target: { endpoint: route.endpoint, dataType: route.dataType, payloadHash } };
        const assertCurrent = async currentSignal => {
          currentSignal.throwIfAborted();
          const latest = await snapshotFor(project, session, currentSignal);
          const latestRoute = await modelFor(project, session, requestId, snapshot.goalRevision, roleId, currentSignal);
          if (digest(latest) !== snapshotHash || routeDigest(latestRoute) !== modelHash
              || latestRoute.modelBudget !== route.modelBudget) throw fail('STALE');
          currentSignal.throwIfAborted();
        };
        const validate = result => {
          if (!record(result) || typeof result.role_text !== 'string' || !result.role_text.trim()) throw fail('OUTPUT');
          const { role_text: _display, ...proposal } = result;
          validateSessionGoalControlOutput(roleId, proposal, { snapshot, assessment });
          return proposal;
        };
        return agentPermissions.runAll([network], async currentSignal => {
          await assertCurrent(currentSignal);
          const result = await executeRole({ role: structuredClone(role), input: structuredClone(input),
            config: structuredClone(route.config), modelBudget: route.modelBudget, signal: currentSignal,
            phase: roleId, availableRoles: [structuredClone(role)], validateResult: validate });
          currentSignal.throwIfAborted();
          const proposal = validate(result);
          await assertCurrent(currentSignal);
          // No state, permissions, work queue or goal is changed by this adapter.
          return { roleId, goalRevision: snapshot.goalRevision, evidenceVersion: snapshot.version,
            inputHash: payloadHash, proposal: structuredClone(proposal) };
        }, { signal: authorized });
      }, { signal });
    },
  });
}
