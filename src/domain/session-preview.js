function validConversation(conversation, maximumTurns, maximumCharacters) {
  return conversation?.artifact_type === 'conversation' && Array.isArray(conversation.entries)
    && conversation.entries.length <= 10_000 && Number.isInteger(maximumTurns)
    && maximumTurns >= 1 && maximumTurns <= 5 && Number.isInteger(maximumCharacters)
    && maximumCharacters >= 1 && maximumCharacters <= 4096;
}

export function getSessionPreview(conversation, { maximumTurns = 2, maximumCharacters = 960 } = {}) {
  if (!validConversation(conversation, maximumTurns, maximumCharacters)) {
    throw new TypeError('Session preview input or limits are invalid.');
  }
  const entries = conversation.entries;
  const queryIndexes = [];
  for (let index = 0; index < entries.length; index += 1) {
    if (entries[index]?.kind === 'user_query') queryIndexes.push(index);
  }
  const items = [];
  let remaining = maximumCharacters;
  for (const queryIndex of queryIndexes.slice(-maximumTurns)) {
    const query = entries[queryIndex];
    const texts = [{ kind: 'user', text: typeof query.body === 'string' ? query.body : '' }];
    let response = '';
    if (Array.isArray(query.response_candidates) && typeof query.active_candidate_id === 'string') {
      const matching = query.response_candidates.filter((candidate) => candidate?.id === query.active_candidate_id);
      if (matching.length === 1 && typeof matching[0].response_text === 'string') response = matching[0].response_text;
    }
    if (!response.trim()) {
      for (let index = queryIndex + 1; index < entries.length && entries[index]?.kind !== 'user_query'; index += 1) {
        if (entries[index]?.kind === 'assistant_report' && typeof entries[index].body === 'string') response = entries[index].body;
      }
    }
    if (response.trim()) texts.push({ kind: 'assistant', text: response });
    for (const item of texts) {
      const clean = item.text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/gu, ' ').replace(/\s+/gu, ' ').trim();
      if (!clean || remaining <= 0) continue;
      const count = Math.min(remaining, clean.length);
      let shown = clean.slice(0, count);
      if (shown.length < clean.length && count > 1) shown = `${shown.slice(0, count - 1)}…`;
      items.push({ kind: item.kind, text: shown });
      remaining -= shown.length;
    }
  }
  return { items, turn_count: items.filter(({ kind }) => kind === 'user').length,
    character_count: items.reduce((total, { text }) => total + text.length, 0) };
}
