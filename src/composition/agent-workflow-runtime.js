import { createSessionWorkflowApplication } from '../application/session-workflow-application.js';

const noopLogger = Object.freeze({ write() {} });

export function createAgentWorkflowRuntime({ sessionExecutionStore, sessionStore, projectStore,
  sessionModelParameterPresetApplication, agentProfileApplication, executeRole, maxWorkflowRoles,
  createRequestId, createWorkflowRunId, now = () => new Date(), countTokens, validateModelParameters,
  commandSettings, workspaceExecution = {}, logger = noopLogger, onAgentProfilePrompt = () => undefined } = {}) {
  if (typeof sessionStore?.listSessions !== 'function'
      || typeof sessionStore?.getPromptComponents !== 'function'
      || typeof projectStore?.getPromptComponents !== 'function'
      || typeof logger?.write !== 'function') {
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
    ...(sessionModelParameterPresetApplication ? {
      getModelParameterPresetSelection: (projectName, sessionId) =>
        sessionModelParameterPresetApplication.getSnapshot(projectName, sessionId),
    } : {}),
    ...(validateModelParameters ? { validateModelParameters } : {}),
    getSessionTitle: async (projectName, sessionId) => (await sessionStore.listSessions(projectName))
      .find((session) => session.id === sessionId)?.title ?? '',
    getPromptComponents: async (projectName, sessionId) => [
      ...await projectStore.getPromptComponents(projectName),
      ...await sessionStore.getPromptComponents(projectName, sessionId),
    ],
    ...(agentProfileApplication ? {
      getAgentProfilePrompt: async (projectName, sessionId) => {
        const prompt = await agentProfileApplication.promptForSession(projectName, sessionId);
        onAgentProfilePrompt(prompt);
        return prompt;
      },
    } : {}),
    executeRole,
    maxWorkflowRoles,
    createRequestId,
    createWorkflowRunId,
    writeDiagnostic: (event, details) => logger.write(event, { process_id: process.pid, ...details }),
    now,
    ...(countTokens ? { countTokens } : {}),
    commandSettings,
    ...workspaceExecution,
  });
}
