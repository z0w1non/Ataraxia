export function createConversationWorkflowApplication({ conversationApplication, executeWorkflow, getCommandApprovals, updateCommandApprovals,
  canContinueReporter,
  captureBaseSnapshot, hasBaseSnapshot, isAtBaseSnapshot, captureCompletedSnapshot, restoreFailedExecution, restoreRegeneratedExecution,
  hasRegeneratedCandidateSnapshot, onSnapshotWarning = () => undefined, acquireSessionExecutionLock,
  activeSessionRegistry = new Set(), now } = {}) {
  if (typeof conversationApplication?.addRequest !== 'function'
      || typeof conversationApplication?.updateRequestStatus !== 'function'
      || typeof conversationApplication?.addAssistantReport !== 'function') {
    throw new TypeError('Conversation workflow requires a complete conversation application.');
  }
  if (typeof executeWorkflow !== 'function') throw new TypeError('Conversation workflow requires a workflow runner.');
  if (typeof now !== 'function') throw new TypeError('Conversation workflow requires a monotonic clock.');
  if (canContinueReporter !== undefined && typeof canContinueReporter !== 'function') throw new TypeError('Reporter continuation check must be a function.');
  if (captureBaseSnapshot !== undefined && typeof captureBaseSnapshot !== 'function') throw new TypeError('Base snapshot hook must be a function.');
  if (hasBaseSnapshot !== undefined && typeof hasBaseSnapshot !== 'function') throw new TypeError('Base snapshot check must be a function.');
  if (isAtBaseSnapshot !== undefined && typeof isAtBaseSnapshot !== 'function') throw new TypeError('Base snapshot comparison must be a function.');
  if (captureCompletedSnapshot !== undefined && typeof captureCompletedSnapshot !== 'function') throw new TypeError('Completed snapshot hook must be a function.');
  if (restoreFailedExecution !== undefined && typeof restoreFailedExecution !== 'function') throw new TypeError('Failed execution recovery hook must be a function.');
  if (restoreRegeneratedExecution !== undefined && typeof restoreRegeneratedExecution !== 'function') throw new TypeError('Regeneration recovery hook must be a function.');
  if (hasRegeneratedCandidateSnapshot !== undefined && typeof hasRegeneratedCandidateSnapshot !== 'function') throw new TypeError('Regeneration snapshot check must be a function.');
  if (typeof onSnapshotWarning !== 'function') throw new TypeError('Snapshot warning hook must be a function.');
  if (acquireSessionExecutionLock !== undefined && typeof acquireSessionExecutionLock !== 'function') throw new TypeError('Session lock must be a function.');
  if (!(activeSessionRegistry instanceof Set)) throw new TypeError('Conversation workflow requires a shared active-session registry.');

  const activeSessions = activeSessionRegistry;
  const projectsBeingMutated = new Set();
  const runConversationWorkflow = async function runConversationWorkflow({ projectName, sessionId, request, config = {}, regenerate, retryRequest,
    referenceAttachments, referenceAttachmentHashes, mediaAttachments, continueReporter = false, resume = false,
    clarification, clarificationResponse, maxSteps, onPromptInspectionEvent, onWorkflowProgress, signal } = {}) {
    if (typeof projectName !== 'string' || !projectName.trim()
        || typeof sessionId !== 'string' || !sessionId.trim()
        || typeof request !== 'string') {
      throw new TypeError('Conversation workflow requires a project, session, and request.');
    }
    if (typeof continueReporter !== 'boolean') throw new TypeError('Reporter continuation flag must be boolean.');
    if (mediaAttachments !== undefined && (!Array.isArray(mediaAttachments) || mediaAttachments.length > 16
        || mediaAttachments.some((path) => typeof path !== 'string' || !path.trim()))) {
      throw Object.assign(new TypeError('Conversation media attachment paths are invalid.'), { code: 'WORKSPACE_MEDIA_PATHS_INVALID' });
    }
    if (typeof resume !== 'boolean') throw new TypeError('Conversation resume flag must be boolean.');
    if (retryRequest !== undefined) {
      if (!retryRequest || typeof retryRequest !== 'object' || Array.isArray(retryRequest)
          || !Number.isSafeInteger(retryRequest.entryIndex) || retryRequest.entryIndex < 0
          || typeof retryRequest.requestId !== 'string' || !retryRequest.requestId
          || retryRequest.expectedBody !== request || regenerate !== undefined || continueReporter || resume
          || referenceAttachments !== undefined || referenceAttachmentHashes !== undefined || mediaAttachments !== undefined) {
        throw Object.assign(new TypeError('Conversation retry identity is invalid.'), { code: 'CONVERSATION_RETRY_INVALID' });
      }
      resume = true;
    }
    if (signal !== undefined && !(signal instanceof AbortSignal)) throw new TypeError('Workflow signal must be an AbortSignal.');
    signal?.throwIfAborted();
    if (maxSteps !== undefined && (!Number.isSafeInteger(maxSteps) || maxSteps < 1 || maxSteps > 9999)) {
      throw Object.assign(new RangeError('Conversation workflow step limit must be from 1 to 9999.'), { code: 'WORKFLOW_STEPS_INVALID' });
    }
    if (onPromptInspectionEvent !== undefined && typeof onPromptInspectionEvent !== 'function') {
      throw new TypeError('Prompt inspection observer must be a function.');
    }
    if (onWorkflowProgress !== undefined && typeof onWorkflowProgress !== 'function') {
      throw new TypeError('Workflow progress observer must be a function.');
    }
    if (continueReporter) {
      if (referenceAttachments !== undefined || referenceAttachmentHashes !== undefined || mediaAttachments?.length) {
        throw Object.assign(new Error('Reporter continuation does not accept attachments.'), { code: 'REPORTER_CONTINUATION_ATTACHMENTS_FORBIDDEN' });
      }
      if (typeof canContinueReporter !== 'function'
          || !await canContinueReporter({ projectName, sessionId })) {
        throw Object.assign(new Error('Reporter continuation is unavailable for this session.'), { code: 'REPORTER_CONTINUATION_UNAVAILABLE' });
      }
    }
    if (regenerate !== undefined && (!regenerate || typeof regenerate !== 'object' || Array.isArray(regenerate)
        || !Number.isSafeInteger(regenerate.entryIndex) || regenerate.entryIndex < 0
        || !(regenerate.requestId === null || (typeof regenerate.requestId === 'string' && regenerate.requestId))
        || typeof regenerate.expectedBody !== 'string' || regenerate.expectedBody !== request
        || resume || continueReporter)) {
      throw Object.assign(new TypeError('Conversation regeneration identity is invalid.'), { code: 'CONVERSATION_REGENERATION_INVALID' });
    }
    if (regenerate && (typeof conversationApplication.getConversation !== 'function'
        || typeof restoreRegeneratedExecution !== 'function' || typeof hasRegeneratedCandidateSnapshot !== 'function')) {
      throw Object.assign(new Error('Conversation regeneration requires transactional snapshot recovery.'), { code: 'CONVERSATION_REGENERATION_UNAVAILABLE' });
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
    if (projectsBeingMutated.has(projectName.toLowerCase())) {
      throw Object.assign(new Error('A project operation is in progress.'), { code: 'PROJECT_BUSY' });
    }
    if (activeSessions.has(key)) throw Object.assign(new Error('A workflow is already running for this session.'), { code: 'WORKFLOW_ALREADY_RUNNING' });
    activeSessions.add(key);
    let requestId;
    let requestIndex = -1;
    let reportSaved = false;
    let baseSnapshotCaptured = false;
    let workflowExecutionError;
    let restartFromBase = false;
    let executionRequest = request;
    let previousRegenerationConversation;
    let previousCandidateId;
    let previousSnapshotAvailable = false;
    let answerOnly = false;
    let releaseSessionExecutionLock;
    async function captureBase(identity) {
      signal?.throwIfAborted();
      if (!captureBaseSnapshot) return;
      try {
        await captureBaseSnapshot({ projectName, sessionId, request: executionRequest, ...identity });
        baseSnapshotCaptured = true;
      } catch (warning) {
        onSnapshotWarning({ projectName, sessionId, ...identity, warning });
        throw warning;
      }
      signal?.throwIfAborted();
    }
    async function submit(body, options) {
      signal?.throwIfAborted();
      if (typeof conversationApplication.submitRequest === 'function') {
        return conversationApplication.submitRequest(projectName, sessionId, body, options, captureBase);
      }
      return conversationApplication.addRequest(projectName, sessionId, body, options);
    }
    try {
      signal?.throwIfAborted();
      if (acquireSessionExecutionLock) {
        releaseSessionExecutionLock = await acquireSessionExecutionLock({ projectName, sessionId });
        if (typeof releaseSessionExecutionLock !== 'function') throw new TypeError('Session lock must return a release function.');
        signal?.throwIfAborted();
      }
      if (acquireSessionExecutionLock && typeof conversationApplication.recoverRequestTransaction === 'function') {
        await conversationApplication.recoverRequestTransaction(projectName, sessionId);
      }
      let started;
      let resumedRequest;
      if (regenerate) {
        previousRegenerationConversation = await conversationApplication.getConversation(projectName, sessionId);
        const entries = previousRegenerationConversation?.entries;
        if (!Array.isArray(entries)) throw new TypeError('Saved conversation is invalid.');
        const latestQueryIndex = entries.findLastIndex((entry) => entry?.kind === 'user_query');
        const prior = entries[regenerate.entryIndex];
        if (latestQueryIndex !== regenerate.entryIndex || prior?.kind !== 'user_query'
            || (regenerate.requestId === null ? prior.entry_id !== undefined : prior.entry_id !== regenerate.requestId)
            || prior.body !== regenerate.expectedBody
            || (prior.turn_status !== 'completed' && !(prior.turn_status === undefined
              && entries.slice(regenerate.entryIndex + 1).some(entry => entry.kind === 'assistant_report'
                && (entry.parent_entry_id === prior.entry_id || !entry.parent_entry_id))))) {
          throw Object.assign(new Error('Conversation regeneration is stale or is not the latest completed query.'), {
            code: 'CONVERSATION_REGENERATION_STALE',
          });
        }
        previousCandidateId = prior.active_candidate_id;
        const previousCandidate = prior.response_candidates?.find((candidate) => candidate.id === previousCandidateId);
        if (typeof previousCandidate?.manifest === 'string' && Number.isSafeInteger(previousCandidate.snapshot_revision)) {
          previousSnapshotAvailable = await hasRegeneratedCandidateSnapshot({ projectName, sessionId,
            requestIndex: regenerate.entryIndex, candidateId: previousCandidateId,
            manifestName: previousCandidate.manifest, snapshotRevision: previousCandidate.snapshot_revision });
        }
        // 回答候補の再生成では作業ロールや外部操作を再実行しない。
        // スナップショットは候補の切替と失敗時の復元に引き続き使用する。
        answerOnly = true;
        requestIndex = regenerate.entryIndex;
        executionRequest = prior.body;
        if (mediaAttachments === undefined && Array.isArray(prior.attachments)) {
          mediaAttachments = structuredClone(prior.attachments);
        }
        const replacementOptions = { replaceLatest: true, preserveLegacyAnswer: true,
          ...(previousCandidateId ? { replaceCandidateId: previousCandidateId } : {}),
          ...(Array.isArray(prior.attachments) ? { attachments: structuredClone(prior.attachments) } : {}),
          ...(Array.isArray(prior.reference_attachments) ? { referenceAttachments: structuredClone(prior.reference_attachments) } : {}),
          ...(prior.reference_attachment_hashes && typeof prior.reference_attachment_hashes === 'object'
            ? { referenceAttachmentHashes: structuredClone(prior.reference_attachment_hashes) } : {}),
        };
        started = await submit(executionRequest, replacementOptions);
        requestId = started.entries?.[requestIndex]?.entry_id;
        if (typeof requestId !== 'string' || (prior.entry_id !== undefined && requestId !== prior.entry_id)) {
          throw new TypeError('Regenerated conversation request did not preserve its stable identity.');
        }
      } else if (resume && !continueReporter) {
        if (typeof conversationApplication.getConversation !== 'function') throw new TypeError('Conversation resume requires conversation reading.');
        const saved = await conversationApplication.getConversation(projectName, sessionId);
        signal?.throwIfAborted();
        const entries = saved?.entries;
        if (!Array.isArray(entries)) throw new TypeError('Saved conversation is invalid.');
        for (let index = entries.length - 1; index >= 0; index -= 1) {
          const entry = entries[index];
          if (entry?.kind === 'user_query' && ['running', 'failed', 'stopped', 'interrupted'].includes(entry.turn_status)) {
            resumedRequest = { entry, index };
            break;
          }
        }
        if (retryRequest && (!resumedRequest || resumedRequest.index !== retryRequest.entryIndex
            || resumedRequest.entry.entry_id !== retryRequest.requestId || resumedRequest.entry.body !== request
            || resumedRequest.entry.turn_status === 'running'
            || entries.findLastIndex((entry) => entry?.kind === 'user_query') !== retryRequest.entryIndex)) {
          throw Object.assign(new Error('The conversation retry identity is no longer current.'), {
            code: 'CONVERSATION_RETRY_IDENTITY_MISMATCH',
          });
        }
      }
      if (resumedRequest) {
        if (resumedRequest.entry.turn_status !== 'running') {
          const identity = { projectName, sessionId, requestId: resumedRequest.entry.entry_id, requestIndex: resumedRequest.index };
          if (!hasBaseSnapshot || !isAtBaseSnapshot || !await hasBaseSnapshot(identity) || !await isAtBaseSnapshot(identity)) {
            throw Object.assign(new Error('The failed request cannot restart because its base snapshot does not match the current workspace and state.'), {
              code: 'CONVERSATION_RETRY_BASE_MISMATCH',
            });
          }
          restartFromBase = true;
          baseSnapshotCaptured = true;
          if (referenceAttachments === undefined && Array.isArray(resumedRequest.entry.reference_attachments)) {
            referenceAttachments = structuredClone(resumedRequest.entry.reference_attachments);
            referenceAttachmentHashes = structuredClone(resumedRequest.entry.reference_attachment_hashes ?? {});
          }
        }
        signal?.throwIfAborted();
        requestId = resumedRequest.entry.entry_id;
        requestIndex = resumedRequest.index;
        executionRequest = resumedRequest.entry.body;
        if (mediaAttachments === undefined && Array.isArray(resumedRequest.entry.attachments)) {
          mediaAttachments = structuredClone(resumedRequest.entry.attachments);
        }
        if (resumedRequest.entry.turn_status !== 'running') {
          await conversationApplication.updateRequestStatus(projectName, sessionId, requestId, 'running', {
            expectedStatus: resumedRequest.entry.turn_status,
          });
        }
        if (!restartFromBase) baseSnapshotCaptured = hasBaseSnapshot ? await hasBaseSnapshot({ projectName, sessionId, requestId, requestIndex }) : false;
      } else if (!regenerate) {
        started = await submit(request, {
          ...(continueReporter ? { preserveTaskGoal: true } : {}),
          ...(mediaAttachments === undefined ? {} : { attachments: structuredClone(mediaAttachments) }),
          ...(referenceAttachments === undefined ? {} : { referenceAttachments }),
          ...(referenceAttachmentHashes === undefined ? {} : { referenceAttachmentHashes }),
        });
        requestId = started.entries?.at(-1)?.entry_id;
        if (typeof requestId !== 'string') throw new TypeError('Saved conversation request has no stable ID.');
        requestIndex = started.entries.length - 1;
      }
      if (!resumedRequest && !baseSnapshotCaptured && captureBaseSnapshot) {
        await captureBase({ requestId, requestIndex });
      }
      let result;
      const workflowStartedAt = now();
      try {
        signal?.throwIfAborted();
        result = await executeWorkflow({ projectName, sessionId, request: executionRequest, config,
          ...(answerOnly ? { answerOnly: true } : {}),
          ...(signal ? { signal } : {}),
          ...(mediaAttachments === undefined ? {} : { mediaAttachments: structuredClone(mediaAttachments) }),
          ...(resume && !restartFromBase ? { resume: true } : {}), ...(maxSteps === undefined ? {} : { maxSteps }),
          ...(clarification === undefined ? {} : { clarification: structuredClone(clarification) }),
          ...(clarificationResponse === undefined ? {} : { clarificationResponse: structuredClone(clarificationResponse) }),
          ...(continueReporter ? { continueReporter: true } : {}),
          ...(onPromptInspectionEvent ? { onPromptInspectionEvent } : {}),
          ...(onWorkflowProgress ? { onWorkflowProgress } : {}),
          ...(referenceAttachments === undefined ? {} : { referenceAttachments: {
            paths: structuredClone(referenceAttachments), expectedSourceHashes: structuredClone(referenceAttachmentHashes ?? {}),
          } }) }, Boolean(releaseSessionExecutionLock));
        signal?.throwIfAborted();
      } catch (error) {
        workflowExecutionError = error;
        throw error;
      }
      if (result.complete === false) {
        if (regenerate) {
          throw Object.assign(new Error('A regenerated response cannot commit until the workflow is complete.'), {
            code: 'CONVERSATION_REGENERATION_INCOMPLETE',
          });
        }
        if (typeof conversationApplication.getConversation !== 'function') {
          throw new TypeError('Incomplete conversation workflow requires conversation reading.');
        }
        const conversation = await conversationApplication.getConversation(projectName, sessionId);
        signal?.throwIfAborted();
        return { ...result, conversation };
      }
      const elapsed = Math.round(now() - workflowStartedAt);
      const generationMetadata = { elapsed_ms: Number.isFinite(elapsed) ? Math.max(0, Math.min(604_800_000, elapsed)) : 0 };
      let conversation = await conversationApplication.addAssistantReport(
        projectName, sessionId, requestId, result.response_text,
        { task: result.task, state: result.state }, generationMetadata,
      );
      reportSaved = true;
      let snapshotSaved;
      if (captureCompletedSnapshot) {
        try {
          const requestEntry = conversation.entries.find((entry) => entry.entry_id === requestId);
          const candidateId = requestEntry?.active_candidate_id;
          // 回答確定後の停止では、任意の復帰点を新たに関連付けない。
          const snapshot = signal?.aborted ? null : await captureCompletedSnapshot({ projectName, sessionId,
            request: executionRequest, requestId, requestIndex, responseCandidateId: candidateId, generationMetadata });
          if (snapshot && !signal?.aborted && typeof candidateId === 'string') {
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
      const terminationUnconfirmed = error?.code === 'PROCESS_TERMINATION_UNCONFIRMED';
      if (regenerate && requestId && !reportSaved && !terminationUnconfirmed) {
        try {
          await restoreRegeneratedExecution({ projectName, sessionId, request: executionRequest, requestId, requestIndex,
            previousConversation: structuredClone(previousRegenerationConversation), previousCandidateId, previousSnapshotAvailable,
            baseSnapshotCaptured, workflowExecutionFailed: Boolean(workflowExecutionError) });
        } catch (recoveryError) { recoveryErrors.push(recoveryError); }
      } else if (requestId && !reportSaved) {
        try {
          await conversationApplication.updateRequestStatus(projectName, sessionId, requestId,
            signal?.aborted && (workflowExecutionError || error === signal.reason) && !terminationUnconfirmed ? 'stopped' : 'failed', { expectedStatus: 'running' });
        } catch (statusError) {
          recoveryErrors.push(statusError);
        }
      }
      if (!regenerate && workflowExecutionError && baseSnapshotCaptured && restoreFailedExecution && !terminationUnconfirmed) {
        try { await restoreFailedExecution({ projectName, sessionId, request: executionRequest, requestId, requestIndex }); }
        catch (recoveryError) { recoveryErrors.push(recoveryError); }
      }
      if (recoveryErrors.length) {
        throw new AggregateError([error, ...recoveryErrors], 'Workflow failed; base snapshot restoration failed or conversation status recovery failed.');
      }
      throw error;
    } finally {
      try { if (typeof releaseSessionExecutionLock === 'function') await releaseSessionExecutionLock(); }
      finally { activeSessions.delete(key); }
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
        || projectsBeingMutated.has(projectName.toLowerCase())) return false;
    return Boolean(await canContinueReporter({ projectName, sessionId }));
  };
  runConversationWorkflow.withProjectQuiesced = async (projectName, operation) => {
    if (typeof projectName !== 'string' || !projectName.trim() || typeof operation !== 'function') {
      throw new TypeError('Project quiescence requires a project name and operation.');
    }
    const projectKey = projectName.toLowerCase();
    if (projectsBeingMutated.has(projectKey)
        || [...activeSessions].some((sessionKey) => sessionKey.startsWith(`${projectKey}\0`))) {
      throw Object.assign(new Error('Project has an active workflow.'), { code: 'PROJECT_BUSY' });
    }
    projectsBeingMutated.add(projectKey);
    try { return await operation(); }
    finally { projectsBeingMutated.delete(projectKey); }
  };
  return Object.freeze(runConversationWorkflow);
}
