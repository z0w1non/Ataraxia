const sourceKinds = new Set(['user_query', 'assistant_report', 'role_result', 'final_answer']);
const maximumMessageCharacters = 65_536;

export function createMessageTokenCountApplication({ getCompletionConfig, countTokens } = {}) {
  if (typeof getCompletionConfig !== 'function' || typeof countTokens !== 'function') {
    throw new TypeError('Message token count requires configuration and tokenizer ports.');
  }

  const cache = new Map();
  return Object.freeze({
    async countBody({ text, sourceKind } = {}) {
      if (typeof text !== 'string' || text.length === 0 || text.length > maximumMessageCharacters || !sourceKinds.has(sourceKind)) {
        throw new TypeError('Message token count input is invalid.');
      }
      const config = await getCompletionConfig();
      if (!config || typeof config !== 'object' || Array.isArray(config)) {
        throw new TypeError('Message token count configuration is unavailable.');
      }
      // 設定全体をキーに含め、モデルやTokenizer設定の変更時に再計測する。
      const key = JSON.stringify([config, text]);
      let pending = cache.get(key);
      if (!pending) {
        pending = Promise.resolve().then(() => countTokens(structuredClone(config), text, { rawText: true }));
        cache.set(key, pending);
        if (cache.size > 256) cache.delete(cache.keys().next().value);
        void pending.catch(() => { if (cache.get(key) === pending) cache.delete(key); });
      }
      const tokenCount = await pending;
      if (!Number.isSafeInteger(tokenCount) || tokenCount < 0) {
        if (cache.get(key) === pending) cache.delete(key);
        throw new TypeError('Message tokenizer returned an invalid token count.');
      }
      return { token_count: tokenCount };
    },
  });
}
