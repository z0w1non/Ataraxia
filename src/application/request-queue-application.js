import { createRequestQueue, addQueuedRequest, listQueuedRequests, getRequestQueueActionState,
  resolveQueuedRequestDispatch, updateQueuedRequest, removeQueuedRequest } from '../domain/request-queue.js';

function sessionKey(projectName, sessionId) {
  if (typeof projectName !== 'string' || !projectName.trim() || typeof sessionId !== 'string' || !sessionId.trim()) {
    throw Object.assign(new TypeError('Request queue requires a project and session identity.'), { code: 'QUEUED_REQUEST_INVALID' });
  }
  return `${projectName.trim()}\0${sessionId.trim()}`;
}

export function createRequestQueueApplication({ queue, newId, now } = {}) {
  const state = queue ?? createRequestQueue({ newId, now });
  return Object.freeze({
    pendingCount() { return state.items.length; },
    enqueue({ projectName, sessionId, request, mediaPaths, referencePaths, referenceHashes } = {}) {
      return addQueuedRequest(state, { sessionKey: sessionKey(projectName, sessionId), request,
        mediaPaths, referencePaths, referenceHashes });
    },
    list({ projectName, sessionId } = {}) { return listQueuedRequests(state, sessionKey(projectName, sessionId)); },
    actionState({ projectName, sessionId, workflowRunning, draft } = {}) {
      return getRequestQueueActionState(state, sessionKey(projectName, sessionId), { workflowRunning, draft });
    },
    update({ projectName, sessionId, id, request } = {}) {
      const key = sessionKey(projectName, sessionId);
      if (!listQueuedRequests(state, key).some((item) => item.id === id)) {
        throw Object.assign(new Error('Queued request was not found in this session.'), { code: 'QUEUED_REQUEST_NOT_FOUND' });
      }
      return updateQueuedRequest(state, id, request);
    },
    remove({ projectName, sessionId, id } = {}) {
      const key = sessionKey(projectName, sessionId);
      if (!listQueuedRequests(state, key).some((item) => item.id === id)) {
        throw Object.assign(new Error('Queued request was not found in this session.'), { code: 'QUEUED_REQUEST_NOT_FOUND' });
      }
      return removeQueuedRequest(state, id);
    },
    resolveDispatch({ succeeded, pendingProjectDialog, draft, projectName, sessionId,
      selectedProjectName, selectedSessionId } = {}) {
      const completedKey = sessionKey(projectName, sessionId);
      let selectedKey;
      try { selectedKey = sessionKey(selectedProjectName, selectedSessionId); } catch { /* explicit unavailable selection */ }
      return resolveQueuedRequestDispatch(state, { succeeded, pendingProjectDialog, draft,
        completedSessionKey: completedKey, selectedSessionKey: selectedKey });
    },
    dequeueAfterSuccessfulRun({ succeeded, projectName, sessionId, id } = {}) {
      if (succeeded !== true) throw Object.assign(new Error('A queued request is removed only after successful completion.'), { code: 'QUEUED_REQUEST_COMPLETION_REQUIRED' });
      return this.remove({ projectName, sessionId, id });
    },
  });
}
