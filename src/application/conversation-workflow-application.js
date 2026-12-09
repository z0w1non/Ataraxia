export function createConversationWorkflowApplication({ conversationApplication, executeWorkflow, getCommandApprovals, updateCommandApprovals,
  captureBaseSnapshot, captureCompletedSnapshot, onSnapshotWarning = () => undefined,
  activeSessionRegistry = new Set() } = {}) {
  if (typeof conversationApplication?.addRequest !== 'function'
      || typeof conversationApplication?.updateRequestStatus !== 'function'
      || typeof conversationApplication?.addAssistantReport !== 'function') {
    throw new TypeError('Conversation workflow requires a complete conversation application.');
  }
  if (typeof executeWorkflow !== 'function') throw new TypeError('Conversation workflow requires a workflow runner.');
  if (captureBaseSnapshot !== undefined && typeof captureBaseSnapshot !== 'function') throw new TypeError('Base snapshot hook must be a function.');
  if (captureCompletedSnapshot !== undefined && typeof captureCompletedSnapshot !== 'function') throw new TypeError('Completed snapshot hook must be a function.');
  if (typeof onSnapshotWarning !== 'function') throw new TypeError('Snapshot warning hook must be a function.');
  if (!(activeSessionRegistry instanceof Set)) throw new TypeError('Conversation workflow requires a shared active-session registry.');

  const activeSessions = activeSessionRegistry;
  const projectsBeingDeleted = new Set();
  const runConversationWorkflow = async function runConversationWorkflow({ projectName, sessionId, request, config = {},
    referenceAttachments, referenceAttachmentHashes } = {}) {
    if (typeof projectName !== 'string' || !projectName.trim()
        || typeof sessionId !== 'string' || !sessionId.trim()
        || typeof request !== 'string' || !request.trim()) {
      throw new TypeError('Conversation workflow requires a project, session, and request.');
    }
    if ((referenceAttachments !== undefined && (!Array.isArray(referenceAttachments) || referenceAttachments.length > 16
        || referenceAttachments.some((item) => typeof item !== 'string')))
        || (referenceAttachmentHashes !== undefined && (!referenceAttachmentHashes
          || typeof referenceAttachmentHashes !== 'object' || Array.isArray(referenceAttachmentHashes)))) {
      throw new TypeError('Conversation reference attachments are invalid.');
    }
    if (referenceAttachmentHashes !== undefined && referenceAttachments === undefined) {
      throw new TypeError('Conversation reference attachment hashes require selected paths.');
    }
    const key = `${projectName.toLowerCase()}\0${sessionId}`;
    if (projectsBeingDeleted.has(projectName.toLowerCase())) {
      throw Object.assign(new Error('A project deletion is in progress.'), { code: 'PROJECT_BUSY' });
    }
    if (activeSessions.has(key)) throw Object.assign(new Error('A workflow is already running for this session.'), { code: 'WORKFLOW_ALREADY_RUNNING' });
    activeSessions.add(key);
    let requestId;
    let requestIndex = -1;
    let reportSaved = false;
    try {
      const started = await conversationApplication.addRequest(projectName, sessionId, request, {
        ...(referenceAttachments === undefined ? {} : { referenceAttachments }),
        ...(referenceAttachmentHashes === undefined ? {} : { referenceAttachmentHashes }),
      });
      requestId = started.entries?.at(-1)?.entry_id;
      if (typeof requestId !== 'string') throw new TypeError('Saved conversation request has no stable ID.');
      requestIndex = started.entries.length - 1;
      if (captureBaseSnapshot) {
        try { await captureBaseSnapshot({ projectName, sessionId, request, requestId, requestIndex }); }
        catch (warning) {
          onSnapshotWarning({ projectName, sessionId, requestId, requestIndex, warning });
          throw warning;
        }
      }
      const result = await executeWorkflow({ projectName, sessionId, request, config,
        ...(referenceAttachments === undefined ? {} : { referenceAttachments: {
          paths: structuredClone(referenceAttachments), expectedSourceHashes: structuredClone(referenceAttachmentHashes ?? {}),
        } }) });
      let conversation = await conversationApplication.addAssistantReport(
        projectName, sessionId, requestId, result.response_text,
        { task: result.task, state: result.state },
      );
      reportSaved = true;
      let snapshotSaved;
      if (captureCompletedSnapshot) {
        try {
          const requestEntry = conversation.entries.find((entry) => entry.entry_id === requestId);
          const candidateId = requestEntry?.active_candidate_id;
          const snapshot = await captureCompletedSnapshot({ projectName, sessionId, request, requestId,
            requestIndex, responseCandidateId: candidateId });
          if (snapshot && typeof candidateId === 'string') {
            conversation = await conversationApplication.setCandidateSnapshot(projectName, sessionId, requestId,
              candidateId, snapshot.manifest_name, snapshot.snapshot_revision);
            snapshotSaved = true;
          } else snapshotSaved = false;
        } catch (warning) {
          snapshotSaved = false;
          onSnapshotWarning({ projectName, sessionId, requestId, warning });
        }
      }
      return { response_text: result.response_text, conversation, task: result.task, state: result.state,
        ...(snapshotSaved === undefined ? {} : { snapshot_saved: snapshotSaved }) };
    } catch (error) {
      if (requestId && !reportSaved) {
        try {
          await conversationApplication.updateRequestStatus(projectName, sessionId, requestId, 'failed', { expectedStatus: 'running' });
        } catch (statusError) {
          throw new AggregateError([error, statusError], 'Workflow failed and the conversation request status could not be saved.');
        }
      }
      throw error;
    } finally {
      activeSessions.delete(key);
    }
  };
  if (typeof getCommandApprovals === 'function') runConversationWorkflow.getCommandApprovals = getCommandApprovals;
  if (typeof updateCommandApprovals === 'function') runConversationWorkflow.updateCommandApprovals = updateCommandApprovals;
  runConversationWorkflow.isSessionRunning = ({ projectName, sessionId } = {}) =>
    activeSessions.has(`${String(projectName).toLowerCase()}\0${sessionId}`);
  runConversationWorkflow.withProjectQuiesced = async (projectName, operation) => {
    if (typeof projectName !== 'string' || !projectName.trim() || typeof operation !== 'function') {
      throw new TypeError('Project quiescence requires a project name and operation.');
    }
    const projectKey = projectName.toLowerCase();
    if (projectsBeingDeleted.has(projectKey)
        || [...activeSessions].some((sessionKey) => sessionKey.startsWith(`${projectKey}\0`))) {
      throw Object.assign(new Error('Project has an active workflow.'), { code: 'PROJECT_BUSY' });
    }
    projectsBeingDeleted.add(projectKey);
    try { return await operation(); }
    finally { projectsBeingDeleted.delete(projectKey); }
  };
  return Object.freeze(runConversationWorkflow);
}
