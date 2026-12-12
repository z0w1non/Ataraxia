const sourceRoles = new Map([
  ['user_query', 'user'],
  ['assistant_report', 'assistant'],
  ['role_result', 'assistant'],
  ['final_answer', 'assistant'],
]);
const maximumMessageCharacters = 65_536;

export function createMessageTokenCountApplication({ getCompletionConfig, countTokens } = {}) {
  if (typeof getCompletionConfig !== 'function' || typeof countTokens !== 'function') {
    throw new TypeError('Message token count requires configuration and tokenizer ports.');
  }

  return Object.freeze({
    async countBody({ text, sourceKind } = {}) {
      const role = sourceRoles.get(sourceKind);
      if (typeof text !== 'string' || text.length === 0 || text.length > maximumMessageCharacters || !role) {
        throw new TypeError('Message token count input is invalid.');
      }
      const config = await getCompletionConfig();
      if (!config || typeof config !== 'object' || Array.isArray(config)) {
        throw new TypeError('Message token count configuration is unavailable.');
      }
      const tokenCount = await countTokens(structuredClone(config), [{ role, content: text }]);
      if (!Number.isSafeInteger(tokenCount) || tokenCount < 0) {
        throw new TypeError('Message tokenizer returned an invalid token count.');
      }
      return { token_count: tokenCount };
    },
  });
}
