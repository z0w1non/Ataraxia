export function getSavedResponseComparison(conversation, entryIndex) {
  if (!Number.isSafeInteger(entryIndex) || entryIndex < 0 || !Array.isArray(conversation?.entries)) return null;
  const entry = conversation.entries[entryIndex];
  const imported = entry?.kind === 'assistant_report' && entry.imported === true;
  const latest = conversation.entries.findLastIndex((item) => item?.kind === 'user_query');
  if (!imported && (entry?.kind !== 'user_query' || entryIndex !== latest || entry.turn_status !== 'completed')) return null;
  if (typeof entry.entry_id !== 'string' || !entry.entry_id || !Array.isArray(entry.response_candidates)) return null;
  const candidates = entry.response_candidates;
  if (candidates.some((candidate) => typeof candidate?.id !== 'string' || !candidate.id)
      || new Set(candidates.map(({ id }) => id)).size !== candidates.length) return null;
  const eligible = candidates.filter((candidate) => typeof candidate.response_text === 'string' && candidate.response_text.trim()
    && (imported || (typeof candidate.manifest === 'string' && candidate.manifest
      && Number.isSafeInteger(candidate.snapshot_revision) && candidate.snapshot_revision > 0)));
  const active = eligible.find(({ id }) => id === entry.active_candidate_id);
  if (!active || eligible.length < 2) return null;
  const project = ({ id, response_text }) => ({ id, text: response_text });
  return { entryIndex, requestId: entry.entry_id, active: project(active),
    alternatives: eligible.filter(({ id }) => id !== active.id).map(project) };
}
