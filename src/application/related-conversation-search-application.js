import { projectRelatedConversationEntries, rankRelatedConversationEntries } from '../domain/related-conversation-search.js';

export function createRelatedConversationSearchApplication({ conversationApplication, getEmbeddingProfile, embedTexts }) {
  if (typeof conversationApplication?.getConversation !== 'function'
      || typeof getEmbeddingProfile !== 'function' || typeof embedTexts !== 'function') {
    throw new TypeError('Related conversation search requires conversation, profile, and local embedding ports.');
  }
  return Object.freeze({
    async search({ projectName, sessionId, query, signal } = {}) {
      if (typeof projectName !== 'string' || !projectName.trim() || typeof sessionId !== 'string'
          || !sessionId.trim() || typeof query !== 'string' || !query.trim()) {
        throw new TypeError('Related conversation search identity and query are required.');
      }
      if (signal !== undefined && (typeof signal.aborted !== 'boolean' || typeof signal.addEventListener !== 'function'
          || typeof signal.throwIfAborted !== 'function')) {
        throw new TypeError('Related conversation search cancellation signal is invalid.');
      }
      signal?.throwIfAborted?.();
      const normalizedQuery = query.trim();
      if (normalizedQuery.length > 4096) throw new RangeError('Related conversation search query exceeds its size limit.');
      const conversation = await conversationApplication.getConversation(projectName, sessionId);
      signal?.throwIfAborted?.();
      const entries = Array.isArray(conversation?.entries) ? conversation.entries : [];
      const candidates = projectRelatedConversationEntries(entries);
      if (candidates.length === 0) return { status: 'completed', results: [] };
      const profile = await getEmbeddingProfile();
      signal?.throwIfAborted?.();
      if (!profile?.embedding_model_id) return { status: 'embedding-unavailable', results: [] };
      const vectors = await embedTexts(profile, [normalizedQuery, ...candidates.map((entry) => entry.body)], { signal });
      signal?.throwIfAborted?.();
      const results = rankRelatedConversationEntries({ entries, query: normalizedQuery, vectors, maximumResults: 5, minimumSimilarity: 0.15 });
      return { status: 'completed', results };
    },
  });
}
