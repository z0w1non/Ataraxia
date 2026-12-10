import { buildSessionSummaryRequest, validateSessionSummaryResponse } from '../domain/session-summary.js';

function assertIdentity(projectName, sessionId) {
  if (typeof projectName !== 'string' || !projectName.trim()
      || typeof sessionId !== 'string' || !sessionId.trim()) {
    throw new TypeError('セッション要約にはProject名とSession IDが必要です。');
  }
}

export function createSessionSummaryApplication({ sessionApplication, conversationApplication,
  getCompletionConfig, sendCompletion } = {}) {
  if (typeof sessionApplication?.getSummary !== 'function'
      || typeof sessionApplication?.saveSummary !== 'function'
      || typeof sessionApplication?.restorePreviousSummary !== 'function'
      || typeof conversationApplication?.getConversation !== 'function'
      || typeof getCompletionConfig !== 'function' || typeof sendCompletion !== 'function') {
    throw new TypeError('Session summary application requires session, conversation, and local completion ports.');
  }
  let disposed = false;
  const active = new Set();
  return Object.freeze({
    async get(projectName, sessionId) {
      assertIdentity(projectName, sessionId);
      if (disposed) throw new Error('Session summary application is disposed.');
      return sessionApplication.getSummary(projectName, sessionId);
    },
    async save(projectName, sessionId, summary) {
      assertIdentity(projectName, sessionId);
      if (disposed) throw new Error('Session summary application is disposed.');
      return sessionApplication.saveSummary(projectName, sessionId, summary);
    },
    async restorePrevious(projectName, sessionId) {
      assertIdentity(projectName, sessionId);
      if (disposed) throw new Error('Session summary application is disposed.');
      return sessionApplication.restorePreviousSummary(projectName, sessionId);
    },
    async generate(projectName, sessionId, { signal: externalSignal } = {}) {
      assertIdentity(projectName, sessionId);
      if (disposed) throw new Error('Session summary application is disposed.');
      if (externalSignal !== undefined
          && (!externalSignal || typeof externalSignal.addEventListener !== 'function' || typeof externalSignal.aborted !== 'boolean')) {
        throw new TypeError('Session summary cancellation signal is invalid.');
      }
      const controller = new AbortController();
      const cancel = () => controller.abort(externalSignal.reason ?? new DOMException('Cancelled', 'AbortError'));
      if (externalSignal?.aborted) cancel(); else externalSignal?.addEventListener('abort', cancel, { once: true });
      active.add(controller);
      try {
        controller.signal.throwIfAborted();
        const [conversation, priorState, config] = await Promise.all([
          conversationApplication.getConversation(projectName, sessionId),
          sessionApplication.getSummary(projectName, sessionId),
          getCompletionConfig(),
        ]);
        controller.signal.throwIfAborted();
        const plan = buildSessionSummaryRequest(conversation, priorState.summary, config);
        const response = await sendCompletion(config, plan.request, { signal: controller.signal });
        controller.signal.throwIfAborted();
        return Object.freeze({ summary: validateSessionSummaryResponse(response),
          input_entry_count: plan.inputEntryCount, omitted_entry_count: plan.omittedEntryCount,
          model_id: plan.modelId });
      } finally {
        active.delete(controller);
        externalSignal?.removeEventListener('abort', cancel);
      }
    },
    cancelAll() {
      for (const controller of active) controller.abort(new DOMException('Session summary operation cancelled.', 'AbortError'));
    },
    dispose() {
      disposed = true;
      for (const controller of active) controller.abort(new DOMException('Session summary application disposed.', 'AbortError'));
      active.clear();
    },
  });
}
