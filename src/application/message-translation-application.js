import {
  buildMessageTranslationPlan,
  normalizeMessageTranslationInput,
  validateMessageTranslationResponse,
} from '../domain/message-translation.js';

export function createMessageTranslationApplication({ getCompletionConfig, sendCompletion } = {}) {
  if (typeof getCompletionConfig !== 'function' || typeof sendCompletion !== 'function') {
    throw new TypeError('Message translation requires model configuration and completion ports.');
  }
  const active = new Set();
  let disposed = false;
  return Object.freeze({
    async translate(sourceText, targetLanguage, { signal: externalSignal } = {}) {
      if (disposed) throw new Error('Message translation is shutting down.');
      const input = normalizeMessageTranslationInput(sourceText, targetLanguage);
      if (externalSignal !== undefined
          && (!externalSignal || typeof externalSignal.addEventListener !== 'function' || typeof externalSignal.aborted !== 'boolean')) {
        throw new TypeError('Message translation cancellation signal is invalid.');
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
        const plan = buildMessageTranslationPlan(input.source, input.target_language, config);
        const response = await sendCompletion(config, plan.request, { signal: controller.signal });
        controller.signal.throwIfAborted();
        return Object.freeze({
          source: input.source,
          target_language: input.target_language,
          translation: validateMessageTranslationResponse(response),
        });
      } finally {
        active.delete(controller);
        externalSignal?.removeEventListener('abort', cancelFromOwner);
      }
    },
    cancelAll() {
      for (const controller of active) controller.abort(new DOMException('Translation canceled', 'AbortError'));
    },
    dispose() {
      disposed = true;
      for (const controller of active) controller.abort(new DOMException('Translation canceled', 'AbortError'));
      active.clear();
    },
  });
}
