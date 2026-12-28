const roles = new Set(['user_query', 'assistant_report']);

export function getConversationContextMessages(conversation, state) {
  const entries = conversation?.entries ?? [];
  if (!Array.isArray(entries)) throw new TypeError('Conversation entries must be an array.');
  const excludedAnswers = new Set();
  const includedAnswers = new Set();
  const excludedReports = new Set();
  const includedReports = new Set();
  const unselectedCandidates = new Set();
  const queriesById = new Map(entries.filter(entry => entry?.kind === 'user_query' && typeof entry.entry_id === 'string')
    .map(entry => [entry.entry_id, entry]));
  for (const entry of entries) {
    if (entry?.kind === 'assistant_report' && typeof entry.body === 'string' && entry.body.trim()) {
      if (Object.hasOwn(entry, 'included_in_context') && typeof entry.included_in_context !== 'boolean') {
        throw new TypeError('Conversation included_in_context must be a boolean.');
      }
      (entry.included_in_context === false ? excludedReports : includedReports).add(entry.body);
    }
    if (entry?.kind !== 'user_query' || !Array.isArray(entry.response_candidates)) continue;
    if (Object.hasOwn(entry, 'included_in_context') && typeof entry.included_in_context !== 'boolean') {
      throw new TypeError('Conversation included_in_context must be a boolean.');
    }
    for (const candidate of entry.response_candidates) {
      if (typeof candidate?.response_text !== 'string' || !candidate.response_text.trim()) continue;
      if (candidate.id !== entry.active_candidate_id) unselectedCandidates.add(candidate.response_text);
      (entry.included_in_context === false ? excludedAnswers : includedAnswers).add(candidate.response_text);
    }
  }
  let latestQuery = -1;
  entries.forEach((entry, index) => { if (entry?.kind === 'user_query') latestQuery = index; });
  const turns = [];
  entries.forEach((entry, index) => {
    if (Object.hasOwn(entry ?? {}, 'included_in_context') && typeof entry.included_in_context !== 'boolean') {
      throw new TypeError('Conversation included_in_context must be a boolean.');
    }
    if (entry?.included_in_context === false
        || (entry?.kind === 'assistant_report' && queriesById.get(entry.parent_entry_id)?.included_in_context === false)
        || !roles.has(entry?.kind)
        || typeof entry.body !== 'string' || !entry.body.trim()) return;
    if (entry.kind === 'user_query' && index === latestQuery) return;
    turns.push({ timestamp: typeof entry.timestamp === 'string' ? entry.timestamp : '', sequence: index,
      role: entry.kind === 'user_query' ? 'user' : 'assistant', content: entry.body });
  });
  // 実行履歴には再生成前や削除済みの結果も残り得る。保存済みの過去の依頼が
  // 選択している候補だけを、回答 entry のない旧形式の補完に使う。
  const legacySelectedAnswers = new Set(entries.flatMap((entry, index) => {
    if (entry?.kind !== 'user_query' || index === latestQuery || entry.included_in_context === false
        || !Array.isArray(entry.response_candidates)) return [];
    const selected = entry.response_candidates.find(candidate => candidate.id === entry.active_candidate_id)
      ?? (entry.active_candidate_id == null && entry.response_candidates.length === 1 ? entry.response_candidates[0] : null);
    return typeof selected?.response_text === 'string' ? [selected.response_text] : [];
  }));
  for (const entry of state?.history ?? []) {
    const response = ['answer', 'reporter', 'charactor'].includes(entry?.role) ? entry.result?.response_text : undefined;
    if (typeof response !== 'string' || !response.trim() || !legacySelectedAnswers.has(response)
        || (unselectedCandidates.has(response) && !includedReports.has(response))
        || (excludedAnswers.has(response) && !includedAnswers.has(response))
        || (excludedReports.has(response) && !includedReports.has(response))) continue;
    if (turns.some((turn) => turn.role === 'assistant' && turn.content === response)) continue;
    turns.push({ timestamp: typeof entry.timestamp === 'string' ? entry.timestamp : '',
      sequence: entries.length + turns.length, role: 'assistant', content: response });
  }
  turns.sort((left, right) => left.timestamp.localeCompare(right.timestamp) || left.sequence - right.sequence);
  return turns.map(({ role, content }) => ({ role, content }));
}
