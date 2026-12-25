import { resolveCompletionEndpoint } from '../domain/completion-endpoint.js';
import { createWorkflowRequestBudget } from '../domain/workflow-request-budget.js';
import { getSessionGoalControlRoles } from '../domain/session-goal-control-roles.js';

const fail = code => Object.assign(new Error('Goal model route is unavailable.'), { code: 'GOAL_MODEL_ROUTE_' + code });
const identifier = value => typeof value === 'string' && value.length > 0 && value.length <= 256
  && !/[\u0000-\u001f\u007f]/u.test(value);
const roles = new Set(getSessionGoalControlRoles().map(role => role.id));

// The configuration port must return the same effective configuration used by
// the session workflow, including any selected session generation preset.
export function createSessionGoalModelRouteApplication({ getCompletionConfig, monotonicNow, hashText } = {}) {
  if (![getCompletionConfig, monotonicNow, hashText].every(port => typeof port === 'function')) throw fail('INVALID');
  const scopes = new Map();
  let disposed = false;
  const keyFor = input => {
    if (!input || ![input.project, input.session, input.requestId].every(identifier)
        || !Number.isSafeInteger(input.goalRevision) || input.goalRevision < 0
        || (input.signal !== undefined && !(input.signal instanceof AbortSignal))) throw fail('INVALID');
    input.signal?.throwIfAborted();
    return JSON.stringify([input.project, input.session, input.requestId, input.goalRevision]);
  };
  async function scopeFor(input) {
    const key = keyFor(input);
    if (disposed) throw fail('CLOSED');
    const config = structuredClone(await getCompletionConfig({ project: input.project, session: input.session, signal: input.signal }));
    input.signal?.throwIfAborted();
    if (disposed) throw fail('CLOSED');
    const endpoint = resolveCompletionEndpoint(config);
    // The resolved configuration omits workflow_budget when disabled. No
    // unbounded control calls or automatic requests are permitted in that case.
    const limits = config.workflow_budget;
    if (!limits || !['max_model_calls', 'max_generated_tokens', 'max_elapsed_ms']
      .every(name => Number.isSafeInteger(limits[name]) && limits[name] > 0)) throw fail('BUDGET');
    const revision = hashText(JSON.stringify(config));
    if (typeof revision !== 'string' || !/^[a-f0-9]{64}$/u.test(revision)) throw fail('INVALID');
    let scope = scopes.get(key);
    if (!scope) {
      if (scopes.size >= 1024) throw fail('CAPACITY');
      const budget = createWorkflowRequestBudget(limits, monotonicNow);
      scope = { revision, sealed: false, pending: false };
      scope.budget = Object.freeze({
        prepare(request) {
          if (scope.sealed || disposed) throw fail('CLOSED');
          const prepared = budget.prepare(request);
          scope.pending = true;
          return prepared;
        },
        finish(request, response) {
          try { return budget.finish(request, response); }
          finally { scope.pending = false; }
        },
        snapshot: () => budget.snapshot(),
      });
      scopes.set(key, scope);
    }
    if (scope.revision !== revision) throw fail('STALE');
    if (scope.sealed) throw fail('CLOSED');
    return { scope, config, endpoint, revision };
  }
  function hasBudget({ scope, config }) {
    const usage = scope.budget.snapshot(), limits = config.workflow_budget;
    return !scope.pending && usage.model_calls < limits.max_model_calls && usage.charged_generated_tokens < limits.max_generated_tokens
      && Number.isSafeInteger(usage.elapsed_ms) && usage.elapsed_ms < limits.max_elapsed_ms;
  }
  return Object.freeze({
    async resolveModel(input) {
      if (!roles.has(input?.roleId)) throw fail('ROLE');
      const route = await scopeFor(input);
      // The same resolver is used after a call to verify the route. The
      // transport's prepare() enforces the remaining budget before sending.
      return { config: route.config, endpoint: route.endpoint, dataType: 'session_goal_control',
        revision: route.revision, modelBudget: route.scope.budget };
    },
    async checkRequestBudget(input) {
      try { return hasBudget(await scopeFor(input)); }
      catch (error) {
        if (input?.signal?.aborted) throw input.signal.reason;
        return false;
      }
    },
    async takeWorkflowBudgetUsage(input) {
      const route = await scopeFor(input);
      if (!hasBudget(route)) throw fail('BUDGET');
      const initialBudgetUsage = route.scope.budget.snapshot();
      route.scope.sealed = true;
      return { initialBudgetUsage, config: route.config, revision: route.revision };
    },
    closeRequest(input) {
      const key = keyFor(input);
      const scope = scopes.get(key);
      if (scope) scope.sealed = true;
      scopes.delete(key);
    },
    dispose() { disposed = true; scopes.clear(); },
  });
}
