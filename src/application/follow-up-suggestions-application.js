import { buildFollowUpSuggestionsPlan, validateFollowUpSuggestionsResponse } from '../domain/follow-up-suggestions.js';

export function createFollowUpSuggestionsApplication({ getCompletionConfig, sendCompletion, now } = {}) {
  if (typeof getCompletionConfig !== 'function' || typeof sendCompletion !== 'function' || typeof now !== 'function') {
    throw new TypeError('追加候補Applicationにはモデル設定、completion Port、単調時計が必要です。');
  }
  const active = new Set();
  let disposed = false;
  return Object.freeze({
    async suggest(requestText, verifiedResponse, { signal: externalSignal } = {}) {
      if (disposed) throw new Error('追加候補Applicationは終了処理中です。');
      if (externalSignal !== undefined
          && (!externalSignal || typeof externalSignal.addEventListener !== 'function' || typeof externalSignal.aborted !== 'boolean')) {
        throw new TypeError('追加候補のcancel signalが不正です。');
      }
      const controller = new AbortController();
      const startedAt = now();
      const cancel = () => controller.abort(externalSignal.reason ?? new DOMException('Canceled', 'AbortError'));
      if (externalSignal?.aborted) cancel(); else externalSignal?.addEventListener('abort', cancel, { once: true });
      active.add(controller);
      try {
        controller.signal.throwIfAborted();
        const config = await getCompletionConfig();
        controller.signal.throwIfAborted();
        const plan = buildFollowUpSuggestionsPlan(requestText, verifiedResponse, config);
        const response = await sendCompletion(config, plan.request, { signal: controller.signal });
        controller.signal.throwIfAborted();
        return Object.freeze({ suggestions: validateFollowUpSuggestionsResponse(response),
          elapsed_ms: Math.max(0, Math.round(now() - startedAt)),
          model_id: plan.model_id, protocol: plan.protocol });
      } finally {
        active.delete(controller);
        externalSignal?.removeEventListener('abort', cancel);
      }
    },
    cancelAll() { for (const controller of active) controller.abort(new DOMException('追加候補をキャンセルしました。', 'AbortError')); },
    dispose() {
      disposed = true;
      for (const controller of active) controller.abort(new DOMException('追加候補を終了します。', 'AbortError'));
      active.clear();
    },
  });
}
