import { createWorkflowExecutionApplication } from './workflow-execution-application.js';
import { createTaskCommandApprovals, getTaskApprovedCommandIds } from '../domain/command-policy.js';
import { createPromptMacroContext } from '../domain/prompt-macros.js';
import { applySessionModelParameterPreset } from '../domain/session-model-parameter-preset.js';
import { enterReporterContinuation, isReporterContinuationCurrent } from '../domain/reporter-continuation.js';
import { getConversationContextMessages } from '../domain/conversation-context.js';
import { createWorkflowRequestBudget } from '../domain/workflow-request-budget.js';
import { summarizeWorkflowRecoveryEvidence } from '../domain/workflow-recovery-evidence.js';

export function createSessionWorkflowApplication({ sessionExecutionStore, activeSessionRegistry = new Set(), ...workflowDependencies } = {}) {
  if (typeof sessionExecutionStore?.getExecutionData !== 'function'
      || typeof sessionExecutionStore?.saveExecutionData !== 'function') {
    throw new TypeError('Session workflow application requires a session execution store.');
  }
  if (typeof workflowDependencies.executeRole !== 'function') {
    throw new TypeError('Session workflow application requires an executeRole port.');
  }
  if (!(activeSessionRegistry instanceof Set)) throw new TypeError('Session workflow application requires a shared active-session registry.');
  if ((workflowDependencies.getMaxWorkflowRoles !== undefined
      && typeof workflowDependencies.getMaxWorkflowRoles !== 'function')
      || (workflowDependencies.getMaxWorkflowRoles === undefined
        && (!Number.isSafeInteger(workflowDependencies.maxWorkflowRoles) || workflowDependencies.maxWorkflowRoles < 1))) {
    throw new RangeError('Session workflow application requires a positive maximum role count.');
  }
  if (typeof workflowDependencies.createRequestId !== 'function') {
    throw new TypeError('Session workflow application requires a request ID provider.');
  }
  if (typeof workflowDependencies.now !== 'function') {
    throw new TypeError('Session workflow application requires a clock.');
  }
  if (workflowDependencies.createWorkflowRunId !== undefined
      && typeof workflowDependencies.createWorkflowRunId !== 'function') {
    throw new TypeError('Session workflow run ID provider must be a function.');
  }
  if (workflowDependencies.acquireSessionExecutionLock !== undefined
      && typeof workflowDependencies.acquireSessionExecutionLock !== 'function') {
    throw new TypeError('Session execution lock port must be a function.');
  }
  const activeSessions = activeSessionRegistry;
  if (workflowDependencies.getCommonPrompts !== undefined && typeof workflowDependencies.getCommonPrompts !== 'function') {
    throw new TypeError('Session workflow common prompt port is invalid.');
  }
  if (workflowDependencies.getPromptComponents !== undefined
      && typeof workflowDependencies.getPromptComponents !== 'function') {
    throw new TypeError('Session workflow prompt component port must be a function.');
  }
  if (workflowDependencies.getAgentProfilePrompt !== undefined
      && typeof workflowDependencies.getAgentProfilePrompt !== 'function') {
    throw new TypeError('Session workflow agent profile prompt port must be a function.');
  }
  if (workflowDependencies.configurationSettingReferenceApplication !== undefined
      && typeof workflowDependencies.configurationSettingReferenceApplication?.search !== 'function') {
    throw new TypeError('Session workflow setting reference application is invalid.');
  }
  if (workflowDependencies.getSessionTitle !== undefined
      && typeof workflowDependencies.getSessionTitle !== 'function') {
    throw new TypeError('Session workflow title port must be a function.');
  }
  if (workflowDependencies.getSessionNamingState !== undefined
      && typeof workflowDependencies.getSessionNamingState !== 'function'
      || workflowDependencies.setGeneratedSessionTitle !== undefined
      && typeof workflowDependencies.setGeneratedSessionTitle !== 'function'
      || (workflowDependencies.getSessionNamingState === undefined)
        !== (workflowDependencies.setGeneratedSessionTitle === undefined)) {
    throw new TypeError('Session workflow naming state requires paired read and write ports.');
  }

  const runSessionWorkflow = async function runSessionWorkflow({ projectName, sessionId, request, config = {}, referenceAttachments, permissionRequestId,
    mediaAttachments, resume = false, maxSteps, continueReporter = false, clarification, clarificationResponse,
    onPromptInspectionEvent, onWorkflowProgress, signal } = {}, executionLockHeld = false, goalBudget) {
    if (typeof projectName !== 'string' || !projectName.trim()
        || typeof sessionId !== 'string' || !sessionId.trim()) {
      throw new TypeError('Session workflow requires a project and session identity.');
    }
    if (typeof resume !== 'boolean') throw new TypeError('Session workflow resume flag must be boolean.');
    if (signal !== undefined && !(signal instanceof AbortSignal)) throw new TypeError('Workflow signal must be an AbortSignal.');
    signal?.throwIfAborted();
    if (typeof continueReporter !== 'boolean') throw new TypeError('Reporter continuation flag must be boolean.');
    if (onPromptInspectionEvent !== undefined && typeof onPromptInspectionEvent !== 'function') {
      throw new TypeError('Prompt inspection observer must be a function.');
    }
    if (onWorkflowProgress !== undefined && typeof onWorkflowProgress !== 'function') {
      throw new TypeError('Workflow progress observer must be a function.');
    }
    const key = `${projectName.toLowerCase()}\0${sessionId}`;
    if (activeSessions.has(key)) {
      throw Object.assign(new Error('A workflow is already running for this session.'), { code: 'WORKFLOW_ALREADY_RUNNING' });
    }
    activeSessions.add(key);
    let releaseSessionExecutionLock;
    try {
      if (workflowDependencies.acquireSessionExecutionLock && !executionLockHeld) {
        releaseSessionExecutionLock = await workflowDependencies.acquireSessionExecutionLock({ projectName, sessionId });
        if (typeof releaseSessionExecutionLock !== 'function') {
          throw new TypeError('Session execution lock port must return a release function.');
        }
      }
      const current = await sessionExecutionStore.getExecutionData(projectName, sessionId);
      if (!Array.isArray(current.task?.workflow?.stages)
          || !current.task.workflow.stages.some(stage => stage.id === 'Core' && stage.role === 'core')
          || !current.task.roles?.some(role => role.id === 'core')) {
        throw Object.assign(new TypeError('Session task requires the current Core workflow contract.'), { code: 'SESSION_TASK_INVALID' });
      }
      if (continueReporter && workflowDependencies.getConversation
          && !isReporterContinuationCurrent(await workflowDependencies.getConversation(projectName, sessionId), current.state, { pendingRequest: request })) {
        throw Object.assign(new Error('The latest answer no longer matches the workflow.'), { code: 'REPORTER_CONTINUATION_UNAVAILABLE' });
      }
      const conversationMessages = workflowDependencies.getConversationMessages
        ? await workflowDependencies.getConversationMessages(projectName, sessionId)
        : workflowDependencies.getConversation
          ? getConversationContextMessages(await workflowDependencies.getConversation(projectName, sessionId), current.state) : [];
      const executionConfig = structuredClone(config);
      if (workflowDependencies.configurationSettingReferenceApplication && typeof request === 'string' && request.trim()) {
        const settingReferences = await workflowDependencies.configurationSettingReferenceApplication.search(request);
        if (!Array.isArray(settingReferences) || settingReferences.length > 20) {
          throw new TypeError('Configuration setting reference application returned invalid data.');
        }
        if (settingReferences.length) executionConfig.configuration_setting_references = structuredClone(settingReferences);
      }
      if (workflowDependencies.getModelParameterPresetSelection) {
        const selection = await workflowDependencies.getModelParameterPresetSelection(projectName, sessionId);
        if (selection) Object.assign(executionConfig, applySessionModelParameterPreset(executionConfig, selection,
          { validateParameters: workflowDependencies.validateModelParameters }));
      }
      if (goalBudget !== undefined) {
        if (!goalBudget?.config?.workflow_budget || !goalBudget.initialBudgetUsage
            || Object.entries(goalBudget.config).some(([key, value]) => JSON.stringify(executionConfig[key]) !== JSON.stringify(value))) {
          throw Object.assign(new Error('Goal workflow model configuration has changed.'), { code: 'GOAL_WORKFLOW_BUDGET_STALE' });
        }
        // Validate persisted usage against the same limits before any model call.
        createWorkflowRequestBudget(executionConfig.workflow_budget, workflowDependencies.monotonicNow, goalBudget.initialBudgetUsage);
      }
      let task = structuredClone(current.task);
      let state = structuredClone(current.state);
      let namingBudget;
      if (config.core_workflow_enabled !== false && !resume && !continueReporter && clarification === undefined
          && typeof request === 'string' && request.trim()
          && workflowDependencies.getSessionNamingState) {
        const namingState = await workflowDependencies.getSessionNamingState(projectName, sessionId);
        if (namingState === null || typeof namingState !== 'object' || Array.isArray(namingState)
            || typeof namingState.title_generated !== 'boolean') {
          throw new TypeError('Session naming state port returned invalid data.');
        }
        const namer = task.roles.find((role) => role.id === 'session_namer');
        if (!namingState.title_generated && namer) {
          namingBudget = createWorkflowRequestBudget(executionConfig.workflow_budget, workflowDependencies.monotonicNow, goalBudget?.initialBudgetUsage);
          let named, namingSkipped = false;
          try {
            named = await workflowDependencies.executeRole({ role: structuredClone(namer),
              availableRoles: structuredClone(task.roles), input: { first_prompt: request },
              config: structuredClone(executionConfig), ...(namingBudget ? { modelBudget: namingBudget } : {}),
              ...(signal ? { signal } : {}) });
          } catch (error) {
            signal?.throwIfAborted();
            // 題名は補助情報。表示言語の不一致では依頼本体を中断しない。
            if (error?.code !== 'ROLE_OUTPUT_LANGUAGE_MISMATCH') throw error;
            namingSkipped = true;
          }
          signal?.throwIfAborted();
          if (!namingSkipped) {
            const saved = await workflowDependencies.setGeneratedSessionTitle(projectName, sessionId, named?.title);
            if (saved !== true) throw Object.assign(new Error('Generated Session title could not be committed.'), {
              code: 'SESSION_TITLE_COMMIT_REJECTED',
            });
          }
        }
      }
      const sessionTitle = workflowDependencies.getSessionTitle
        ? await workflowDependencies.getSessionTitle(projectName, sessionId) : '';
      if (typeof sessionTitle !== 'string') throw new TypeError('Session workflow title port returned invalid data.');
      executionConfig.prompt_macro_context = createPromptMacroContext({ project: projectName, session: sessionTitle,
        request, now: workflowDependencies.now() });
      if (workflowDependencies.getCommonPrompts) {
        const prompts = await workflowDependencies.getCommonPrompts(projectName, sessionId);
        if (typeof prompts?.project !== 'string' || typeof prompts?.session !== 'string') {
          throw new TypeError('Session workflow common prompts are invalid.');
        }
        executionConfig.project_common_prompt = prompts.project;
        executionConfig.session_common_prompt = prompts.session;
      }
      if (workflowDependencies.getPromptComponents) {
        const promptComponents = await workflowDependencies.getPromptComponents(projectName, sessionId);
        if (!Array.isArray(promptComponents)) throw new TypeError('Session workflow prompt component port returned invalid data.');
        executionConfig.prompt_components = structuredClone(promptComponents);
      }
      if (workflowDependencies.getAgentProfilePrompt) {
        const profilePrompt = await workflowDependencies.getAgentProfilePrompt(projectName, sessionId);
        if (profilePrompt !== null && profilePrompt !== undefined && typeof profilePrompt !== 'string') {
          throw new TypeError('Session workflow agent profile prompt port returned invalid data.');
        }
        if (profilePrompt) executionConfig.agent_profile_prompt = profilePrompt;
      }
      if (workflowDependencies.getRoleplayPrompt) {
        const roleplay = await workflowDependencies.getRoleplayPrompt(projectName, sessionId);
        if (roleplay) executionConfig.roleplay = structuredClone(roleplay);
      }
      if (workflowDependencies.getStructuredState) {
        const snapshot = await workflowDependencies.getStructuredState(projectName, sessionId);
        if (snapshot?.definitions?.length) executionConfig.structured_state = structuredClone(snapshot);
      }
      async function persist() {
        return sessionExecutionStore.saveExecutionData(projectName, sessionId, {
          task: structuredClone(task),
          state: structuredClone(state),
        });
      }
      const execute = createWorkflowExecutionApplication({
        ...workflowDependencies,
        saveTask: async (updatedTask) => {
          task = structuredClone(updatedTask);
          await persist();
        },
        saveState: async (updatedState) => {
          state = structuredClone(updatedState);
          await persist();
          savedDuringExecution = true;
        },
      });
      const historyStart = resume ? (state.core_replan_history_start ?? 0) : (state.history?.length ?? 0);
      let savedDuringExecution = false;
      try { return await execute({
        projectName,
        sessionId,
        task,
        state,
        request,
        ...(permissionRequestId ? { permissionRequestId } : {}),
        config: executionConfig,
        ...(namingBudget ? { initialBudgetUsage: namingBudget.snapshot() }
          : goalBudget ? { initialBudgetUsage: structuredClone(goalBudget.initialBudgetUsage) } : {}),
        ...(resume ? { resume: true } : {}),
        ...(clarification === undefined ? {} : { clarification: structuredClone(clarification) }),
        ...(clarificationResponse === undefined ? {} : { clarificationResponse: structuredClone(clarificationResponse) }),
        ...(continueReporter ? { continueReporter: true } : {}),
        ...(onPromptInspectionEvent ? { onPromptInspectionEvent } : {}),
        ...(onWorkflowProgress ? { onWorkflowProgress } : {}),
        conversationMessages,
        ...(signal ? { signal } : {}),
        ...(maxSteps === undefined ? {} : { maxSteps }),
        ...(workflowDependencies.createWorkflowRunId ? { workflowRunId: workflowDependencies.createWorkflowRunId() } : {}),
        ...(referenceAttachments === undefined ? {} : { referenceAttachments: structuredClone(referenceAttachments) }),
        ...(mediaAttachments === undefined ? {} : { mediaAttachments: structuredClone(mediaAttachments) }),
      }); } catch (error) {
        if (savedDuringExecution && error instanceof Error && Object.isExtensible(error)) {
          const evidence = summarizeWorkflowRecoveryEvidence(state.history?.slice(historyStart));
          const approvalId = error.code === 'COMMAND_NOT_APPROVED' ? error.commandApprovalRequired : null;
          error.recoveryEvidence = evidence && typeof approvalId === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(approvalId)
            ? { ...evidence, approval_command_id: approvalId,
              ...(error.changeReview ? { change_review: structuredClone(error.changeReview) } : {}) } : evidence;
        }
        throw error;
      }
    } finally {
      try {
        if (releaseSessionExecutionLock) await releaseSessionExecutionLock();
      } finally { activeSessions.delete(key); }
    }
  };

  runSessionWorkflow.withExecutionLockHeld = (input) => runSessionWorkflow(input, true);
  // Trusted goal continuation only. Ordinary workflow input cannot supply a handoff.
  runSessionWorkflow.withGoalBudget = (input, handoff) => {
    if (!handoff) throw new TypeError('Goal workflow budget handoff is required.');
    return runSessionWorkflow(input, false, structuredClone(handoff));
  };
  runSessionWorkflow.withGoalBudgetWithExecutionLockHeld = (input, handoff) => {
    if (!handoff) throw new TypeError('Goal workflow budget handoff is required.');
    return runSessionWorkflow(input, true, structuredClone(handoff));
  };

  runSessionWorkflow.getCommandApprovals = async ({ projectName, sessionId } = {}) => {
    const current = await sessionExecutionStore.getExecutionData(projectName, sessionId);
    const policy = workflowDependencies.commandSettings?.allowed_commands ?? [];
    let approvedIds = [];
    let approvalStale = false;
    try { approvedIds = getTaskApprovedCommandIds({ allowed_commands: policy }, current.task, workflowDependencies.hashText); }
    catch (error) {
      if (!['COMMAND_APPROVAL_STALE', 'COMMAND_APPROVAL_INVALID'].includes(error?.code)) throw error;
      approvalStale = true;
    }
    return { commands: structuredClone(policy), approved_ids: approvedIds, approval_stale: approvalStale };
  };

  runSessionWorkflow.updateCommandApprovals = async ({ projectName, sessionId, commandIds } = {}) => {
    const key = `${String(projectName).toLowerCase()}\0${sessionId}`;
    if (activeSessions.has(key)) throw Object.assign(new Error('Command approvals cannot change during a workflow.'), { code: 'WORKFLOW_ALREADY_RUNNING' });
    activeSessions.add(key);
    try {
      const current = await sessionExecutionStore.getExecutionData(projectName, sessionId);
      const updatedTask = await createTaskCommandApprovals({
        settings: { allowed_commands: workflowDependencies.commandSettings?.allowed_commands ?? [] },
        task: current.task,
        commandIds,
        hashText: workflowDependencies.hashText,
        saveTask: (task) => sessionExecutionStore.saveExecutionData(projectName, sessionId, {
          task,
          state: structuredClone(current.state),
        }),
      });
      return { approved_ids: [...updatedTask.approved_command_ids] };
    } finally { activeSessions.delete(key); }
  };
  runSessionWorkflow.canContinueReporter = async ({ projectName, sessionId } = {}) => {
    try {
      const current = await sessionExecutionStore.getExecutionData(projectName, sessionId);
      enterReporterContinuation(current.task, current.state);
      if (workflowDependencies.getConversation
          && !isReporterContinuationCurrent(await workflowDependencies.getConversation(projectName, sessionId), current.state)) return false;
      return true;
    } catch (error) {
      if (error?.code === 'REPORTER_CONTINUATION_UNAVAILABLE') return false;
      throw error;
    }
  };

  return Object.freeze(runSessionWorkflow);
}
