function toConversationView(conversation) {
  return {
    schema_version: conversation.schema_version,
    artifact_type: conversation.artifact_type,
    entries: structuredClone(conversation.entries),
    ...(conversation.import_metadata ? { import_metadata: structuredClone(conversation.import_metadata) } : {}),
    ...(conversation.branch_id ? { branch_id: conversation.branch_id } : {}),
  };
}

export function createConversationApplication(conversationStore, { activeSessionRegistry = new Set(), acquireSessionExecutionLock } = {}) {
  if (typeof conversationStore?.getConversation !== 'function'
      || typeof conversationStore?.addRequest !== 'function'
      || typeof conversationStore?.updateRequestStatus !== 'function'
      || typeof conversationStore?.setCandidateFavorite !== 'function'
      || typeof conversationStore?.setCandidateSnapshot !== 'function'
      || typeof conversationStore?.setEntryVisibility !== 'function'
      || typeof conversationStore?.addAssistantReport !== 'function') {
    throw new TypeError('Conversation application requires a conversation store.');
  }
  if (!(activeSessionRegistry instanceof Set)) throw new TypeError('Conversation application requires an active-session registry.');
  if (acquireSessionExecutionLock !== undefined && typeof acquireSessionExecutionLock !== 'function') {
    throw new TypeError('Conversation visibility requires a session lock port.');
  }
  const activeSessions = activeSessionRegistry;
  async function setEntryVisibility(projectName, sessionId, entryIndex, expectedKind, expectedBody, includedInContext) {
    const key = `${String(projectName).toLowerCase()}\0${sessionId}`;
    if (activeSessions.has(key)) {
      throw Object.assign(new Error('Conversation visibility cannot change during a session workflow.'), { code: 'WORKFLOW_ALREADY_RUNNING' });
    }
    activeSessions.add(key);
    let release;
    try {
      if (acquireSessionExecutionLock) {
        release = await acquireSessionExecutionLock({ projectName, sessionId });
        if (typeof release !== 'function') throw new TypeError('Session lock port must return a release function.');
      }
      return toConversationView(await conversationStore.setEntryVisibility(projectName, sessionId,
        entryIndex, expectedKind, expectedBody, includedInContext));
    } finally {
      try { if (release) await release(); }
      finally { activeSessions.delete(key); }
    }
  }
  return Object.freeze({
    async getConversation(projectName, sessionId) {
      return toConversationView(await conversationStore.getConversation(projectName, sessionId));
    },
    async addRequest(projectName, sessionId, body, options) {
      return toConversationView(await conversationStore.addRequest(projectName, sessionId, body, options));
    },
    async updateRequestStatus(projectName, sessionId, requestId, status, options) {
      return toConversationView(await conversationStore.updateRequestStatus(projectName, sessionId, requestId, status, options));
    },
    setEntryVisibility,
    async setCandidateFavorite(projectName, sessionId, requestId, candidateId, isFavorite) {
      return toConversationView(await conversationStore.setCandidateFavorite(
        projectName, sessionId, requestId, candidateId, isFavorite,
      ));
    },
    async setCandidateSnapshot(projectName, sessionId, requestId, candidateId, manifestName, snapshotRevision) {
      return toConversationView(await conversationStore.setCandidateSnapshot(
        projectName, sessionId, requestId, candidateId, manifestName, snapshotRevision,
      ));
    },
    async addAssistantReport(projectName, sessionId, requestId, responseText, workflowResult) {
      return toConversationView(await conversationStore.addAssistantReport(projectName, sessionId, requestId, responseText, workflowResult));
    },
    async addComparedCandidate(projectName, sessionId, requestId, sourceCandidateId, responseText, generationMetadata,
      candidateId, snapshotReference) {
      if (typeof conversationStore.addComparedCandidate !== 'function') {
        throw new TypeError('Conversation store does not support compared response candidates.');
      }
      return toConversationView(await conversationStore.addComparedCandidate(projectName, sessionId, requestId,
        sourceCandidateId, responseText, generationMetadata, candidateId, snapshotReference));
    },
  });
}
