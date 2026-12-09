import { buildPromptAutocompletePlan, validatePromptAutocompleteResponse } from '../domain/prompt-autocomplete.js';

export function createPromptAutocompleteApplication({ getCompletionConfig, sendCompletion } = {}) {
  if (typeof getCompletionConfig !== 'function' || typeof sendCompletion !== 'function') {
    throw new TypeError('文章補完Applicationにはモデル設定とcompletion Portが必要です。');
  }
  const active = new Set();
  let disposed = false;
  return Object.freeze({
    async suggest(draft, { signal: externalSignal } = {}) {
      if (disposed) throw new Error('文章補完Applicationは終了処理中です。');
      if (externalSignal !== undefined
          && (!externalSignal || typeof externalSignal.addEventListener !== 'function' || typeof externalSignal.aborted !== 'boolean')) {
        throw new TypeError('文章補完のキャンセルsignalが不正です。');
      }
      const controller = new AbortController();
      const cancelFromOwner = () => controller.abort(externalSignal.reason ?? new DOMException('Canceled', 'AbortError'));
      if (externalSignal?.aborted) cancelFromOwner();
      else externalSignal?.addEventListener('abort', cancelFromOwner, { once: true });
      active.add(controller);
      try {
        controller.signal.throwIfAborted();
        const config = await getCompletionConfig();
        controller.signal.throwIfAborted();
        const plan = buildPromptAutocompletePlan(draft, config);
        const response = await sendCompletion(config, plan.request, { signal: controller.signal });
        controller.signal.throwIfAborted();
        return Object.freeze({ draft: plan.draft, completion: validatePromptAutocompleteResponse(response),
          model_id: plan.model_id, protocol: plan.protocol });
      } finally {
        active.delete(controller);
        externalSignal?.removeEventListener('abort', cancelFromOwner);
      }
    },
    cancelAll() {
      for (const controller of active) controller.abort(new DOMException('文章補完をキャンセルしました。', 'AbortError'));
    },
    dispose() {
      disposed = true;
      for (const controller of active) controller.abort(new DOMException('文章補完を終了します。', 'AbortError'));
      active.clear();
    },
  });
}
