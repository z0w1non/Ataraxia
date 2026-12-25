const projectNamePattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u;
const sessionIdPattern = /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u;
const manifestPattern = /^snapshot-completed-\d{8}-[a-f0-9]{32}\.json$/u;

export function createResponseCandidateSelectionApplication({ getConversation, resolveSessionPath,
  restoreTurnSnapshot, selectImportedCandidate, selectUncapturedCandidate, isSessionBusy = () => false } = {}) {
  if (typeof getConversation !== 'function' || typeof resolveSessionPath !== 'function'
      || typeof restoreTurnSnapshot !== 'function' || typeof isSessionBusy !== 'function') {
    throw new TypeError('Response candidate selection requires conversation, path, snapshot and activity ports.');
  }
  const activeSessions = new Set();

  async function select(input = {}) {
    const { projectName, sessionId, entryIndex, requestId, candidateId } = input;
    if (typeof projectName !== 'string' || !projectNamePattern.test(projectName)
        || typeof sessionId !== 'string' || !sessionIdPattern.test(sessionId)
        || !Number.isSafeInteger(entryIndex) || entryIndex < 0
        || typeof requestId !== 'string' || typeof candidateId !== 'string' || !candidateId.trim()) {
      throw new TypeError('Response candidate selection identity is invalid.');
    }
    const key = `${projectName.toLowerCase()}\0${sessionId}`;
    if (activeSessions.has(key) || isSessionBusy({ projectName, sessionId })) {
      throw Object.assign(new Error('The session is busy and cannot change the selected response.'), { code: 'RESPONSE_CANDIDATE_BUSY' });
    }
    activeSessions.add(key);
    try {
      const conversation = await getConversation(projectName, sessionId);
      const latestIndex = conversation?.entries?.findLastIndex((entry) => entry?.kind === 'user_query') ?? -1;
      const source = conversation?.entries?.[entryIndex];
      if (source?.kind === 'assistant_report' && source.imported === true && source.entry_id === requestId) {
        const lastMessage = conversation.entries.findLastIndex((entry) => ['user_query', 'assistant_report'].includes(entry?.kind));
        if (entryIndex !== lastMessage) {
          throw Object.assign(new Error('The response candidate request is no longer current.'), { code: 'RESPONSE_CANDIDATE_STALE' });
        }
        const matches = source.response_candidates?.filter((candidate) => candidate.id === candidateId) ?? [];
        if (matches.length !== 1 || typeof matches[0].response_text !== 'string' || !matches[0].response_text.trim()) {
          throw Object.assign(new RangeError('The imported response candidate does not exist.'), { code: 'RESPONSE_CANDIDATE_NOT_FOUND' });
        }
        if (typeof selectImportedCandidate !== 'function') throw new TypeError('Imported candidate selection port is unavailable.');
        await selectImportedCandidate(projectName, sessionId, entryIndex, requestId, source.body, candidateId);
        return { status: 'selected', candidateId, snapshot_stage: null };
      }
      if (entryIndex !== latestIndex || source?.kind !== 'user_query' || source.entry_id !== requestId
          || source.turn_status !== 'completed') {
        throw Object.assign(new Error('The response candidate request is no longer current.'), { code: 'RESPONSE_CANDIDATE_STALE' });
      }
      const matches = source.response_candidates?.filter((candidate) => candidate.id === candidateId) ?? [];
      if (matches.length !== 1) throw Object.assign(new RangeError('The response candidate does not exist.'), { code: 'RESPONSE_CANDIDATE_NOT_FOUND' });
      const candidate = matches[0];
      if (!candidate.manifest && typeof selectUncapturedCandidate === 'function') {
        await selectUncapturedCandidate(projectName, sessionId, entryIndex, requestId, candidateId);
        return { status: 'selected', candidateId, snapshot_stage: null };
      }
      if (typeof candidate.manifest !== 'string' || !manifestPattern.test(candidate.manifest)
          || !Number.isSafeInteger(candidate.snapshot_revision) || candidate.snapshot_revision < 1) {
        throw Object.assign(new Error('The response candidate has no verified completed snapshot.'), { code: 'RESPONSE_CANDIDATE_SNAPSHOT_MISSING' });
      }
      const sessionPath = await resolveSessionPath(projectName, sessionId);
      if (typeof sessionPath !== 'string' || !sessionPath) throw new TypeError('Response candidate session path is invalid.');
      const snapshot = await restoreTurnSnapshot({ sessionPath, queryEntryIndex: entryIndex,
        stage: 'completed', candidateId });
      if (!snapshot || snapshot.snapshot_stage !== 'completed') {
        throw new TypeError('Response candidate snapshot adapter returned an invalid result.');
      }
      return { status: 'selected', candidateId, snapshot_stage: 'completed' };
    } finally {
      activeSessions.delete(key);
    }
  }

  return Object.freeze({ select });
}
