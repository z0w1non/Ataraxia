export function createConversationWorkflowApplication({ conversationApplication, executeWorkflow, getCommandApprovals, updateCommandApprovals,
  canContinueReporter,
  captureBaseSnapshot, hasBaseSnapshot, captureCompletedSnapshot, restoreFailedExecution, onSnapshotWarning = () => undefined,
  activeSessionRegistry = new Set() } = {}) {
  if (typeof conversationApplication?.addRequest !== 'function'
      || typeof conversationApplication?.updateRequestStatus !== 'function'
      || typeof conversationApplication?.addAssistantReport !== 'function') {
    throw new TypeError('Conversation workflow requires a complete conversation application.');
  }
  if (typeof executeWorkflow !== 'function') throw new TypeError('Conversation workflow requires a workflow runner.');
  if (canContinueReporter !== undefined && typeof canContinueReporter !== 'function') throw new TypeError('Reporter continuation check must be a function.');
  if (captureBaseSnapshot !== undefined && typeof captureBaseSnapshot !== 'function') throw new TypeError('Base snapshot hook must be a function.');
  if (hasBaseSnapshot !== undefined && typeof hasBaseSnapshot !== 'function') throw new TypeError('Base snapshot check must be a function.');
  if (captureCompletedSnapshot !== undefined && typeof captureCompletedSnapshot !== 'function') throw new TypeError('Completed snapshot hook must be a function.');
  if (restoreFailedExecution !== undefined && typeof restoreFailedExecution !== 'function') throw new TypeError('Failed execution recovery hook must be a function.');
  if (typeof onSnapshotWarning !== 'function') throw new TypeError('Snapshot warning hook must be a function.');
  if (!(activeSessionRegistry instanceof Set)) throw new TypeError('Conversation workflow requires a shared active-session registry.');

  const activeSessions = activeSessionRegistry;
  const projectsBeingDeleted = new Set();
  const runConversationWorkflow = async function runConversationWorkflow({ projectName, sessionId, request, config = {},
    referenceAttachments, referenceAttachmentHashes, continueReporter = false, resume = false, maxSteps, onPromptInspectionEvent } = {}) {
    if (typeof projectName !== 'string' || !projectName.trim()
        || typeof sessionId !== 'string' || !sessionId.trim()
        || typeof request !== 'string' || !request.trim()) {
      throw new TypeError('Conversation workflow requires a project, session, and request.');
    }
    if (typeof continueReporter !== 'boolean') throw new TypeError('Reporter continuation flag must be boolean.');
    if (typeof resume !== 'boolean') throw new TypeError('Conversation resume flag must be boolean.');
    if (maxSteps !== undefined && (!Number.isSafeInteger(maxSteps) || maxSteps < 1 || maxSteps > 9999)) {
      throw Object.assign(new RangeError('Conversation workflow step limit must be from 1 to 9999.'), { code: 'WORKFLOW_STEPS_INVALID' });
    }
    if (onPromptInspectionEvent !== undefined && typeof onPromptInspectionEvent !== 'function') {
      throw new TypeError('Prompt inspection observer must be a function.');
    }
    if (continueReporter) {
      if (referenceAttachments !== undefined || referenceAttachmentHashes !== undefined) {
        throw Object.assign(new Error('Reporter continuation does not accept attachments.'), { code: 'REPORTER_CONTINUATION_ATTACHMENTS_FORBIDDEN' });
      }
      if (typeof canContinueReporter !== 'function'
          || !await canContinueReporter({ projectName, sessionId })) {
        throw Object.assign(new Error('Reporter continuation is unavailable for this session.'), { code: 'REPORTER_CONTINUATION_UNAVAILABLE' });
      }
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
    let baseSnapshotCaptured = false;
    let workflowExecutionError;
    let executionRequest = request;
    try {
      let started;
      let resumedRequest;
      if (resume && !continueReporter) {
        if (typeof conversationApplication.getConversation !== 'function') throw new TypeError('Conversation resume requires conversation reading.');
        const saved = await conversationApplication.getConversation(projectName, sessionId);
        const entries = saved?.entries;
        if (!Array.isArray(entries)) throw new TypeError('Saved conversation is invalid.');
        for (let index = entries.length - 1; index >= 0; index -= 1) {
          const entry = entries[index];
          if (entry?.kind === 'user_query' && ['running', 'failed', 'stopped', 'interrupted'].includes(entry.turn_status)) {
            resumedRequest = { entry, index };
            break;
          }
        }
      }
      if (resumedRequest) {
        requestId = resumedRequest.entry.entry_id;
        requestIndex = resumedRequest.index;
        executionRequest = resumedRequest.entry.body;
        if (resumedRequest.entry.turn_status !== 'running') {
          await conversationApplication.updateRequestStatus(projectName, sessionId, requestId, 'running', {
            expectedStatus: resumedRequest.entry.turn_status,
          });
        }
        baseSnapshotCaptured = hasBaseSnapshot ? await hasBaseSnapshot({ projectName, sessionId, requestId, requestIndex }) : false;
      } else {
        started = await conversationApplication.addRequest(projectName, sessionId, request, {
          ...(referenceAttachments === undefined ? {} : { referenceAttachments }),
          ...(referenceAttachmentHashes === undefined ? {} : { referenceAttachmentHashes }),
        });
        requestId = started.entries?.at(-1)?.entry_id;
        if (typeof requestId !== 'string') throw new TypeError('Saved conversation request has no stable ID.');
        requestIndex = started.entries.length - 1;
      }
      if (!resumedRequest && captureBaseSnapshot) {
        try {
          await captureBaseSnapshot({ projectName, sessionId, request: executionRequest, requestId, requestIndex });
          baseSnapshotCaptured = true;
        }
        catch (warning) {
          onSnapshotWarning({ projectName, sessionId, requestId, requestIndex, warning });
          throw warning;
        }
      }
      let result;
      try {
        result = await executeWorkflow({ projectName, sessionId, request: executionRequest, config,
          ...(resume ? { resume: true } : {}), ...(maxSteps === undefined ? {} : { maxSteps }),
          ...(continueReporter ? { continueReporter: true } : {}),
          ...(onPromptInspectionEvent ? { onPromptInspectionEvent } : {}),
          ...(referenceAttachments === undefined ? {} : { referenceAttachments: {
            paths: structuredClone(referenceAttachments), expectedSourceHashes: structuredClone(referenceAttachmentHashes ?? {}),
          } }) });
      } catch (error) {
        workflowExecutionError = error;
        throw error;
      }
      if (result.complete === false) {
        if (typeof conversationApplication.getConversation !== 'function') {
          throw new TypeError('Incomplete conversation workflow requires conversation reading.');
        }
        return { ...result, conversation: await conversationApplication.getConversation(projectName, sessionId) };
      }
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
          const snapshot = await captureCompletedSnapshot({ projectName, sessionId, request: executionRequest, requestId,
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
      return { ...result, conversation,
        ...(snapshotSaved === undefined ? {} : { snapshot_saved: snapshotSaved }) };
    } catch (error) {
      const recoveryErrors = [];
      if (requestId && !reportSaved) {
        try {
          await conversationApplication.updateRequestStatus(projectName, sessionId, requestId, 'failed', { expectedStatus: 'running' });
        } catch (statusError) {
          recoveryErrors.push(statusError);
        }
      }
      if (workflowExecutionError && baseSnapshotCaptured && restoreFailedExecution) {
        try { await restoreFailedExecution({ projectName, sessionId, request: executionRequest, requestId, requestIndex }); }
        catch (recoveryError) { recoveryErrors.push(recoveryError); }
      }
      if (recoveryErrors.length) {
        throw new AggregateError([error, ...recoveryErrors], 'Workflow failed; base snapshot restoration failed or conversation status recovery failed.');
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
  runConversationWorkflow.canContinueReporter = async ({ projectName, sessionId } = {}) => {
    if (typeof canContinueReporter !== 'function' || typeof projectName !== 'string' || !projectName.trim()
        || typeof sessionId !== 'string' || !sessionId.trim()
        || activeSessions.has(`${projectName.toLowerCase()}\0${sessionId}`)
        || projectsBeingDeleted.has(projectName.toLowerCase())) return false;
    return Boolean(await canContinueReporter({ projectName, sessionId }));
  };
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
