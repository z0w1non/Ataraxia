import {
  buildTemporaryChatPlan,
  commitTemporaryChatTurn,
  validateTemporaryChatCompletion,
  validateTemporaryChatState,
} from '../domain/temporary-chat.js';

export function createTemporaryChatApplication({ getCompletionConfig, sendCompletion } = {}) {
  if (typeof getCompletionConfig !== 'function' || typeof sendCompletion !== 'function') {
    throw new TypeError('Temporary chat requires model configuration and completion ports.');
  }
  const active = new Set();
  let disposed = false;
  return Object.freeze({
    async turn(state, requestText, { signal: externalSignal } = {}) {
      if (disposed) throw new Error('Temporary chat is shutting down.');
      validateTemporaryChatState(state);
      if (typeof requestText !== 'string' || !requestText.trim() || requestText.length > 60_000
          || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(requestText)) {
        throw new TypeError('一時チャットの依頼は空でなく60,000文字以下である必要があります。');
      }
      if (active.size > 0) throw Object.assign(new Error('A temporary chat turn is already running.'), { code: 'TEMPORARY_CHAT_BUSY' });
      if (externalSignal !== undefined
          && (!externalSignal || typeof externalSignal.addEventListener !== 'function' || typeof externalSignal.aborted !== 'boolean')) {
        throw new TypeError('Temporary chat cancellation signal is invalid.');
      }
      const controller = new AbortController();
      const cancelFromOwner = () => controller.abort(externalSignal.reason ?? new DOMException('Canceled', 'AbortError'));
      if (externalSignal?.aborted) cancelFromOwner();
      else externalSignal?.addEventListener('abort', cancelFromOwner, { once: true });
      active.add(controller);
      try {
        if (controller.signal.aborted) return Object.freeze({ status: 'cancelled', state });
        const config = await getCompletionConfig();
        if (controller.signal.aborted) return Object.freeze({ status: 'cancelled', state });
        const plan = buildTemporaryChatPlan(state, requestText, config);
        let completion;
        try {
          const response = await sendCompletion(config, plan.request, { signal: controller.signal });
          controller.signal.throwIfAborted();
          completion = validateTemporaryChatCompletion(response);
        } catch (error) {
          if (controller.signal.aborted) return Object.freeze({ status: 'cancelled', state });
          return Object.freeze({ status: 'failed', state, error: 'The local chat response could not be completed.' });
        }
        const updatedState = commitTemporaryChatTurn(state, requestText, completion.answer);
        return Object.freeze({
          status: 'complete', state: updatedState, answer: completion.answer,
          model_id: plan.model_id, finish_reason: completion.finish_reason,
        });
      } finally {
        active.delete(controller);
        externalSignal?.removeEventListener('abort', cancelFromOwner);
      }
    },
    cancelAll() {
      for (const controller of active) controller.abort(new DOMException('Temporary chat canceled', 'AbortError'));
    },
    dispose() {
      disposed = true;
      for (const controller of active) controller.abort(new DOMException('Temporary chat closed', 'AbortError'));
      active.clear();
    },
  });
}
