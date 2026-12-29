import { parseExplicitDisplaySettingRequest, readConfigurationChangeProposal } from '../domain/configuration-change-proposal.js';

// モデルには確認権限を公開しない。明示指示の自動適用も実効権限を再照合する。
export function createAuthorizedConfigurationChange({ permissions, changes, references, hashText, createId, now, verifyContext }) {
  if ([permissions?.inspect, permissions?.grant, permissions?.runAll, permissions?.revokeApproval,
    changes?.apply, hashText, createId, now, verifyContext].some(port => typeof port !== 'function')) {
    throw new TypeError('Configuration authorization ports are required.');
  }
  const denied = () => Object.assign(new Error('Configuration change is not authorized.'), { code: 'CONFIGURATION_CHANGE_DENIED' });
  async function authorize(proposals, context, execute) {
    if (!Array.isArray(proposals) || !proposals.length || proposals.length > 8
        || !await verifyContext(context)) throw denied();
    const snapshot = structuredClone(proposals);
    const requestId = createId();
    const requests = snapshot.map(change => {
      if (!change || typeof change.path !== 'string') throw denied();
      return { project: context.project, session: context.session, requestId, operation: 'settings.change',
        target: { id: change.path, payloadHash: hashText(JSON.stringify(change)) } };
    });
    const grants = [];
    try {
      // 全件の拒否を確認してから、本人が確認した変更に限り一回の許可を発行する。
      const decisions = await Promise.all(requests.map(request => permissions.inspect(request)));
      if (decisions.some(result => result.decision === 'deny')) throw denied();
      for (const [index, decision] of decisions.entries()) {
        if (decision.decision === 'confirm') grants.push(await permissions.grant(requests[index],
          { scope: 'once', expiresAt: now() + 60_000 }, decision.revision));
      }
      return await permissions.runAll(requests, async signal => {
        signal.throwIfAborted();
        if (!await verifyContext(context)) throw denied();
        signal.throwIfAborted();
        return execute(snapshot);
      });
    } finally {
      for (const id of grants) await permissions.revokeApproval(id).catch(() => {});
    }
  }
  const sourceOf = context => ({ project: context.project, session: context.session,
    ...(typeof context.answerId === 'string' && context.answerId ? { answerId: context.answerId } : {}) });
  return Object.freeze({
    applyReviewed: (proposals, context) => authorize(proposals, context, snapshot => changes.apply(snapshot, sourceOf(context))),
    async applyExplicit(instruction, context) {
      const request = parseExplicitDisplaySettingRequest(instruction);
      if (!request || typeof references?.search !== 'function' || !await verifyContext(context)) throw denied();
      const catalog = await references.search(request.path, 20);
      const reference = catalog.find(item => item.path === request.path && item.editable === true);
      if (!reference || !Object.hasOwn(reference, 'current')) throw denied();
      if (JSON.stringify(reference.current) === JSON.stringify(request.value)) return { status: 'unchanged' };
      const proposal = readConfigurationChangeProposal(JSON.stringify({ changes: [{ ...request, reason: 'Explicit user request.' }] }), catalog);
      if (!proposal) return { status: 'unchanged' };
      const change = proposal.changes[0];
      const permission = { project: context.project, session: context.session, requestId: createId(), operation: 'settings.change',
        target: { id: change.path, payloadHash: hashText(JSON.stringify(change)) } };
      const decision = await permissions.inspect(permission);
      if (decision.decision === 'deny') throw denied();
      if (decision.decision !== 'allow') return { status: 'review', proposal };
      const entry = await permissions.runAll([permission], async signal => {
        signal.throwIfAborted();
        if (!await verifyContext(context)) throw denied();
        signal.throwIfAborted();
        return changes.apply([{ path: change.path, current: change.current, value: change.value, reason: change.reason }], sourceOf(context));
      });
      return { status: 'applied', entry };
    },
    async restoreReviewed(id, context) {
      const entry = (await changes.list()).find(item => item.id === id);
      if (!entry?.source || entry.source.project !== context?.project || entry.source.session !== context?.session
          || entry.source.answerId !== context?.answerId) throw denied();
      const proposals = entry.changes.map(({ path, before, after }) => ({ path, current: after, value: before,
        reason: 'Restore previous setting.' }));
      return authorize(proposals, context, () => changes.restore(id, sourceOf(context)));
    },
  });
}
