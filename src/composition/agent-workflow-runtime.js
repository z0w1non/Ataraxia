import { createSessionWorkflowApplication } from '../application/session-workflow-application.js';

const noopLogger = Object.freeze({ write() {} });

export function createAgentWorkflowRuntime({ sessionExecutionStore, sessionTaskRoleDefinitions, sessionStore, projectStore, conversationApplication,
  sessionModelParameterPresetApplication, agentProfileApplication, roleplayApplication, structuredStateApplication,
  configurationSettingReferenceApplication, executeRole, maxWorkflowRoles, getMaxWorkflowRoles,
  createRequestId, createWorkflowRunId, now = () => new Date(), monotonicNow, countTokens, validateModelParameters,
  commandSettings, hashText, resolveSystemPrompt, workspaceExecution = {}, logger = noopLogger, workflowLogger = logger, activeSessionRegistry, acquireSessionExecutionLock,
  onAgentProfilePrompt = () => undefined } = {}) {
  if (typeof sessionStore?.listSessions !== 'function'
      || typeof sessionStore?.getPromptComponents !== 'function'
      || typeof sessionStore?.getSessionNamingState !== 'function'
      || typeof sessionStore?.setGeneratedSessionTitle !== 'function'
      || typeof projectStore?.getPromptComponents !== 'function'
      || typeof logger?.write !== 'function' || typeof workflowLogger?.write !== 'function') {
    throw new TypeError('Agent workflow runtime requires Session, Project, and diagnostic adapters.');
  }
  if (sessionModelParameterPresetApplication !== undefined
      && typeof sessionModelParameterPresetApplication?.getSnapshot !== 'function') {
    throw new TypeError('Agent workflow runtime requires a valid Session preset application.');
  }
  if (agentProfileApplication !== undefined && typeof agentProfileApplication?.promptForSession !== 'function') {
    throw new TypeError('Agent workflow runtime requires a valid agent profile application.');
  }
  if (typeof onAgentProfilePrompt !== 'function') throw new TypeError('Agent workflow profile observer must be a function.');
  if (!workspaceExecution || typeof workspaceExecution !== 'object' || Array.isArray(workspaceExecution)) {
    throw new TypeError('Agent workflow runtime requires workspace execution dependencies.');
  }

  return createSessionWorkflowApplication({
    sessionExecutionStore,
    sessionTaskRoleDefinitions,
    ...(conversationApplication?.getConversation ? {
      getConversation: (...args) => conversationApplication.getConversation(...args),
    } : {}),
    ...(activeSessionRegistry === undefined ? {} : { activeSessionRegistry }),
    ...(acquireSessionExecutionLock === undefined ? {} : { acquireSessionExecutionLock }),
    ...(sessionModelParameterPresetApplication ? {
      getModelParameterPresetSelection: (projectName, sessionId) =>
        sessionModelParameterPresetApplication.getSnapshot(projectName, sessionId),
    } : {}),
    ...(validateModelParameters ? { validateModelParameters } : {}),
    getSessionTitle: async (projectName, sessionId) => (await sessionStore.listSessions(projectName))
      .find((session) => session.id === sessionId)?.title ?? '',
    getSessionNamingState: (...args) => sessionStore.getSessionNamingState(...args),
    setGeneratedSessionTitle: (...args) => sessionStore.setGeneratedSessionTitle(...args),
    getPromptComponents: async (projectName, sessionId) => [
      ...await projectStore.getPromptComponents(projectName),
      ...await sessionStore.getPromptComponents(projectName, sessionId),
    ],
    ...(typeof projectStore.getPromptVersionMetadata === 'function' && typeof sessionStore.getPromptVersionMetadata === 'function' ? {
      getCommonPrompts: async (projectName, sessionId) => {
        const [project, session] = await Promise.all([projectStore.getPromptVersionMetadata(projectName),
          sessionStore.getPromptVersionMetadata(projectName, sessionId)]);
        return { project: session.project_common_prompt_snapshot ?? project.common_prompt ?? '', session: session.common_prompt ?? '' };
      },
    } : {}),
    ...(agentProfileApplication ? {
      getAgentProfilePrompt: async (projectName, sessionId) => {
        const prompt = await agentProfileApplication.promptForSession(projectName, sessionId);
        onAgentProfilePrompt(prompt);
        return prompt;
      },
    } : {}),
    ...(roleplayApplication ? { getRoleplayPrompt: (...args) => roleplayApplication.promptForSession(...args) } : {}),
    ...(structuredStateApplication ? { getStructuredState: (...args) => structuredStateApplication.forWorkflow(...args) } : {}),
    ...(configurationSettingReferenceApplication ? { configurationSettingReferenceApplication } : {}),
    executeRole,
    maxWorkflowRoles,
    ...(getMaxWorkflowRoles ? { getMaxWorkflowRoles } : {}),
    createRequestId,
    createWorkflowRunId,
    writeDiagnostic: (event, details) => workflowLogger.write(event, { process_id: process.pid, ...details }),
    now,
    monotonicNow,
    ...(countTokens ? { countTokens } : {}),
    commandSettings,
    hashText,
    resolveSystemPrompt,
    ...workspaceExecution,
  });
}
