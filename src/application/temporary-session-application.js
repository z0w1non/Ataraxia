import { createTemporaryChatStateFromConversation, validateTemporaryChatState, commitTemporaryChatTurn } from '../domain/temporary-chat.js';
import { validateMediaOriginSession } from '../domain/media-checkpoint.js';

// 一時実行の状態はこのインスタンスだけが所有する。永続ストアへの書込 Port は持たない。
export function createTemporarySessionApplication({ createId, createTask, readSource, createRunner, getConfig } = {}) {
  if (![createId, createTask, readSource, createRunner, getConfig].every(port => typeof port === 'function')) {
    throw new TypeError('Temporary session ports are required.');
  }
  const sessions = new Map();
  let disposed = false, opening = 0;
  function find(id) {
    const session = sessions.get(id);
    if (!session) throw new Error('Temporary session is unavailable.');
    return session;
  }
  function snapshot(session) { return structuredClone(session.messages); }
  function hasNewEffects(before, after) {
    const previous = new Set((before.state.history ?? []).map(entry => JSON.stringify(entry)));
    return (after.state.history ?? []).some(entry => !previous.has(JSON.stringify(entry)) &&
      (['pending', 'committed'].includes(entry.effect_state) || entry.files_changed?.length || entry.commands_run?.length));
  }
  return Object.freeze({
    async open({ source = null, branch = false } = {}) {
      if (disposed || typeof branch !== 'boolean' || (branch && !source)) throw new TypeError('Invalid temporary session.');
      if (sessions.size + opening >= 4) throw new Error('Temporary session limit reached.');
      opening++;
      try {
      source = validateMediaOriginSession(source);
      const original = source ? await readSource(source, { branch }) : null;
      if (source && !original) throw new Error('Source session is unavailable.');
      const id = 'session-' + createId();
      if (!/^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u.test(id) || sessions.has(id)) throw new Error('Invalid temporary session ID.');
      const task = await createTask(id, source, original);
      const initial = { task, state: { cycle: 0, phase: task.workflow.stages[0].id, history: [], results: {} } };
      let execution = structuredClone(initial);
      const store = Object.freeze({ async getExecutionData() { return structuredClone(execution); },
        async saveExecutionData(_project, _id, value) { execution = structuredClone(value); } });
      const messages = branch ? createTemporaryChatStateFromConversation(original.conversation) : { schema_version: 1, messages: [] };
      validateTemporaryChatState(messages);
      const session = { id, source, messages, store, busy: null, last: null, workflowEnabled: false, reconciliationRequired: false,
        capture: () => structuredClone(execution), restore: value => { execution = structuredClone(value); } };
      session.runner = createRunner({ id, source, store, getMessages: () => snapshot(session) });
      if (typeof session.runner !== 'function') throw new TypeError('Temporary workflow runner is required.');
      if (disposed) throw new Error('Temporary sessions are shutting down.');
      sessions.set(id, session);
      return { id, messages: snapshot(session) };
      } finally { opening--; }
    },
    async turn(id, request, { regenerate = false, signal } = {}) {
      const session = find(id);
      if (session.busy || typeof regenerate !== 'boolean') throw new Error('Temporary session is busy.');
      if (session.reconciliationRequired) throw new Error('Workspace effects require review. Open a new temporary session.');
      if (regenerate && !session.last) throw new Error('No temporary turn to regenerate.');
      if (regenerate && session.last.hasEffects) throw new Error('A turn with workspace effects cannot be regenerated.');
      const previous = session.capture();
      const previousMessages = session.messages;
      if (regenerate) {
        request = session.last.request; session.restore(session.last.execution); session.messages = session.last.messages;
      }
      // 入力を検査してから実行し、失敗時には直前の状態へ戻す。
      try { commitTemporaryChatTurn(session.messages, request, 'validation'); }
      catch (error) { session.restore(previous); session.messages = previousMessages; throw error; }
      const controller = new AbortController();
      const abort = () => controller.abort(signal.reason);
      if (signal?.aborted) abort(); else signal?.addEventListener('abort', abort, { once: true });
      const before = session.capture(), baseMessages = session.messages;
      const operation = (async () => {
        try {
          controller.signal.throwIfAborted();
          const baseConfig = await getConfig(session.source);
          const regenerationCount = regenerate ? (session.last.regenerationCount ?? 0) + 1 : 0;
          const config = regenerate ? { ...baseConfig,
            generation_seed_offset: (regenerationCount * 1_000_003) % 2_147_483_648 } : baseConfig;
          session.workflowEnabled = config.core_workflow_enabled !== false;
          const result = await session.runner({ projectName: session.source?.project ?? 'Temporary', sessionId: id,
            request, config, signal: controller.signal });
          controller.signal.throwIfAborted();
          if (!result.complete || typeof result.response_text !== 'string') throw new Error('Temporary workflow did not complete.');
          session.messages = commitTemporaryChatTurn(session.messages, request, result.response_text);
          const hasEffects = hasNewEffects(before, session.capture());
          session.last = { request, execution: before, messages: baseMessages, hasEffects, regenerationCount };
          return { status: 'complete', messages: snapshot(session), answer: result.response_text, canRegenerate: !hasEffects };
        } catch {
          session.reconciliationRequired = hasNewEffects(before, session.capture());
          if (!session.reconciliationRequired) session.restore(previous);
          session.messages = previousMessages;
          return { status: session.reconciliationRequired ? 'reconciliation_required' : controller.signal.aborted ? 'cancelled' : 'failed', messages: snapshot(session) };
        } finally { signal?.removeEventListener('abort', abort); }
      })();
      session.busy = { controller, operation };
      try { return await operation; } finally { session.busy = null; }
    },
    async stop(id) { const session = find(id); session.busy?.controller.abort(); await session.busy?.operation; },
    details(id) {
      const session = find(id);
      return { reconciliationRequired: session.reconciliationRequired, stages: (session.workflowEnabled ? session.capture().state.history ?? [] : [])
        .map(({ role, status, effect_state }) => ({ role, status, ...(effect_state ? { effect_state } : {}) })) };
    },
    async close(id) {
      const session = find(id); session.busy?.controller.abort(); await session.busy?.operation; sessions.delete(id);
    },
    async dispose() {
      disposed = true;
      for (const session of sessions.values()) session.busy?.controller.abort();
      await Promise.allSettled([...sessions.values()].map(session => session.busy?.operation));
      sessions.clear();
    }
  });
}
