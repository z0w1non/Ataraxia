import { validateWorkflowRecoveryEvidence } from '../domain/workflow-recovery-evidence.js';
import { validateGoalRequestIdentity, assertNotGoalReplay, isGoalRequest } from '../domain/goal-conversation-contract.js';
import { validateScopedModelParameters } from './scoped-model-parameters.js';
import { appendReporterAnswer } from './reporter-append-application.js';
import { describeVisualAssetResults, mayRequestVisualAssets } from './conversation-visual-assets.js';
import { validateConversationMediaSettings } from '../domain/conversation-media-settings.js';

function classifyRecoveryReason(error, { stopped, executionFailed, terminationUnconfirmed }) {
  if (terminationUnconfirmed) return 'termination';
  if (stopped) return 'cancelled';
  if (!executionFailed) return 'preparation';
  const code = typeof error?.code === 'string' ? error.code : '';
  if (/(?:PERMISSION|FORBIDDEN|UNAUTHORIZED|DENIED)/u.test(code)) return 'permission';
  if (/(?:VALIDATION|INVALID|CONTRACT)/u.test(code)) return 'validation';
  return 'execution';
}

async function waitForGoalRun(done, signal) {
  signal?.throwIfAborted();
  if (!signal) return done;
  let onAbort;
  try {
    await Promise.race([done, new Promise((_, reject) => {
      onAbort = () => reject(signal.reason);
      signal.addEventListener('abort', onAbort, { once: true });
      if (signal.aborted) onAbort();
    })]);
  } finally {
    if (onAbort) signal.removeEventListener('abort', onAbort);
  }
}

export function createConversationWorkflowApplication({ conversationApplication, executeWorkflow, getCommandApprovals, updateCommandApprovals,
  canContinueReporter, generateReporterContinuation, applyStructuredState, applyVisualAssets, prepareVisualAssets, authorizeGoalDispatch, takeGoalBudget, onUserRequest,
  captureBaseSnapshot, hasBaseSnapshot, isAtBaseSnapshot, captureCompletedSnapshot, restoreFailedExecution, restoreRegeneratedExecution,
  hasRegeneratedCandidateSnapshot, onSnapshotWarning = () => undefined, acquireSessionExecutionLock,
  activeSessionRegistry = new Set(), now, wallNow = Date.now } = {}) {
  if (typeof conversationApplication?.addRequest !== 'function'
      || typeof conversationApplication?.updateRequestStatus !== 'function'
      || typeof conversationApplication?.addAssistantReport !== 'function') {
    throw new TypeError('Conversation workflow requires a complete conversation application.');
  }
  if (typeof executeWorkflow !== 'function') throw new TypeError('Conversation workflow requires a workflow runner.');
  if (typeof now !== 'function') throw new TypeError('Conversation workflow requires a monotonic clock.');
  if (typeof wallNow !== 'function') throw new TypeError('Conversation workflow requires a wall clock.');
  if (authorizeGoalDispatch !== undefined && typeof authorizeGoalDispatch !== 'function') throw new TypeError('Goal dispatch authorization must be a function.');
  if (takeGoalBudget !== undefined && typeof takeGoalBudget !== 'function') throw new TypeError('Goal budget handoff must be a function.');
  if (onUserRequest !== undefined && typeof onUserRequest !== 'function') throw new TypeError('User request hook must be a function.');
  if (applyStructuredState !== undefined && typeof applyStructuredState !== 'function') throw new TypeError('Structured state update hook must be a function.');
  if (applyVisualAssets !== undefined && typeof applyVisualAssets !== 'function') throw new TypeError('Visual asset hook must be a function.');
  if (prepareVisualAssets !== undefined && typeof prepareVisualAssets !== 'function') throw new TypeError('Visual asset planning hook must be a function.');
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
  const activeGoalRuns = new Map();
  const projectsBeingMutated = new Set();
  let manualRetrySequence = 0;
  const runInternal = async function runInternal({ projectName, sessionId, request, config = {}, regenerate, retryRequest,
    referenceAttachments, referenceAttachmentHashes, mediaAttachments, continueReporter = false, resume = false,
    clarification, clarificationResponse, requestParameters, mediaSettings, maxSteps, onPromptInspectionEvent, onWorkflowProgress, mediaSignalFor, signal } = {}, goal = null) {
    if (typeof projectName !== 'string' || !projectName.trim()
        || typeof sessionId !== 'string' || !sessionId.trim()
        || typeof request !== 'string') {
      throw new TypeError('Conversation workflow requires a project, session, and request.');
    }
    if (typeof continueReporter !== 'boolean') throw new TypeError('Reporter continuation flag must be boolean.');
    mediaSettings = validateConversationMediaSettings(mediaSettings);
    if (requestParameters !== undefined) {
      if (goal || resume || continueReporter || regenerate !== undefined || retryRequest !== undefined) {
        throw new TypeError('Scoped parameters require a new user request.');
      }
      requestParameters = validateScopedModelParameters(requestParameters);
    }
    if (mediaAttachments !== undefined && (!Array.isArray(mediaAttachments) || mediaAttachments.length > 16
        || mediaAttachments.some((path) => typeof path !== 'string' || !path.trim()))) {
      throw Object.assign(new TypeError('Conversation media attachment paths are invalid.'), { code: 'WORKSPACE_MEDIA_PATHS_INVALID' });
    }
    if (typeof resume !== 'boolean') throw new TypeError('Conversation resume flag must be boolean.');
    if (clarificationResponse !== undefined && (!resume || continueReporter || regenerate !== undefined
        || retryRequest !== undefined || referenceAttachments !== undefined || referenceAttachmentHashes !== undefined
        || mediaAttachments !== undefined || !clarificationResponse || typeof clarificationResponse !== 'object'
        || Array.isArray(clarificationResponse))) {
      throw Object.assign(new TypeError('Conversation clarification response is invalid.'), { code: 'CONVERSATION_CLARIFICATION_INVALID' });
    }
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
    if (!goal && onUserRequest) {
      const kind = regenerate ? 'regenerate' : retryRequest ? 'retry' : continueReporter ? 'continue_reporter' : resume ? 'resume' : 'request';
      let currentGoal = activeGoalRuns.get(key);
      await onUserRequest({ projectName, sessionId, kind });
      signal?.throwIfAborted();
      while (currentGoal || activeGoalRuns.has(key)) {
        const latest = activeGoalRuns.get(key);
        if (!latest) break;
        if (latest !== currentGoal) await onUserRequest({ projectName, sessionId, kind });
        await waitForGoalRun(latest, signal);
        currentGoal = null;
      }
      if (projectsBeingMutated.has(projectName.toLowerCase())) {
        throw Object.assign(new Error('A project operation is in progress.'), { code: 'PROJECT_BUSY' });
      }
    }
    if (activeSessions.has(key)) throw Object.assign(new Error('A workflow is already running for this session.'), { code: 'WORKFLOW_ALREADY_RUNNING' });
    activeSessions.add(key);
    let finishGoalRun;
    if (goal) activeGoalRuns.set(key, new Promise((resolve) => { finishGoalRun = resolve; }));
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
    async function authorizeGoal(phase) {
      signal.throwIfAborted();
      const permitted = await authorizeGoalDispatch({ projectName, sessionId, requestId: goal.requestId,
        goalRevision: goal.goalRevision, controlRevision: goal.controlRevision, expectedHead: goal.expectedHead, request, signal, phase });
      signal.throwIfAborted();
      if (permitted !== true) throw Object.assign(new Error('Goal dispatch is not authorized.'), { code: 'GOAL_DISPATCH_DENIED' });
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
      // 排他ロック取得後に残る running は以前の実行の記録。作業ファイルは変更せず中断を記録する。
      if (releaseSessionExecutionLock && !goal && !resume && !regenerate && !continueReporter
          && typeof conversationApplication.getConversation === 'function') {
        const saved = await conversationApplication.getConversation(projectName, sessionId);
        const latest = saved?.entries?.findLast(entry => entry?.kind === 'user_query');
        if (latest?.turn_status === 'running' && typeof latest.entry_id === 'string') {
          await conversationApplication.updateRequestStatus(projectName, sessionId, latest.entry_id, 'interrupted', {
            expectedStatus: 'running', recoveryReason: 'execution',
          });
        }
      }
      if (continueReporter && generateReporterContinuation) {
        return await appendReporterAnswer({ conversationApplication, generate: (options) =>
          generateReporterContinuation({ ...options, projectName, sessionId }), captureSnapshot: captureCompletedSnapshot,
          onSnapshotWarning, projectName, sessionId, signal, onWorkflowProgress });
      }
      let started;
      let resumedRequest;
      let generationSeedOffset = 0;
      if (regenerate) {
        previousRegenerationConversation = await conversationApplication.getConversation(projectName, sessionId);
        const entries = previousRegenerationConversation?.entries;
        if (!Array.isArray(entries)) throw new TypeError('Saved conversation is invalid.');
        const latestQueryIndex = entries.findLastIndex((entry) => entry?.kind === 'user_query');
        const prior = entries[regenerate.entryIndex];
        assertNotGoalReplay(prior);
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
        // 保存された候補数から再生成ごとの開始シードを決める。
        generationSeedOffset = (Math.max(1, prior.response_candidates?.length ?? 1) * 1_000_003) % 2_147_483_648;
        const previousCandidate = prior.response_candidates?.find((candidate) => candidate.id === previousCandidateId);
        if (typeof previousCandidate?.manifest === 'string' && Number.isSafeInteger(previousCandidate.snapshot_revision)) {
          previousSnapshotAvailable = await hasRegeneratedCandidateSnapshot({ projectName, sessionId,
            requestIndex: regenerate.entryIndex, candidateId: previousCandidateId,
            manifestName: previousCandidate.manifest, snapshotRevision: previousCandidate.snapshot_revision });
        }
        // 失敗時に作業状態を戻せない旧候補だけ直接回答に限定する。
        answerOnly = !previousSnapshotAvailable;
        requestIndex = regenerate.entryIndex;
        executionRequest = prior.body;
        mediaAttachments = structuredClone(prior.attachments);
        referenceAttachments = structuredClone(prior.reference_attachments);
        referenceAttachmentHashes = structuredClone(prior.reference_attachment_hashes);
        const replacementOptions = { replaceLatest: true,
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
        assertNotGoalReplay(resumedRequest?.entry);
        if (resumedRequest?.entry.recovery_reason === 'termination') {
          throw Object.assign(new Error('Process termination is unconfirmed; retry is unavailable.'), {
            code: 'PROCESS_TERMINATION_UNCONFIRMED',
          });
        }
        if (clarificationResponse !== undefined && (!resumedRequest || resumedRequest.entry.turn_status !== 'running'
            || resumedRequest.entry.body !== request
            || entries.findLastIndex((entry) => entry?.kind === 'user_query') !== resumedRequest.index)) {
          throw Object.assign(new Error('The conversation clarification is no longer current.'), {
            code: 'CONVERSATION_CLARIFICATION_IDENTITY_MISMATCH',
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
          manualRetrySequence = (manualRetrySequence + 1) % 2_147_483_648;
          generationSeedOffset = (manualRetrySequence * 1_000_003) % 2_147_483_648;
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
      } else if (goal) {
        await authorizeGoal('before-save');
        started = await conversationApplication.submitGoalRequest(projectName, sessionId, request, goal, async (identity) => {
          await captureBase(identity);
          await authorizeGoal('before-save');
        });
        requestId = started.entries?.at(-1)?.entry_id;
        if (requestId !== goal.requestId) throw new TypeError('Saved goal request has an unexpected identity.');
        requestIndex = started.entries.length - 1;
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
      let visualPlan, visualPlanningFailed = false, visualSummary = '';
      const visualProgress = status => onWorkflowProgress?.({ phase: 'VisualAssets', role: 'visual-assets',
        role_name: '生成内容の確認', heading: '生成内容の確認', status });
      const visualError = '\n\n素材の生成または設定反映を完了できませんでした。利用可能なモデルと参照素材を確認してください。';
      const runVisual = async plan => {
        try {
          const assets = await applyVisualAssets({ request: executionRequest, project: projectName, session: sessionId, signal, mediaSignalFor, plan,
            onProgress: ({ current, total, name, stage, media }) => {
              const label = { preparing: '準備中', checking: '容量確認中', offloading: '会話モデルを退避中', starting: '画像モデルを起動中',
                generating: '画像生成中', saving: '保存中', postprocessing: '後処理中', restoring: '会話モデルを復帰中' }[stage];
              onWorkflowProgress?.({ phase: 'VisualAssets', role: 'visual-assets', role_name: '素材生成',
                heading: '素材の生成と設定（' + current + '/' + total + '）' + name + (label ? '（' + label + '）' : ''),
                status: 'running', ...(media ? { media } : {}) });
            } });
          return describeVisualAssetResults(assets);
        } catch (error) {
          signal?.throwIfAborted();
          return visualError;
        }
      };
      try {
        signal?.throwIfAborted();
        if (goal) await authorizeGoal('before-execute');
        if (prepareVisualAssets && applyVisualAssets && !goal && !regenerate && (!resume || restartFromBase) && !continueReporter
            && mayRequestVisualAssets(executionRequest)) {
          const recentConversation = (started?.entries ?? []).filter(entry => entry.entry_id !== requestId
            && ['user_query', 'assistant_report'].includes(entry.kind) && typeof entry.body === 'string')
            .slice(-12).map(({ kind, body }) => ({ kind, body: body.slice(0, 2000) }));
          try {
            visualProgress('running');
            visualPlan = await prepareVisualAssets({ request: executionRequest, project: projectName, session: sessionId, signal, recentConversation, mediaSettings });
            visualProgress('complete');
          } catch (error) {
            visualProgress('failed'); signal?.throwIfAborted();
            visualPlanningFailed = error?.code === 'MEDIA_RESOURCE_BUSY'
              ? '会話モデルを一時的に利用できません。メディア処理の終了後にもう一度お試しください。'
              : '画像生成の意図または設定を判定できませんでした。会話モデルの出力上限と設定を確認して、もう一度お試しください。';
          }
        }
        const handoff = goal ? await takeGoalBudget({ project: projectName, session: sessionId,
          requestId: goal.requestId, goalRevision: goal.goalRevision, signal }) : undefined;
        if (goal && (!handoff?.config?.workflow_budget || !handoff.initialBudgetUsage)) {
          throw Object.assign(new Error('Goal workflow budget is unavailable.'), { code: 'GOAL_DISPATCH_BUDGET' });
        }
        signal?.throwIfAborted();
        if (visualPlanningFailed) {
          result = { response_text: visualPlanningFailed, task: {}, state: {} };
        } else if (visualPlan?.onlyVisual && visualPlan.items.length) {
          visualSummary = await runVisual(visualPlan);
          result = { response_text: visualSummary.trim(), task: {}, state: {} };
        } else result = await executeWorkflow({ projectName, sessionId, request: executionRequest, config, permissionRequestId: requestId,
          ...(generationSeedOffset ? { generationSeedOffset } : {}),
          ...(requestParameters === undefined ? {} : { requestParameters }),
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
          } }) }, Boolean(releaseSessionExecutionLock), handoff);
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
        if (result.pause_reason === 'clarification_cancelled' && requestId) {
          await conversationApplication.updateRequestStatus(projectName, sessionId, requestId, 'stopped', { expectedStatus: 'running' });
        }
        const conversation = await conversationApplication.getConversation(projectName, sessionId);
        signal?.throwIfAborted();
        return { ...result, conversation };
      }
      if (regenerate && (typeof result.response_text !== 'string' || !result.response_text.trim())) {
        throw Object.assign(new Error('A regenerated response must contain new readable text.'), {
          code: 'CONVERSATION_REGENERATION_EMPTY',
        });
      }
      signal?.throwIfAborted();
      if (!visualSummary && visualPlan?.items.length) visualSummary = await runVisual(visualPlan);
      if (visualSummary && !visualPlan?.onlyVisual) {
        result.response_text += visualSummary;
      }
      const elapsed = Math.round(now() - workflowStartedAt);
      const generationMetadata = { elapsed_ms: Number.isFinite(elapsed) ? Math.max(0, Math.min(604_800_000, elapsed)) : 0 };
      // 自動依頼では明示的なユーザー操作を要する設定提案を適用・公開しない。
      if (goal) {
        delete result.structured_state_proposal;
        delete result.configuration_change_proposal;
      }
      let conversation = await conversationApplication.addAssistantReport(
        projectName, sessionId, requestId, result.response_text,
        { task: result.task, state: result.state,
          ...(result.configuration_change_proposal ? { configuration_change_proposal: result.configuration_change_proposal } : {}) }, generationMetadata,
      );
      reportSaved = true;
      let structuredStateUpdate;
      if (result.structured_state_proposal && applyStructuredState && !regenerate && !continueReporter && !signal?.aborted) {
        try {
          await applyStructuredState(projectName, sessionId, result.structured_state_proposal);
          structuredStateUpdate = 'applied';
        } catch (error) {
          structuredStateUpdate = error?.code === 'STRUCTURED_STATE_STALE' ? 'conflict' : 'rejected';
        }
      }
      delete result.structured_state_proposal;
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
        ...(structuredStateUpdate ? { structured_state_update: structuredStateUpdate } : {}),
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
          const stopped = Boolean(signal?.aborted && (workflowExecutionError || error === signal.reason) && !terminationUnconfirmed);
          const evidence = validateWorkflowRecoveryEvidence(error?.recoveryEvidence) ? structuredClone(error.recoveryEvidence) : undefined;
          if (evidence?.change_review) {
            const time = wallNow();
            if (Number.isSafeInteger(time) && time > 0 && time <= 8_640_000_000_000_000 - 15 * 60 * 1000) {
              evidence.review_expires_at = time + 15 * 60 * 1000;
            } else delete evidence.review_expires_at;
          }
          await conversationApplication.updateRequestStatus(projectName, sessionId, requestId,
            stopped ? 'stopped' : 'failed', { expectedStatus: 'running', recoveryReason: classifyRecoveryReason(error, {
              stopped, executionFailed: Boolean(workflowExecutionError), terminationUnconfirmed,
            }), ...(evidence ? { recoveryEvidence: evidence } : {}) });
        } catch (statusError) {
          recoveryErrors.push(statusError);
        }
      }
      if (!regenerate && workflowExecutionError && baseSnapshotCaptured && restoreFailedExecution && !terminationUnconfirmed) {
        try { await restoreFailedExecution({ projectName, sessionId, request: executionRequest, requestId, requestIndex }); }
        catch (recoveryError) { recoveryErrors.push(recoveryError); }
      }
      if (recoveryErrors.length) {
        throw Object.assign(new AggregateError([error, ...recoveryErrors], 'Workflow failed; base snapshot restoration failed.'),
          { code: 'WORKFLOW_RECOVERY_FAILED', workflowRecovery: 'failed' });
      }
      if (error && typeof error === 'object' && Object.isExtensible(error)) {
        error.workflowRecovery = !regenerate && workflowExecutionError && baseSnapshotCaptured && restoreFailedExecution
          && !terminationUnconfirmed ? 'restored' : terminationUnconfirmed ? 'failed' : 'not_required';
      }
      throw error;
    } finally {
      try { if (typeof releaseSessionExecutionLock === 'function') await releaseSessionExecutionLock(); }
      finally {
        activeSessions.delete(key);
        if (goal) {
          activeGoalRuns.delete(key);
          finishGoalRun();
        }
      }
    }
  };
  const runConversationWorkflow = async (input) => runInternal(input);
  runConversationWorkflow.runGoalRequest = async (input) => {
    const keys = ['projectName', 'sessionId', 'request', 'requestId', 'goalRevision', 'controlRevision', 'expectedHead', 'signal'];
    if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some((key) => !keys.includes(key))
        || !Number.isSafeInteger(input.controlRevision) || input.controlRevision < 0 || !(input.signal instanceof AbortSignal)) {
      throw Object.assign(new TypeError('Goal dispatch input is invalid.'), { code: 'GOAL_REQUEST_INVALID' });
    }
    const identity = validateGoalRequestIdentity(input);
    if (typeof authorizeGoalDispatch !== 'function' || typeof takeGoalBudget !== 'function' || typeof acquireSessionExecutionLock !== 'function'
        || typeof conversationApplication.submitGoalRequest !== 'function') {
      throw Object.assign(new Error('Goal dispatch requires authorization, persistence and a session lock.'), { code: 'GOAL_DISPATCH_UNAVAILABLE' });
    }
    return runInternal({ projectName: input.projectName, sessionId: input.sessionId, request: input.request, signal: input.signal },
      { ...identity, controlRevision: input.controlRevision });
  };
  if (typeof getCommandApprovals === 'function') runConversationWorkflow.getCommandApprovals = getCommandApprovals;
  if (typeof updateCommandApprovals === 'function') runConversationWorkflow.updateCommandApprovals = async (input = {}) => {
    const { recovery, ...approval } = input;
    if (recovery !== undefined) {
      const availability = await runConversationWorkflow.getRecoveryAvailability({ projectName: approval.projectName,
        sessionId: approval.sessionId, requestId: recovery?.requestId, requestIndex: recovery?.requestIndex });
      const evidence = availability.evidence;
      if (!availability.canRetry || !evidence?.change_review || !Array.isArray(approval.commandIds)
          || !approval.commandIds.includes(evidence.approval_command_id) || !Number.isSafeInteger(evidence.review_expires_at)) {
        throw Object.assign(new Error('COMMAND_REVIEW_STALE'), { code: 'COMMAND_REVIEW_STALE' });
      }
      const time = wallNow();
      if (!Number.isSafeInteger(time) || time >= evidence.review_expires_at) {
        throw Object.assign(new Error('COMMAND_REVIEW_EXPIRED'), { code: 'COMMAND_REVIEW_EXPIRED' });
      }
    }
    return updateCommandApprovals(approval);
  };
  runConversationWorkflow.isSessionRunning = ({ projectName, sessionId } = {}) =>
    activeSessions.has(`${String(projectName).toLowerCase()}\0${sessionId}`);
  runConversationWorkflow.getRecoveryAvailability = async ({ projectName, sessionId, requestId, requestIndex } = {}) => {
    let failureCategory;
    let returnEvidence;
    const result = (reason) => ({ reason, canRetry: reason === 'ready', ...(failureCategory ? { failureCategory } : {}),
      ...(returnEvidence ? { evidence: returnEvidence } : {}) });
    if (typeof projectName !== 'string' || !projectName.trim() || typeof sessionId !== 'string' || !sessionId.trim()
        || typeof requestId !== 'string' || !requestId || !Number.isSafeInteger(requestIndex) || requestIndex < 0) return result('stale');
    const key = `${projectName.toLowerCase()}\0${sessionId}`;
    if (activeSessions.has(key) || projectsBeingMutated.has(projectName.toLowerCase())) return result('busy');
    if (!conversationApplication.getConversation || !hasBaseSnapshot || !isAtBaseSnapshot) return result('unavailable');
    try {
      const entries = (await conversationApplication.getConversation(projectName, sessionId))?.entries;
      const latest = Array.isArray(entries) ? entries.findLastIndex((entry) => entry?.kind === 'user_query') : -1;
      const entry = entries?.[requestIndex];
      if (latest !== requestIndex || entry?.entry_id !== requestId || !['failed', 'stopped', 'interrupted'].includes(entry.turn_status)) return result('stale');
      if (isGoalRequest(entry)) return result('unavailable');
      if (['execution', 'validation', 'permission', 'termination', 'preparation', 'cancelled'].includes(entry.recovery_reason)) {
        failureCategory = entry.recovery_reason;
      }
      if (validateWorkflowRecoveryEvidence(entry.recovery_evidence)) {
        returnEvidence = structuredClone(entry.recovery_evidence);
      }
      if (failureCategory === 'termination') return result('termination_unconfirmed');
      const identity = { projectName, sessionId, requestId, requestIndex };
      if (!await hasBaseSnapshot(identity)) return result('snapshot_missing');
      if (!await isAtBaseSnapshot(identity)) return result('workspace_changed');
      if (activeSessions.has(key) || projectsBeingMutated.has(projectName.toLowerCase())) return result('busy');
      return result('ready');
    } catch { return result('unavailable'); }
  };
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
