const maximumEntryCount = 128;
const maximumEntryCharacters = 4096;
const maximumTotalCharacters = 131072;

export function projectRelatedConversationEntries(entries) {
  if (!Array.isArray(entries)) throw new TypeError('Related conversation entries must be an array.');
  const candidates = [];
  let totalCharacters = 0;
  entries.forEach((entry, entryIndex) => {
    if (!entry || !['user_query', 'assistant_report'].includes(entry.kind)
        || typeof entry.body !== 'string' || !entry.body.trim()) return;
    const body = entry.body.slice(0, maximumEntryCharacters);
    totalCharacters += body.length;
    if (candidates.length >= maximumEntryCount || totalCharacters > maximumTotalCharacters) {
      throw new RangeError('Related conversation search exceeds its bounded history limit.');
    }
    candidates.push(Object.freeze({ entry_index: Number.isSafeInteger(entry.entry_index) && entry.entry_index >= 0
      ? entry.entry_index : entryIndex, kind: entry.kind, body,
    timestamp: typeof entry.timestamp === 'string' ? entry.timestamp : '' }));
  });
  return candidates;
}

export function rankRelatedConversationEntries({ entries, query, vectors, maximumResults = 5,
  minimumSimilarity = 0.15 } = {}) {
  if (typeof query !== 'string' || query.trim().length === 0 || query.trim().length > maximumEntryCharacters) {
    throw new RangeError('Related conversation search query must contain 1 to 4,096 characters.');
  }
  if (!Number.isSafeInteger(maximumResults) || maximumResults < 1 || maximumResults > 10) {
    throw new RangeError('Related conversation result count is outside its supported range.');
  }
  if (typeof minimumSimilarity !== 'number' || !Number.isFinite(minimumSimilarity)
      || minimumSimilarity < -1 || minimumSimilarity > 1) throw new RangeError('Related conversation similarity threshold is invalid.');
  const candidates = projectRelatedConversationEntries(entries);
  if (candidates.length === 0) {
    if (!Array.isArray(vectors) || vectors.length !== 0) throw new TypeError('Related conversation embedding count does not match its input.');
    return [];
  }
  if (!Array.isArray(vectors) || vectors.length !== candidates.length + 1) {
    throw new TypeError('Related conversation embedding count does not match its input.');
  }
  const dimension = vectors[0]?.length;
  if (!Number.isSafeInteger(dimension) || dimension < 1 || dimension > 8192) {
    throw new TypeError('Related conversation embedding dimensions are outside the supported range.');
  }
  for (const vector of vectors) {
    if (!Array.isArray(vector) || vector.length !== dimension) throw new TypeError('Related conversation embedding dimensions are inconsistent.');
    if (vector.some((value) => typeof value !== 'number' || !Number.isFinite(value))) {
      throw new TypeError('Related conversation embedding contains a non-finite value.');
    }
  }
  const queryNormSquared = vectors[0].reduce((sum, value) => sum + value * value, 0);
  if (queryNormSquared <= 0) return [];
  const ranked = candidates.map((candidate, index) => {
    const vector = vectors[index + 1];
    const dot = vector.reduce((sum, value, dimensionIndex) => sum + vectors[0][dimensionIndex] * value, 0);
    const normSquared = vector.reduce((sum, value) => sum + value * value, 0);
    const similarity = normSquared > 0 ? dot / Math.sqrt(queryNormSquared * normSquared) : -1;
    return { ...candidate, similarity: Number(similarity.toFixed(6)) };
  }).filter((candidate) => candidate.similarity >= minimumSimilarity)
    .sort((left, right) => right.similarity - left.similarity || left.entry_index - right.entry_index)
    .slice(0, maximumResults);
  return ranked;
}
