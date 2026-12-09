function toConversationView(conversation) {
  return {
    schema_version: conversation.schema_version,
    artifact_type: conversation.artifact_type,
    entries: structuredClone(conversation.entries),
    ...(conversation.import_metadata ? { import_metadata: structuredClone(conversation.import_metadata) } : {}),
    ...(conversation.branch_id ? { branch_id: conversation.branch_id } : {}),
  };
}

export function createConversationApplication(conversationStore) {
  if (typeof conversationStore?.getConversation !== 'function'
      || typeof conversationStore?.addRequest !== 'function'
      || typeof conversationStore?.updateRequestStatus !== 'function'
      || typeof conversationStore?.setCandidateFavorite !== 'function'
      || typeof conversationStore?.setCandidateSnapshot !== 'function'
      || typeof conversationStore?.addAssistantReport !== 'function') {
    throw new TypeError('Conversation application requires a conversation store.');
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
