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
      || typeof conversationStore?.setUserQuery !== 'function'
      || typeof conversationStore?.addAssistantReport !== 'function') {
    throw new TypeError('Conversation application requires a conversation store.');
  }
  if (!(activeSessionRegistry instanceof Set)) throw new TypeError('Conversation application requires an active-session registry.');
  if (acquireSessionExecutionLock !== undefined && typeof acquireSessionExecutionLock !== 'function') {
    throw new TypeError('Conversation visibility requires a session lock port.');
  }
  const activeSessions = activeSessionRegistry;
  async function selectImportedCandidate(projectName, sessionId, entryIndex, entryId, expectedBody, candidateId, uncaptured = false) {
    const key = `${String(projectName).toLowerCase()}\0${sessionId}`;
    if (activeSessions.has(key)) {
      throw Object.assign(new Error('Imported response cannot change during a session workflow.'), { code: 'WORKFLOW_ALREADY_RUNNING' });
    }
    activeSessions.add(key);
    let release;
    try {
      if (acquireSessionExecutionLock) {
        release = await acquireSessionExecutionLock({ projectName, sessionId });
        if (typeof release !== 'function') throw new TypeError('Session lock port must return a release function.');
      }
      if (uncaptured) return toConversationView(await conversationStore.selectUncapturedCandidate(
        projectName, sessionId, entryIndex, entryId, candidateId));
      return toConversationView(await conversationStore.selectImportedCandidate(
        projectName, sessionId, entryIndex, entryId, expectedBody, candidateId,
      ));
    } finally {
      try { if (release) await release(); }
      finally { activeSessions.delete(key); }
    }
  }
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
  async function setUserQuery(projectName, sessionId, entryIndex, expectedBody, body) {
    const key = `${String(projectName).toLowerCase()}\0${sessionId}`;
    if (activeSessions.has(key)) {
      throw Object.assign(new Error('A user query cannot change during a session workflow.'), { code: 'WORKFLOW_ALREADY_RUNNING' });
    }
    activeSessions.add(key);
    let release;
    try {
      if (acquireSessionExecutionLock) {
        release = await acquireSessionExecutionLock({ projectName, sessionId });
        if (typeof release !== 'function') throw new TypeError('Session lock port must return a release function.');
      }
      return toConversationView(await conversationStore.setUserQuery(projectName, sessionId, entryIndex, expectedBody, body));
    } finally {
      try { if (release) await release(); }
      finally { activeSessions.delete(key); }
    }
  }
  async function changeEntry(operation, projectName, sessionId, ...args) {
    const key = `${String(projectName).toLowerCase()}\0${sessionId}`;
    if (activeSessions.has(key)) {
      throw Object.assign(new Error('Conversation cannot change during a session workflow.'), { code: 'WORKFLOW_ALREADY_RUNNING' });
    }
    activeSessions.add(key);
    let release;
    try {
      if (acquireSessionExecutionLock) {
        release = await acquireSessionExecutionLock({ projectName, sessionId });
        if (typeof release !== 'function') throw new TypeError('Session lock port must return a release function.');
      }
      return toConversationView(await conversationStore[operation](projectName, sessionId, ...args));
    } finally {
      try { if (release) await release(); }
      finally { activeSessions.delete(key); }
    }
  }
  return Object.freeze({
    async getConversation(projectName, sessionId) {
      return toConversationView(await conversationStore.getConversation(projectName, sessionId));
    },
    async restoreConversation(projectName, sessionId, conversation) {
      if (typeof conversationStore.restoreConversation !== 'function') {
        throw new TypeError('Conversation store does not support transactional conversation restoration.');
      }
      return toConversationView(await conversationStore.restoreConversation(projectName, sessionId, conversation));
    },
    async addRequest(projectName, sessionId, body, options) {
      const key = `${String(projectName).toLowerCase()}\0${sessionId}`;
      if (activeSessions.has(key)) {
        throw Object.assign(new Error('A request cannot be added during a session workflow.'), { code: 'WORKFLOW_ALREADY_RUNNING' });
      }
      activeSessions.add(key);
      let release;
      try {
        if (acquireSessionExecutionLock) {
          release = await acquireSessionExecutionLock({ projectName, sessionId });
          if (typeof release !== 'function') throw new TypeError('Session lock port must return a release function.');
        }
        return toConversationView(await conversationStore.addRequest(projectName, sessionId, body, options));
      } finally {
        try { if (release) await release(); }
        finally { activeSessions.delete(key); }
      }
    },
    ...(typeof conversationStore.submitRequest === 'function' ? {
      async submitRequest(projectName, sessionId, body, options, beforeCommit) {
        return toConversationView(await conversationStore.submitRequest(projectName, sessionId, body, options, beforeCommit));
      },
    } : {}),
    ...(typeof conversationStore.submitGoalRequest === 'function' && typeof conversationStore.getConversationHead === 'function' ? {
      getConversationHead: (...args) => conversationStore.getConversationHead(...args),
      async submitGoalRequest(...args) {
        return toConversationView(await conversationStore.submitGoalRequest(...args));
      },
    } : {}),
    ...(typeof conversationStore.recoverRequestTransaction === 'function' ? {
      recoverRequestTransaction: (...args) => conversationStore.recoverRequestTransaction(...args),
    } : {}),
    async updateRequestStatus(projectName, sessionId, requestId, status, options) {
      return toConversationView(await conversationStore.updateRequestStatus(projectName, sessionId, requestId, status, options));
    },
    setEntryVisibility,
    selectImportedCandidate,
    selectUncapturedCandidate: (projectName, sessionId, entryIndex, requestId, candidateId) =>
      selectImportedCandidate(projectName, sessionId, entryIndex, requestId, '', candidateId, true),
    setUserQuery,
    setAnswer: (...args) => changeEntry('setAnswer', ...args),
    // 継続生成がセッション実行ロックを保持している間の照合付き確定専用。
    async commitReporterAppend(projectName, sessionId, target, body) {
      return toConversationView(await conversationStore.setAnswer(projectName, sessionId, target.index,
        target.body, body, target.candidateId, target.answerId));
    },
    deleteEntry: (...args) => changeEntry('deleteEntry', ...args),
    deleteInactiveCandidate: (...args) => changeEntry('deleteInactiveCandidate', ...args),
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
    async addAssistantReport(projectName, sessionId, requestId, responseText, workflowResult, generationMetadata) {
      return toConversationView(await conversationStore.addAssistantReport(projectName, sessionId, requestId, responseText,
        workflowResult, generationMetadata));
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
