const sessionIdPattern = /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u;

export function createSessionRecoveryManagementApplication({ getExecutionData, resolveWorkspace, recoverWorkspaceChanges,
  conversationApplication, hasBaseSnapshot, restoreBaseSnapshot, recoverRequestTransaction,
  activeSessionRegistry = new Set(), isSessionBusy = () => false, acquireSessionExecutionLock } = {}) {
  if (typeof getExecutionData !== 'function' || typeof resolveWorkspace !== 'function'
      || typeof recoverWorkspaceChanges !== 'function' || !(activeSessionRegistry instanceof Set)
      || typeof isSessionBusy !== 'function'
      || (recoverRequestTransaction !== undefined && typeof recoverRequestTransaction !== 'function')
      || (acquireSessionExecutionLock !== undefined && typeof acquireSessionExecutionLock !== 'function')) {
    throw new TypeError('Session recovery requires execution, workspace, and activity ports.');
  }
  if (conversationApplication !== undefined
      && (typeof conversationApplication?.getConversation !== 'function'
        || typeof conversationApplication?.updateRequestStatus !== 'function'
        || typeof hasBaseSnapshot !== 'function' || typeof restoreBaseSnapshot !== 'function')) {
    throw new TypeError('Interrupted Session recovery requires conversation and snapshot ports.');
  }

  return Object.freeze({
    async rollback({ projectName, sessionId } = {}) {
      if (typeof projectName !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(projectName)
          || typeof sessionId !== 'string' || !sessionIdPattern.test(sessionId)) {
        throw Object.assign(new TypeError('Rollback requires a valid Project and Session.'), { code: 'SESSION_RECOVERY_INPUT_INVALID' });
      }
      const activeKey = `${projectName.toLowerCase()}\0${sessionId}`;
      if (activeSessionRegistry.has(activeKey) || await isSessionBusy({ projectName, sessionId })) {
        throw Object.assign(new Error('Cannot roll back a Session while its workflow is running.'), { code: 'SESSION_BUSY' });
      }
      activeSessionRegistry.add(activeKey);
      let releaseSessionExecutionLock;
      try {
        if (acquireSessionExecutionLock) {
          try { releaseSessionExecutionLock = await acquireSessionExecutionLock({ projectName, sessionId }); }
          catch (error) {
            if (error?.code === 'WORKFLOW_ALREADY_RUNNING') {
              throw Object.assign(new Error('Cannot roll back a Session while its workflow is running.'), { code: 'SESSION_BUSY' });
            }
            throw error;
          }
          if (typeof releaseSessionExecutionLock !== 'function') {
            throw new TypeError('Session execution lock port must return a release function.');
          }
        }
        const requestRecovery = recoverRequestTransaction ? await recoverRequestTransaction(projectName, sessionId) : null;
        const execution = await getExecutionData(projectName, sessionId);
        if (!execution?.task || typeof execution.task !== 'object') {
          throw Object.assign(new Error('Session task is unavailable for rollback.'), { code: 'SESSION_TASK_NOT_FOUND' });
        }
        const workspaceRoot = await resolveWorkspace({ projectName, sessionId, task: structuredClone(execution.task) });
        const recovery = await recoverWorkspaceChanges(workspaceRoot);
        let interruptedRequestRestored = false;
        if (conversationApplication) {
          const conversation = await conversationApplication.getConversation(projectName, sessionId);
          const entries = conversation?.entries;
          if (!Array.isArray(entries)) throw Object.assign(new Error('Session conversation is unavailable for rollback.'), { code: 'SESSION_CONVERSATION_NOT_FOUND' });
          let requestIndex = -1;
          for (let index = entries.length - 1; index >= 0; index -= 1) {
            if (entries[index]?.kind === 'user_query' && entries[index].turn_status === 'running') {
              requestIndex = index;
              break;
            }
          }
          if (requestIndex >= 0 && await hasBaseSnapshot({ projectName, sessionId, queryEntryIndex: requestIndex })) {
            const request = entries[requestIndex];
            await restoreBaseSnapshot({ projectName, sessionId, queryEntryIndex: requestIndex });
            await conversationApplication.updateRequestStatus(projectName, sessionId, request.entry_id, 'interrupted', {
              expectedStatus: 'running',
            });
            interruptedRequestRestored = true;
          }
        }
        return { status: 'rolled-back', files_restored: recovery.files_restored ?? [],
          state_restored: interruptedRequestRestored, journal_recovered: recovery.recovered === true || requestRecovery?.recovered === true,
          ...(conversationApplication ? { interrupted_request_restored: interruptedRequestRestored } : {}) };
      } finally {
        try {
          if (releaseSessionExecutionLock) await releaseSessionExecutionLock();
        } finally { activeSessionRegistry.delete(activeKey); }
      }
    },
  });
}
