import { evaluateAgentPermission, permitsUnconfinedAgentProcess } from '../domain/agent-permission.js';

const scopes = new Set(['once', 'request', 'session', 'project', 'application']);
const error = (code) => Object.assign(new Error(code === 'ISOLATION_REQUIRED'
  ? 'The process runner cannot enforce the configured file and network restrictions.'
  : 'Agent permission was not granted.'), { code: 'AGENT_PERMISSION_' + code });
const canonical = (value) => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  return value;
};

// Grant and revoke are trusted UI ports. They must never be exposed as model tools.
export function createAgentPermissionApplication({ loadPolicies, now, createId, hashText, audit, onPending = () => {} }) {
  if ([loadPolicies, now, createId, hashText, audit].some((port) => typeof port !== 'function')) {
    throw new TypeError('Agent permission application requires trusted ports.');
  }
  const grants = new Map(), active = new Map(), pending = new Map(), grantDetails = new Map();
  let generation = 0;
  function digest(value) {
    const result = hashText(JSON.stringify(canonical(value)));
    if (typeof result !== 'string' || !/^[a-f0-9]{64}$/u.test(result)) throw error('DENIED');
    return result;
  }
  function time() {
    const result = now();
    if (!Number.isSafeInteger(result) || result < 0) throw error('DENIED');
    return result;
  }
  function snapshot(input) {
    const request = structuredClone(input);
    if (!request || typeof request.requestId !== 'string' || !request.requestId || request.requestId.length > 256) throw error('DENIED');
    return request;
  }
  async function inspect(request) {
    const policies = await loadPolicies({ project: request.project, session: request.session });
    let result = evaluateAgentPermission(request, policies);
    if (result.decision !== 'deny' && request.operation === 'process.start' && request.target?.owner === 'workspace'
        && !permitsUnconfinedAgentProcess(policies)) result = { decision: 'deny', source: 'isolation' };
    const explicit = request.requireExplicitConfirmation === true;
    if (explicit && result.decision === 'allow') result = { decision: 'confirm', source: 'explicit_confirmation' };
    return { ...result, revision: digest(explicit ? { policies: policies ?? null, explicit: true } : policies ?? null),
      target: digest({ operation: request.operation, target: request.target }) };
  }
  async function record(request, evaluation, phase, scope) {
    // No raw paths, command arguments, URLs, request text or credentials enter the audit log.
    await audit({ operation: evaluation.source === 'invalid' ? 'invalid' : request.operation, project: digest(request.project ?? null), session: digest(request.session ?? null),
      request: digest(request.requestId), target: evaluation.target, policy: evaluation.revision,
      decision: evaluation.decision, source: evaluation.source, phase, ...(scope ? { scope } : {}), at: time() });
  }
  function matches(grant, request, evaluation) {
    return grant && !grant.consumed && grant.expiresAt > time() && grant.target === evaluation.target && grant.revision === evaluation.revision
      && (grant.scope === 'application' || grant.project === request.project)
      && (['application', 'project'].includes(grant.scope) || grant.session === request.session)
      && (!['once', 'request'].includes(grant.scope) || grant.requestId === request.requestId);
  }
  function revoke(id) {
    grants.delete(id);
    grantDetails.delete(id);
    for (const controller of active.get(id) ?? []) controller.abort(error('REVOKED'));
    generation += 1;
  }
  function invalidate() {
    pending.clear();
    for (const id of new Set([...grants.keys(), ...active.keys()])) revoke(id);
    generation += 1;
  }
  function findGrant(id, request, evaluation) {
    if (id !== undefined) return [id, grants.get(id)];
    for (const [key, grant] of grants) if (matches(grant, request, evaluation)) return [key, grant];
    return [undefined, undefined];
  }
  async function grantPermission(input, { scope, expiresAt } = {}, expectedRevision, pendingItem) {
    const request = snapshot(input), observed = generation;
    const evaluation = await inspect(request);
    if (evaluation.decision !== 'confirm' || (expectedRevision && expectedRevision !== evaluation.revision)) throw error('DENIED');
    if (!scopes.has(scope) || !Number.isSafeInteger(expiresAt) || expiresAt <= time()
        || expiresAt - time() > 31_536_000_000) throw error('DENIED');
    if (request.requireExplicitConfirmation && !['once', 'request'].includes(scope)) throw error('DENIED');
    const id = createId();
    if (typeof id !== 'string' || !id || grants.has(id) || active.has(id)) throw error('DENIED');
    await record(request, evaluation, 'granted', scope);
    if (generation !== observed || (pendingItem && (pending.get(pendingItem.id) !== pendingItem || pendingItem.expiresAt <= time()))) throw error('REVOKED');
    if (pendingItem) pending.delete(pendingItem.id);
    grants.set(id, { scope, expiresAt, project: request.project, session: request.session, requestId: request.requestId,
      target: evaluation.target, revision: evaluation.revision });
    grantDetails.set(id, { id, scope, expiresAt, project: request.project, session: request.session,
      operation: request.operation, target: structuredClone(request.target) });
    return id;
  }
  async function requireConfirmation(request, evaluation, observed) {
    await record(request, evaluation, 'confirmation-required');
    if (generation !== observed) throw error('REVOKED');
    const key = digest({ request, revision: evaluation.revision });
    if (![...pending.values()].some(item => item.key === key)) {
      for (const [id, item] of pending) if (item.expiresAt <= time()) pending.delete(id);
      if (pending.size >= 100) pending.delete(pending.keys().next().value);
      const pendingId = createId();
      pending.set(pendingId, { id: pendingId, key, request, revision: evaluation.revision,
        project: request.project, session: request.session, operation: request.operation,
        target: structuredClone(request.target), source: evaluation.source, expiresAt: time() + 300_000 });
      onPending({ project: request.project, session: request.session });
    }
    throw error('CONFIRM');
  }
  const application = Object.freeze({
    async inspect(input) {
      const request = snapshot(input);
      return inspect(request);
    },
    async readablePaths(input, paths) {
      if (!Array.isArray(paths) || paths.some((path) => typeof path !== 'string')) throw error('DENIED');
      const request = snapshot(input), observed = generation;
      const policies = await loadPolicies({ project: request.project, session: request.session });
      const allowed = [];
      for (const path of paths) {
        const candidate = { ...request, operation: 'file.read', target: { path } };
        const search = { ...candidate, operation: 'file.search' };
        const searchDecision = evaluateAgentPermission(search, policies);
        const decision = searchDecision.decision === 'allow' ? evaluateAgentPermission(candidate, policies) : searchDecision;
        const audited = searchDecision.decision === 'allow' ? candidate : search;
        if (decision.decision === 'allow') allowed.push(path);
        else await record(audited, { ...decision, revision: digest(policies ?? null),
          target: digest({ operation: audited.operation, target: audited.target }) }, 'filtered');
      }
      if (generation !== observed) throw error('REVOKED');
      return allowed;
    },
    grant: grantPermission,
    listApprovals({ project, session } = {}) {
      const matchesContext = item => (!project || item.project === project) && (!session || item.session === session);
      return structuredClone({
        pending: [...pending.values()].filter(item => item.expiresAt > time() && matchesContext(item))
          .map(({ id, project, session, request, operation, target, source, expiresAt }) => ({
            id, project, session, requestId: request.requestId, operation, target, source, expiresAt,
          })),
        grants: [...grantDetails.values()].filter(item => item.expiresAt > time() && matchesContext(item)),
      });
    },
    async approvePending(id, options) {
      const item = pending.get(id);
      if (!item || item.expiresAt <= time()) throw error('DENIED');
      return grantPermission(item.request, options, item.revision, item);
    },
    async dismissPending(id) {
      const item = pending.get(id);
      if (!item) throw error('DENIED');
      pending.delete(id);
      await record(item.request, { decision: 'confirm', source: item.source, target: digest({
        operation: item.operation, target: item.target,
      }), revision: item.revision }, 'dismissed');
    },
    async revokeApproval(id) {
      const grant = grants.get(id), detail = grantDetails.get(id);
      if (!grant || !detail) throw error('DENIED');
      revoke(id);
      await record({ operation: detail.operation, project: grant.project, session: grant.session, requestId: grant.requestId },
        { decision: 'confirm', source: 'approval', target: grant.target, revision: grant.revision }, 'revoked', grant.scope);
    },
    revoke, invalidate,
    // The trusted caller derives the complete set from the operation it will dispatch.
    // Model output must never supply its own permission requirements.
    async runAll(inputs, execute, { signal } = {}) {
      if (!Array.isArray(inputs) || !inputs.length || inputs.length > 1024 || typeof execute !== 'function'
          || (signal !== undefined && !(signal instanceof AbortSignal))) throw error('DENIED');
      const requests = inputs.map(snapshot);
      const first = requests[0];
      if (requests.some(request => request.project !== first.project || request.session !== first.session
          || request.requestId !== first.requestId)) throw error('DENIED');
      const unique = [...new Map(requests.map(request => [digest({ operation: request.operation, target: request.target }), request])).values()];
      const observed = generation;
      const evaluations = [];
      for (const request of unique) {
        signal?.throwIfAborted();
        evaluations.push(await inspect(request));
      }
      if (generation !== observed || evaluations.some(item => item.revision !== evaluations[0].revision)) throw error('REVOKED');
      const denied = evaluations.findIndex(evaluation => evaluation.decision === 'deny');
      if (denied !== -1) {
        await record(unique[denied], evaluations[denied], 'denied');
        throw error(evaluations[denied].source === 'isolation' ? 'ISOLATION_REQUIRED' : 'DENIED');
      }
      let confirmationRequired = false;
      for (const [index, evaluation] of evaluations.entries()) {
        const request = unique[index];
        if (evaluation.decision !== 'confirm' || findGrant(undefined, request, evaluation)[1]) continue;
        try { await requireConfirmation(request, evaluation, observed); }
        catch (failure) {
          if (failure?.code !== 'AGENT_PERMISSION_CONFIRM') throw failure;
          confirmationRequired = true;
        }
      }
      if (generation !== observed) throw error('REVOKED');
      if (confirmationRequired) throw error('CONFIRM');
      // Each run rechecks the latest policy and retains its cancellation lease
      // until the entire dispatch finishes.
      const dispatch = async (index, currentSignal) => {
        if (index !== unique.length) {
          return application.run(unique[index], nextSignal => dispatch(index + 1, nextSignal), { signal: currentSignal });
        }
        for (const [position, request] of unique.entries()) {
          currentSignal?.throwIfAborted();
          const current = await inspect(request);
          if (current.revision !== evaluations[position].revision || current.decision !== evaluations[position].decision) {
            throw error('REVOKED');
          }
        }
        currentSignal?.throwIfAborted();
        if (generation !== observed) throw error('REVOKED');
        return execute(currentSignal);
      };
      return dispatch(0, signal);
    },
    async preflight(input) {
      const request = snapshot(input), observed = generation, evaluation = await inspect(request);
      if (generation !== observed) throw error('REVOKED');
      if (evaluation.decision === 'deny') {
        await record(request, evaluation, 'denied');
        throw error(evaluation.source === 'isolation' ? 'ISOLATION_REQUIRED' : 'DENIED');
      }
      if (evaluation.decision === 'confirm' && !findGrant(undefined, request, evaluation)[1]) {
        await requireConfirmation(request, evaluation, observed);
      }
    },
    async run(input, execute, { grant: requestedId, signal } = {}) {
      if (typeof execute !== 'function' || (signal !== undefined && !(signal instanceof AbortSignal))) throw error('DENIED');
      const request = snapshot(input), observed = generation;
      let evaluation = await inspect(request);
      if (evaluation.decision === 'deny') {
        await record(request, evaluation, 'denied');
        throw error(evaluation.source === 'isolation' ? 'ISOLATION_REQUIRED' : 'DENIED');
      }
      let [id, grant] = findGrant(requestedId, request, evaluation);
      if (evaluation.decision === 'confirm' && !matches(grant, request, evaluation)) {
        await requireConfirmation(request, evaluation, observed);
      }
      await record(request, evaluation, 'starting', grant?.scope);
      // Audit and policy loading can yield. Recheck both before dispatch.
      const current = await inspect(request);
      if (generation !== observed) throw error('REVOKED');
      if (current.revision !== evaluation.revision || current.decision !== evaluation.decision) throw error('CONFIRM');
      evaluation = current;
      [id, grant] = findGrant(requestedId ?? id, request, evaluation);
      if (evaluation.decision === 'confirm' && !matches(grant, request, evaluation)) throw error('CONFIRM');
      signal?.throwIfAborted();
      const controller = new AbortController();
      const combined = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
      const tracked = evaluation.decision === 'confirm' ? id : Symbol('allowed');
      if (tracked) {
        if (evaluation.decision === 'confirm' && grant.scope === 'once') grant.consumed = true;
        if (!active.has(tracked)) active.set(tracked, new Set());
        active.get(tracked).add(controller);
      }
      let timer;
      const scheduleExpiry = () => {
        const remaining = grant.expiresAt - time();
        if (remaining <= 0) controller.abort(error('REVOKED'));
        else { timer = setTimeout(scheduleExpiry, Math.min(remaining, 2_147_483_647)); timer.unref?.(); }
      };
      if (evaluation.decision === 'confirm') scheduleExpiry();
      try {
        combined.throwIfAborted();
        const result = await execute(combined);
        combined.throwIfAborted();
        await record(request, evaluation, 'completed', grant?.scope);
        return result;
      } catch (failure) {
        await record(request, evaluation, combined.aborted ? 'cancelled' : 'failed', grant?.scope);
        throw failure;
      } finally {
        if (timer) clearTimeout(timer);
        if (tracked) {
          active.get(tracked)?.delete(controller);
          if (!active.get(tracked)?.size) {
            active.delete(tracked);
            if (evaluation.decision === 'confirm' && grant?.scope === 'once') { grants.delete(tracked); grantDetails.delete(tracked); }
          }
        }
      }
    },
  });
  return application;
}
