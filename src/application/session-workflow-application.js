import { createWorkflowExecutionApplication } from './workflow-execution-application.js';
import { createTaskCommandApprovals, getTaskApprovedCommandIds } from '../domain/command-policy.js';
import { createPromptMacroContext } from '../domain/prompt-macros.js';
import { applySessionModelParameterPreset } from '../domain/session-model-parameter-preset.js';
import { enterReporterContinuation } from '../domain/reporter-continuation.js';

export function createSessionWorkflowApplication({ sessionExecutionStore, ...workflowDependencies } = {}) {
  if (typeof sessionExecutionStore?.getExecutionData !== 'function'
      || typeof sessionExecutionStore?.saveExecutionData !== 'function') {
    throw new TypeError('Session workflow application requires a session execution store.');
  }
  if (typeof workflowDependencies.executeRole !== 'function') {
    throw new TypeError('Session workflow application requires an executeRole port.');
  }
  if (!Number.isSafeInteger(workflowDependencies.maxWorkflowRoles) || workflowDependencies.maxWorkflowRoles < 1) {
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
  const activeSessions = new Set();
  if (workflowDependencies.getPromptComponents !== undefined
      && typeof workflowDependencies.getPromptComponents !== 'function') {
    throw new TypeError('Session workflow prompt component port must be a function.');
  }
  if (workflowDependencies.getAgentProfilePrompt !== undefined
      && typeof workflowDependencies.getAgentProfilePrompt !== 'function') {
    throw new TypeError('Session workflow agent profile prompt port must be a function.');
  }
  if (workflowDependencies.getSessionTitle !== undefined
      && typeof workflowDependencies.getSessionTitle !== 'function') {
    throw new TypeError('Session workflow title port must be a function.');
  }

  const runSessionWorkflow = async function runSessionWorkflow({ projectName, sessionId, request, config = {}, referenceAttachments,
    resume = false, maxSteps, continueReporter = false, onPromptInspectionEvent } = {}) {
    if (typeof projectName !== 'string' || !projectName.trim()
        || typeof sessionId !== 'string' || !sessionId.trim()) {
      throw new TypeError('Session workflow requires a project and session identity.');
    }
    if (typeof resume !== 'boolean') throw new TypeError('Session workflow resume flag must be boolean.');
    if (typeof continueReporter !== 'boolean') throw new TypeError('Reporter continuation flag must be boolean.');
    if (onPromptInspectionEvent !== undefined && typeof onPromptInspectionEvent !== 'function') {
      throw new TypeError('Prompt inspection observer must be a function.');
    }
    const key = `${projectName.toLowerCase()}\0${sessionId}`;
    if (activeSessions.has(key)) {
      throw Object.assign(new Error('A workflow is already running for this session.'), { code: 'WORKFLOW_ALREADY_RUNNING' });
    }
    activeSessions.add(key);
    try {
      const current = await sessionExecutionStore.getExecutionData(projectName, sessionId);
      const executionConfig = structuredClone(config);
      if (workflowDependencies.getModelParameterPresetSelection) {
        const selection = await workflowDependencies.getModelParameterPresetSelection(projectName, sessionId);
        if (selection) Object.assign(executionConfig, applySessionModelParameterPreset(executionConfig, selection,
          { validateParameters: workflowDependencies.validateModelParameters }));
      }
      const sessionTitle = workflowDependencies.getSessionTitle
        ? await workflowDependencies.getSessionTitle(projectName, sessionId) : '';
      if (typeof sessionTitle !== 'string') throw new TypeError('Session workflow title port returned invalid data.');
      executionConfig.prompt_macro_context = createPromptMacroContext({ project: projectName, session: sessionTitle,
        request, now: workflowDependencies.now() });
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
      let task = structuredClone(current.task);
      let state = structuredClone(current.state);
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
        },
      });
      return await execute({
        projectName,
        sessionId,
        task,
        state,
        request,
        config: executionConfig,
        ...(resume ? { resume: true } : {}),
        ...(continueReporter ? { continueReporter: true } : {}),
        ...(onPromptInspectionEvent ? { onPromptInspectionEvent } : {}),
        ...(maxSteps === undefined ? {} : { maxSteps }),
        ...(workflowDependencies.createWorkflowRunId ? { workflowRunId: workflowDependencies.createWorkflowRunId() } : {}),
        ...(referenceAttachments === undefined ? {} : { referenceAttachments: structuredClone(referenceAttachments) }),
      });
    } finally {
      activeSessions.delete(key);
    }
  };

  runSessionWorkflow.getCommandApprovals = async ({ projectName, sessionId } = {}) => {
    const current = await sessionExecutionStore.getExecutionData(projectName, sessionId);
    const policy = workflowDependencies.commandSettings?.allowed_commands ?? [];
    let approvedIds = [];
    let approvalStale = false;
    try { approvedIds = getTaskApprovedCommandIds({ allowed_commands: policy }, current.task); }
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
      return true;
    } catch (error) {
      if (error?.code === 'REPORTER_CONTINUATION_UNAVAILABLE') return false;
      throw error;
    }
  };

  return Object.freeze(runSessionWorkflow);
}
