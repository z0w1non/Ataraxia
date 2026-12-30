const roles = new Set(['user_query', 'assistant_report']);

export function getConversationContextMessages(conversation) {
  const entries = conversation?.entries ?? [];
  if (!Array.isArray(entries)) throw new TypeError('Conversation entries must be an array.');
  const queriesById = new Map(entries.filter(entry => entry?.kind === 'user_query' && typeof entry.entry_id === 'string')
    .map(entry => [entry.entry_id, entry]));
  const latestQuery = entries.findLastIndex(entry => entry?.kind === 'user_query');
  const turns = [];
  entries.forEach((entry, index) => {
    if (Object.hasOwn(entry ?? {}, 'included_in_context') && typeof entry.included_in_context !== 'boolean') {
      throw new TypeError('Conversation included_in_context must be a boolean.');
    }
    if (entry?.included_in_context === false
        || (entry?.kind === 'assistant_report' && queriesById.get(entry.parent_entry_id)?.included_in_context === false)
        || !roles.has(entry?.kind) || typeof entry.body !== 'string' || !entry.body.trim()
        || (entry.kind === 'user_query' && index === latestQuery)) return;
    turns.push({ timestamp: typeof entry.timestamp === 'string' ? entry.timestamp : '', sequence: index,
      role: entry.kind === 'user_query' ? 'user' : 'assistant', content: entry.body });
  });
  turns.sort((left, right) => left.timestamp.localeCompare(right.timestamp) || left.sequence - right.sequence);
  return turns.map(({ role, content }) => ({ role, content }));
}
