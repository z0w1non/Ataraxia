import { createSessionWorkflowApplication } from '../application/session-workflow-application.js';
import { createKnowledgeNoteRetrievalApplication } from '../application/knowledge-note-retrieval-application.js';

// 検索結果の保存先も一時メモリへ分離する。元セッションの検索キャッシュは更新しない。
export function createTemporaryWorkspaceExecution({ dependencies, createWorkspaceExecution, getCatalog,
  source, getMessages, hashText, testRegex }) {
  let metadata = {};
  const knowledge = createKnowledgeNoteRetrievalApplication({
    getCatalog: () => getCatalog(source.project),
    getConversation: async () => ({ entries: getMessages().messages.map(message => ({
      kind: message.role === 'user' ? 'user_query' : 'assistant_report', body: message.content
    })) }),
    getSessionMetadata: async () => structuredClone(metadata),
    saveEvidence: async (_project, _session, evidence) => { metadata = structuredClone(evidence); },
    hashText, testRegex
  });
  return createWorkspaceExecution({ ...dependencies,
    getKnowledgeEvidence: source ? knowledge.getEvidenceForRole : undefined,
    getConversationEvidence: undefined
  });
}

// 通常のロール実行器を使い、一時セッションの保存先だけをメモリへ差し替える。
export function createTemporarySessionRunner({ source, store, getMessages, sessionStore, projectStore,
  agentProfileApplication, roleplayApplication, structuredStateApplication, workspaceExecution,
  sessionTaskRoleDefinitions, executeRole, maxWorkflowRoles, getMaxWorkflowRoles, createRequestId,
  createWorkflowRunId, now, monotonicNow, countTokens, validateModelParameters, commandSettings,
  hashText, resolveSystemPrompt, configurationSettingReferenceApplication } = {}) {
  const boundWorkspace = source ? Object.fromEntries(Object.entries(workspaceExecution ?? {}).map(([key, port]) => {
    if (typeof port !== 'function') throw new TypeError('Invalid workspace port.');
    if (['getAllowedCommands', 'commitStageResult'].includes(key)) return [key, port];
    return [key, input => port({ ...input, projectName: source.project, sessionId: source.session })];
  })) : {};
  const run = createSessionWorkflowApplication({
    sessionExecutionStore: store, sessionTaskRoleDefinitions, executeRole, maxWorkflowRoles, getMaxWorkflowRoles,
    createRequestId, createWorkflowRunId, now, monotonicNow, countTokens, validateModelParameters,
    commandSettings, hashText, resolveSystemPrompt, configurationSettingReferenceApplication,
    getConversationMessages: async () => getMessages().messages,
    getSessionNamingState: async () => ({ title_generated: true }),
    setGeneratedSessionTitle: async () => { throw new Error('Temporary sessions cannot rename stored sessions.'); },
    getSessionTitle: async () => source ? (await sessionStore.listSessions(source.project))
      .find(item => item.id === source.session)?.title ?? '' : '',
    getPromptComponents: async () => source ? [
      ...await projectStore.getPromptComponents(source.project),
      ...await sessionStore.getPromptComponents(source.project, source.session)
    ] : [],
    ...(source ? {
      getCommonPrompts: async () => {
        const [project, session] = await Promise.all([projectStore.getPromptVersionMetadata(source.project),
          sessionStore.getPromptVersionMetadata(source.project, source.session)]);
        return { project: session.project_common_prompt_snapshot ?? project.common_prompt ?? '', session: session.common_prompt ?? '' };
      },
      ...(agentProfileApplication ? { getAgentProfilePrompt: () => agentProfileApplication.promptForSession(source.project, source.session) } : {}),
      ...(roleplayApplication ? { getRoleplayPrompt: () => roleplayApplication.promptForSession(source.project, source.session) } : {}),
      ...(structuredStateApplication ? { getStructuredState: () => structuredStateApplication.forWorkflow(source.project, source.session) } : {})
    } : {}),
    ...boundWorkspace
  });
  return input => run({ ...input, mediaAttachments: [] });
}
