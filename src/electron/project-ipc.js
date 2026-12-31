import { randomUUID } from 'node:crypto';
import { createWorkflowFailureReport } from '../application/workflow-failure-report.js';
import { readConversationMediaPreview } from '../application/conversation-media-preview.js';
import { extractMarkdownCodeBlocks } from '../domain/markdown-code-copy.js';
import { createPromptInspectionCapture, formatPromptInspection } from '../domain/prompt-inspection.js';

const listChannel = 'ataraxia:projects:list';
const createChannel = 'ataraxia:projects:create';
const renameChannel = 'ataraxia:projects:rename';
const deleteChannel = 'ataraxia:projects:delete';
const getSettingsChannel = 'ataraxia:projects:get-settings';
const getGlobalCoreWorkflowChannel = 'ataraxia:ui:core-workflow:get';
const setGlobalCoreWorkflowChannel = 'ataraxia:ui:core-workflow:set';
const listSessionsChannel = 'ataraxia:sessions:list';
const getSessionBranchNavigationChannel = 'ataraxia:sessions:branch-navigation';
const searchSessionsChannel = 'ataraxia:sessions:search';
const searchRelatedConversationChannel = 'ataraxia:conversation:search-related';
const cancelRelatedConversationSearchChannel = 'ataraxia:conversation:cancel-search-related';
const getSessionSummaryChannel = 'ataraxia:sessions:summary:get';
const saveSessionSummaryChannel = 'ataraxia:sessions:summary:save';
const generateSessionSummaryChannel = 'ataraxia:sessions:summary:generate';
const cancelSessionSummaryChannel = 'ataraxia:sessions:summary:cancel';
const restoreSessionSummaryChannel = 'ataraxia:sessions:summary:restore-previous';
const recentSessionsChannel = 'ataraxia:sessions:recent';
const createSessionChannel = 'ataraxia:sessions:create';
const renameSessionChannel = 'ataraxia:sessions:rename';
const deleteSessionChannel = 'ataraxia:sessions:delete';
const branchSessionChannel = 'ataraxia:sessions:branch';
const setSessionTagsChannel = 'ataraxia:sessions:set-tags';
const setSessionStatusChannel = 'ataraxia:sessions:set-status';
const setSessionPriorityChannel = 'ataraxia:sessions:set-priority';
const setSessionPinnedChannel = 'ataraxia:sessions:set-pinned';
const setSessionArchivedChannel = 'ataraxia:sessions:set-archived';
const setSessionUnreadChannel = 'ataraxia:sessions:set-unread';
const getConversationChannel = 'ataraxia:conversation:get';
const countConversationBodyTokensChannel = 'ataraxia:conversation:count-body-tokens';
const canContinueReporterChannel = 'ataraxia:conversation:can-continue-reporter';
const recoveryAvailabilityChannel = 'ataraxia:conversation:recovery-availability';
const listSessionCheckpointsChannel = 'ataraxia:sessions:checkpoints:list';
const createSessionCheckpointChannel = 'ataraxia:sessions:checkpoints:create';
const restoreSessionCheckpointChannel = 'ataraxia:sessions:checkpoints:restore';
const deleteSessionCheckpointChannel = 'ataraxia:sessions:checkpoints:delete';
const getSessionSnapshotStorageChannel = 'ataraxia:sessions:snapshots:storage';
const cleanupSessionSnapshotOrphansChannel = 'ataraxia:sessions:snapshots:cleanup-orphans';
const exportConversationClipboardChannel = 'ataraxia:conversation:export-to-clipboard';
const copyConversationCodeBlocksChannel = 'ataraxia:conversation:copy-code-blocks';
const copyStatusChannel = 'ataraxia:ui:copy-status';
const saveConversationFileChannel = 'ataraxia:conversation:save-to-file';
const importConversationChannel = 'ataraxia:conversation:import';
const completeConversationImportChannel = 'ataraxia:conversation:complete-import';
const cancelConversationImportChannel = 'ataraxia:conversation:cancel-import';
const addConversationRequestChannel = 'ataraxia:conversation:add-request';
const favoriteConversationCandidateChannel = 'ataraxia:conversation:set-candidate-favorite';
const setConversationEntryVisibilityChannel = 'ataraxia:conversation:set-entry-visibility';
const setConversationUserQueryChannel = 'ataraxia:conversation:set-user-query';
const changeConversationEntryChannel = 'ataraxia:conversation:change-entry';
const selectConversationCandidateChannel = 'ataraxia:conversation:select-candidate';
const listWorkspaceArtifactsChannel = 'ataraxia:conversation:workspace-artifacts';
const readWorkspaceArtifactChannel = 'ataraxia:conversation:read-workspace-artifact';
const accessWorkspaceArtifactChannel = 'ataraxia:conversation:access-workspace-artifact';
const compareConversationModelsChannel = 'ataraxia:conversation:compare-models';
const cancelConversationModelComparisonChannel = 'ataraxia:conversation:cancel-model-comparison';
const translateConversationMessageChannel = 'ataraxia:conversation:translate-message';
const cancelConversationTranslationChannel = 'ataraxia:conversation:cancel-translation';
const suggestPromptAutocompleteChannel = 'ataraxia:conversation:suggest-prompt-autocomplete';
const cancelPromptAutocompleteChannel = 'ataraxia:conversation:cancel-prompt-autocomplete';
const suggestFollowUpChannel = 'ataraxia:conversation:suggest-follow-ups';
const cancelFollowUpChannel = 'ataraxia:conversation:cancel-follow-ups';
const temporaryChatTurnChannel = 'ataraxia:temporary-chat:turn';
const cancelTemporaryChatChannel = 'ataraxia:temporary-chat:cancel';
const runConversationWorkflowChannel = 'ataraxia:conversation:run-workflow';
const stopConversationWorkflowChannel = 'ataraxia:conversation:stop-workflow';
const pickWorkspaceReferenceChannel = 'ataraxia:workspace-references:pick';
const pickConversationAttachmentsChannel = 'ataraxia:conversation:pick-attachments';
const getCommandApprovalsChannel = 'ataraxia:sessions:get-command-approvals';
const updateCommandApprovalsChannel = 'ataraxia:sessions:update-command-approvals';
const getCommandPolicyChannel = 'ataraxia:commands:get-policy';
const updateCommandPolicyChannel = 'ataraxia:commands:update-policy';
const getModelSettingsChannel = 'ataraxia:models:get-settings';
const updateModelSettingsChannel = 'ataraxia:models:update-settings';
const createModelProfileChannel = 'ataraxia:models:create-profile';
const resetModelProfilesChannel = 'ataraxia:models:reset-profiles';
const updateModelProfileChannel = 'ataraxia:models:update-profile';
const deleteModelProfileChannel = 'ataraxia:models:delete-profile';
const testModelConnectionChannel = 'ataraxia:models:test-connection';
const modelAvailabilityChannel = 'ataraxia:models:availability';
const getModelParameterPresetsChannel = 'ataraxia:models:get-parameter-presets';
const getSessionModelParameterPresetChannel = 'ataraxia:models:get-session-parameter-preset';
const setSessionModelParameterPresetChannel = 'ataraxia:models:set-session-parameter-preset';
const selectModelParameterPresetChannel = 'ataraxia:models:select-parameter-preset';
const createModelParameterPresetChannel = 'ataraxia:models:create-parameter-preset';
const saveModelParameterPresetChannel = 'ataraxia:models:save-parameter-preset';
const renameModelParameterPresetChannel = 'ataraxia:models:rename-parameter-preset';
const deleteModelParameterPresetChannel = 'ataraxia:models:delete-parameter-preset';
const previewModelParameterPresetImportChannel = 'ataraxia:models:preview-parameter-preset-import';
const saveModelParameterPresetImportChannel = 'ataraxia:models:save-parameter-preset-import';
const cancelModelParameterPresetImportChannel = 'ataraxia:models:cancel-parameter-preset-import';
const getGuiThemeChannel = 'ataraxia:gui-theme:get';
const getUiLocaleChannel = 'ataraxia:ui:get-locale';
const setGuiThemeChannel = 'ataraxia:gui-theme:set';
const getGuiDisplayChannel = 'ataraxia:gui-display:get';
const setGuiDisplayChannel = 'ataraxia:gui-display:set';
const getApplicationConfigChannel = 'ataraxia:application-config:get';
const getApplicationConfigDefaultChannel = 'ataraxia:application-config:get-default';
const searchApplicationConfigReferencesChannel = 'ataraxia:application-config:search-references';
const setApplicationConfigChannel = 'ataraxia:application-config:set';
const openDataDirectoryChannel = 'ataraxia:application-config:open-data-directory';
const resetApplicationConfigChannel = 'ataraxia:application-config:reset';
const resetBackendExecutionChannel = 'ataraxia:application-config:reset-backend-execution';
const getQuickRequestsChannel = 'ataraxia:quick-requests:get';
const getResponseRefinementsChannel = 'ataraxia:response-refinements:get';
const setResponseRefinementsChannel = 'ataraxia:response-refinements:set';
const setQuickRequestsChannel = 'ataraxia:quick-requests:set';
const previewQuickRequestImportChannel = 'ataraxia:quick-requests:preview-import';
const getQuickRequestVariablesChannel = 'ataraxia:quick-requests:get-variables';
const expandQuickRequestChannel = 'ataraxia:quick-requests:expand';
const previewResponseRefinementChannel = 'ataraxia:conversation:refinement-preview';
const acceptResponseRefinementChannel = 'ataraxia:conversation:refinement-accept';
const cancelResponseRefinementChannel = 'ataraxia:conversation:refinement-cancel';
const previewPromptPresetImportChannel = 'ataraxia:prompt-components:preview-import';
const preparePromptComponentEditChannel = 'ataraxia:prompt-components:prepare-edit';
const savePromptPresetImportChannel = 'ataraxia:prompt-components:save-import';
const listPromptVersionsChannel = 'ataraxia:prompt-versions:list';
const savePromptVersionChannel = 'ataraxia:prompt-versions:save';
const importPromptVersionChannel = 'ataraxia:prompt-versions:import';
const restorePromptVersionChannel = 'ataraxia:prompt-versions:restore';
const getCommonPromptChannel = 'ataraxia:common-prompt:get';
const setCommonPromptChannel = 'ataraxia:common-prompt:set';
const previewMstyImportChannel = 'ataraxia:msty-prompts:preview-import';
const saveMstyImportChannel = 'ataraxia:msty-prompts:save-import';
const prepareKnowledgeNoteEditChannel = 'ataraxia:knowledge-notes:prepare-edit';
const previewKnowledgeNoteImportChannel = 'ataraxia:knowledge-notes:preview-import';
const saveKnowledgeNoteImportChannel = 'ataraxia:knowledge-notes:save-import';
const previewPersonalMemoryChannel = 'ataraxia:personal-memories:preview';
const savePersonalMemoryChannel = 'ataraxia:personal-memories:save';
const searchPersonalMemoryChannel = 'ataraxia:personal-memories:search';
const formatPersonalMemoryChannel = 'ataraxia:personal-memories:format-insertion';
const listAgentProfilesChannel = 'ataraxia:agent-profiles:list';
const setAgentProfileDefaultChannel = 'ataraxia:agent-profiles:set-default';
const setSessionAgentProfileChannel = 'ataraxia:agent-profiles:set-session';
const setProjectAgentProfileChannel = 'ataraxia:agent-profiles:set-project';
const resolveAgentProfileChannel = 'ataraxia:agent-profiles:resolve';
const previewAgentProfileCatalogChannel = 'ataraxia:agent-profiles:preview';
const saveAgentProfileCatalogChannel = 'ataraxia:agent-profiles:save';
const getSessionAgentProfileSelectionChannel = 'ataraxia:agent-profiles:get-session-selection';
const previewSillyTavernProfileChannel = 'ataraxia:agent-profiles:preview-sillytavern';
const previewOpenWebUiSkillsChannel = 'ataraxia:agent-profiles:preview-openwebui';
const listMcpServersChannel = 'ataraxia:mcp:list-servers';
const updateMcpServersChannel = 'ataraxia:mcp:update-servers';
const discoverMcpToolsChannel = 'ataraxia:mcp:discover-tools';
const callMcpToolChannel = 'ataraxia:mcp:call-tool';
const cancelMcpToolCallChannel = 'ataraxia:mcp:cancel-tool-call';
const discoverMcpResourcesChannel = 'ataraxia:mcp:discover-resources';
const readMcpResourceChannel = 'ataraxia:mcp:read-resource';
const discoverMcpPromptsChannel = 'ataraxia:mcp:discover-prompts';
const getMcpPromptChannel = 'ataraxia:mcp:get-prompt';
const setMcpCredentialChannel = 'ataraxia:mcp:set-credential';
const getMcpCredentialStatusChannel = 'ataraxia:mcp:get-credential-status';
const deleteMcpCredentialChannel = 'ataraxia:mcp:delete-credential';
const beginMcpOAuthChannel = 'ataraxia:mcp:oauth-begin';
const completeMcpOAuthChannel = 'ataraxia:mcp:oauth-complete';
const cancelMcpOAuthChannel = 'ataraxia:mcp:oauth-cancel';
const mcpOAuthStatusChannel = 'ataraxia:mcp:oauth-status';
const disconnectMcpOAuthChannel = 'ataraxia:mcp:oauth-disconnect';
const listOpenApiServersChannel = 'ataraxia:openapi:list-servers';
const updateOpenApiServersChannel = 'ataraxia:openapi:update-servers';
const discoverOpenApiOperationsChannel = 'ataraxia:openapi:discover-operations';
const runOpenApiOperationChannel = 'ataraxia:openapi:run-operation';
const setOpenApiCredentialChannel = 'ataraxia:openapi:set-credential';
const getOpenApiCredentialStatusChannel = 'ataraxia:openapi:get-credential-status';
const deleteOpenApiCredentialChannel = 'ataraxia:openapi:delete-credential';
const webGetSettingsChannel = 'ataraxia:web:get-settings';
const webUpdateSettingsChannel = 'ataraxia:web:update-settings';
const webSearchChannel = 'ataraxia:web:search';
const webReadPageChannel = 'ataraxia:web:read-page';
const pickWorkspaceMediaChannel = 'ataraxia:media:pick-workspace-file';
const conversationMediaPreviewChannel = 'ataraxia:conversation:media-preview';
const conversationImageReferenceChannel = 'ataraxia:conversation:image-reference';
const captionImageChannel = 'ataraxia:media:caption-image';
const processAttachmentMediaChannel = 'ataraxia:media:process-attachment';
const transcribeAudioChannel = 'ataraxia:media:transcribe-audio';
const selectKoboldCppBuildChannel = 'ataraxia:models:select-koboldcpp-build';
const installKoboldCppChannel = 'ataraxia:models:install-koboldcpp';
const addKoboldCppModelDirectoryChannel = 'ataraxia:models:add-koboldcpp-model-directory';
const removeKoboldCppModelDirectoryChannel = 'ataraxia:models:remove-koboldcpp-model-directory';
const listKoboldCppModelFilesChannel = 'ataraxia:models:list-koboldcpp-model-files';
const selectInstalledKoboldCppModelFileChannel = 'ataraxia:models:select-installed-koboldcpp-model-file';
const koboldCppProcessStartChannel = 'ataraxia:models:start-koboldcpp';
const koboldCppProcessStopChannel = 'ataraxia:models:stop-koboldcpp';
const koboldCppProcessStatusChannel = 'ataraxia:models:koboldcpp-status';
const openLogDirectoryChannel = 'ataraxia:diagnostics:open-log-directory';

export function registerProjectIpc({ importConversationImage = null, ipcMain, ragSettingsApplication, conversationReferenceBackground, workspaceIndexManagement, application, restartApplication = () => {}, sessionApplication, sessionSearchApplication, relatedConversationSearchApplication, sessionSummaryApplication, sessionSnapshotManagementApplication, modelSettingsApplication, modelParameterPresetApplication, sessionModelParameterPresetApplication, externalModelParameterPresetImportFileAdapter, guiThemeApplication, configurationSettings, configurationSettingReferenceApplication, configurationChangeApplication, getInterfaceLocale, coreWorkflowPreference = { get: async () => true, set: async (value) => value }, conversationApplication, messageTokenCountApplication, responseCandidateSelectionApplication, workspaceArtifactPreviewApplication, modelComparisonSaveApplication, conversationExportApplication, conversationImportApplication, conversationImportFileAdapter, promptComponentImportApplication, promptVersionApplication, promptPresetImportFileAdapter, mstyPromptImportApplication, mstyPromptLibraryFileAdapter, knowledgeNoteImportApplication, personalMemoryApplication, structuredStateApplication, agentProfileApplication, agentProfileImportApplication, agentProfileImportFileAdapter, clipboard, conversationWorkflowApplication, responseRefinementApplication, messageTranslationApplication, promptAutocompleteApplication, followUpSuggestionsApplication, temporaryChatApplication, commandPolicyApplication, mcpServerApplication, mcpCredentialVault, mcpOAuthTransactionApplication, mcpOAuthCredentialApplication, openApiApplication, openApiCredentialVault, webResearchApplication, mediaToolsApplication, workspaceMediaFilePort, workspaceReferenceFilePort, conversationAttachmentFilePort, getAttachmentMediaLimits, resolveWorkspace, sessionExecutionStore, koboldcppBuildSelectionApplication, koboldcppReleaseApplication, koboldcppProcessApplication, llamaCppApplication, openLogDirectory, openDataDirectory, openRelatedDirectory, getMainWindow, onWorkflowFailure = () => {} }) {
  if (typeof ipcMain?.handle !== 'function' || typeof ipcMain?.removeHandler !== 'function'
      || typeof coreWorkflowPreference?.get !== 'function' || typeof coreWorkflowPreference?.set !== 'function'
      || typeof application?.listProjects !== 'function'
      || typeof application?.createProject !== 'function'
      || typeof application?.renameProject !== 'function'
      || typeof application?.deleteProject !== 'function'
      || typeof application?.getProjectSettings !== 'function'
      || typeof application?.getQuickRequests !== 'function'
      || typeof application?.setQuickRequests !== 'function'
      || typeof application?.previewOpenWebUiQuickRequestImport !== 'function'
      || typeof application?.getQuickRequestVariables !== 'function'
      || typeof application?.expandQuickRequest !== 'function'
      || typeof sessionApplication?.listSessions !== 'function'
      || typeof sessionApplication?.createSession !== 'function'
      || typeof sessionApplication?.createSessionBranch !== 'function'
      || typeof sessionApplication?.setStatus !== 'function'
      || typeof sessionApplication?.setPriority !== 'function'
      || typeof sessionSearchApplication?.search !== 'function'
      || typeof sessionSearchApplication?.listRecentSessions !== 'function'
      || typeof sessionSnapshotManagementApplication?.list !== 'function'
      || typeof sessionSnapshotManagementApplication?.create !== 'function'
      || typeof sessionSnapshotManagementApplication?.restore !== 'function'
      || typeof sessionSnapshotManagementApplication?.remove !== 'function'
      || typeof sessionSnapshotManagementApplication?.getStorage !== 'function'
      || typeof sessionSnapshotManagementApplication?.cleanupOrphans !== 'function'
      || typeof modelSettingsApplication?.getSettings !== 'function'
      || typeof modelSettingsApplication?.updateSettings !== 'function'
      || typeof modelSettingsApplication?.createProfile !== 'function'
      || typeof modelSettingsApplication?.resetProfiles !== 'function'
      || typeof modelSettingsApplication?.updateProfile !== 'function'
      || typeof modelSettingsApplication?.deleteProfile !== 'function'
      || typeof modelSettingsApplication?.testConnection !== 'function'
      || typeof modelSettingsApplication?.isModelAvailable !== 'function'
      || typeof modelParameterPresetApplication?.getCatalog !== 'function'
      || typeof sessionModelParameterPresetApplication?.getSelection !== 'function'
      || typeof sessionModelParameterPresetApplication?.setSelection !== 'function'
      || typeof modelParameterPresetApplication?.select !== 'function'
      || typeof modelParameterPresetApplication?.create !== 'function'
      || typeof modelParameterPresetApplication?.saveValues !== 'function'
      || typeof modelParameterPresetApplication?.rename !== 'function'
      || typeof modelParameterPresetApplication?.delete !== 'function'
      || typeof modelParameterPresetApplication?.prepareImport !== 'function'
      || typeof modelParameterPresetApplication?.saveReviewedImport !== 'function'
      || typeof modelParameterPresetApplication?.cancelImport !== 'function'
      || typeof externalModelParameterPresetImportFileAdapter?.selectAndRead !== 'function'
      || typeof guiThemeApplication?.getTheme !== 'function'
      || typeof guiThemeApplication?.setTheme !== 'function'
      || typeof guiThemeApplication?.getDisplaySettings !== 'function'
      || typeof guiThemeApplication?.setDisplaySettings !== 'function'
      || typeof conversationApplication?.getConversation !== 'function'
      || typeof messageTokenCountApplication?.countBody !== 'function'
      || typeof conversationExportApplication?.exportSession !== 'function'
      || typeof conversationExportApplication?.saveSessionToFile !== 'function'
      || typeof conversationImportApplication?.importIntoProject !== 'function'
      || typeof conversationImportApplication?.getImportChoices !== 'function'
      || typeof conversationImportFileAdapter?.selectAndRead !== 'function'
      || typeof promptComponentImportApplication?.prepareEdit !== 'function'
      || typeof promptComponentImportApplication?.prepareImport !== 'function'
      || typeof promptComponentImportApplication?.saveReviewed !== 'function'
      || typeof promptVersionApplication?.list !== 'function'
      || typeof promptVersionApplication?.save !== 'function'
      || typeof promptVersionApplication?.importVersion !== 'function'
      || typeof promptVersionApplication?.restore !== 'function'
      || typeof promptPresetImportFileAdapter?.selectAndRead !== 'function'
      || typeof clipboard?.writeText !== 'function'
      || typeof conversationApplication?.addRequest !== 'function'
      || typeof conversationApplication?.setCandidateFavorite !== 'function'
      || typeof conversationApplication?.setEntryVisibility !== 'function'
      || typeof conversationApplication?.setUserQuery !== 'function'
      || typeof responseRefinementApplication?.preview !== 'function'
      || typeof responseRefinementApplication?.accept !== 'function'
      || typeof responseRefinementApplication?.cancel !== 'function'
      || typeof responseCandidateSelectionApplication?.select !== 'function'
      || typeof workspaceArtifactPreviewApplication?.list !== 'function'
      || typeof workspaceArtifactPreviewApplication?.read !== 'function'
      || typeof modelComparisonSaveApplication?.compareAndSave !== 'function'
      || typeof messageTranslationApplication?.translate !== 'function'
      || typeof messageTranslationApplication?.cancelAll !== 'function'
      || typeof promptAutocompleteApplication?.suggest !== 'function'
      || typeof promptAutocompleteApplication?.cancelAll !== 'function'
      || typeof followUpSuggestionsApplication?.suggest !== 'function'
      || typeof followUpSuggestionsApplication?.cancelAll !== 'function'
      || typeof temporaryChatApplication?.turn !== 'function'
      || typeof temporaryChatApplication?.cancelAll !== 'function'
      || typeof conversationWorkflowApplication?.getCommandApprovals !== 'function'
      || typeof conversationWorkflowApplication?.updateCommandApprovals !== 'function'
      || typeof commandPolicyApplication?.getAllowedCommands !== 'function'
      || typeof commandPolicyApplication?.updateAllowedCommands !== 'function'
      || typeof conversationWorkflowApplication !== 'function'
      || typeof conversationWorkflowApplication?.withProjectQuiesced !== 'function'
      || typeof openLogDirectory !== 'function'
      || typeof getMainWindow !== 'function') {
    throw new TypeError('Project IPC composition is incomplete.');
  }

  function assertTrustedSender(event) {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id
        || event?.senderFrame?.url !== window.webContents.getURL()
        || event?.senderFrame?.parent !== null) {
      throw Object.assign(new Error('Untrusted project IPC sender.'), { code: 'IPC_UNTRUSTED_SENDER' });
    }
  }

  ipcMain.handle(copyStatusChannel, async (event, text) => {
    assertTrustedSender(event);
    if (typeof text !== 'string' || !text.trim() || text.length > 4096 || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(text)) {
      throw new TypeError('Status text is invalid.');
    }
    clipboard.writeText(text);
    return { status: 'copied' };
  });
  ipcMain.handle('ataraxia:directory:open-related', async (event, target) => {
    assertTrustedSender(event);
    if (typeof openRelatedDirectory !== 'function') throw new Error('Directory opener unavailable.');
    return openRelatedDirectory(target);
  });
  ipcMain.handle(openDataDirectoryChannel, async (event) => {
    assertTrustedSender(event);
    if (typeof openDataDirectory !== 'function') throw new Error('Data directory is unavailable.');
    return openDataDirectory();
  });
  ipcMain.handle(openLogDirectoryChannel, async (event) => {
    assertTrustedSender(event);
    return openLogDirectory();
  });

  const pendingConversationImports = new Map();
  const activeTranslations = new Map();
  const activePromptAutocompletes = new Map();
  const activeFollowUpSuggestions = new Map();
  const activeModelComparisons = new Map();
  const activeTemporaryChatTurns = new Map();
  const activeMcpToolCalls = new Map();
  const activeSessionSummaryGenerations = new Map();
  const activeRelatedConversationSearches = new Map();
  const activeConversationWorkflows = new Map();
  const activeMediaJobs = new Map();
  function removeExpiredConversationImports() {
    const cutoff = Date.now() - 5 * 60_000;
    for (const [token, pending] of pendingConversationImports) {
      if (pending.createdAt < cutoff) pendingConversationImports.delete(token);
    }
  }

  ipcMain.handle(listChannel, async (event) => {
    assertTrustedSender(event);
    return application.listProjects();
  });
  ipcMain.handle(createChannel, async (event, name) => {
    assertTrustedSender(event);
    return application.createProject(name);
  });
  ipcMain.handle(renameChannel, async (event, oldName, newName) => {
    assertTrustedSender(event);
    return conversationWorkflowApplication.withProjectQuiesced(oldName, () => {
      if (typeof newName === 'string' && newName.toLowerCase() === oldName.toLowerCase()) {
        return application.renameProject(oldName, newName);
      }
      return conversationWorkflowApplication.withProjectQuiesced(newName,
        () => application.renameProject(oldName, newName));
    });
  });
  ipcMain.handle(deleteChannel, async (event, name) => {
    assertTrustedSender(event);
    return conversationWorkflowApplication.withProjectQuiesced(name,
      () => application.deleteProject(name));
  });
  ipcMain.handle(getSettingsChannel, async (event, name) => {
    assertTrustedSender(event);
    return application.getProjectSettings(name);
  });
  ipcMain.handle(getGlobalCoreWorkflowChannel, async (event) => {
    assertTrustedSender(event);
    return coreWorkflowPreference.get();
  });
  ipcMain.handle(setGlobalCoreWorkflowChannel, async (event, enabled) => {
    assertTrustedSender(event);
    if (typeof enabled !== 'boolean') throw new TypeError('Core workflow preference must be boolean.');
    return coreWorkflowPreference.set(enabled);
  });
  if (openApiApplication) {
    for (const method of ['listServers', 'updateServers', 'discover', 'run']) if (typeof openApiApplication[method] !== 'function') {
      throw new TypeError('OpenAPI application composition is incomplete.');
    }
    ipcMain.handle(listOpenApiServersChannel, async (event) => {
      assertTrustedSender(event); return openApiApplication.listServers();
    });
    ipcMain.handle(updateOpenApiServersChannel, async (event, servers) => {
      assertTrustedSender(event); return openApiApplication.updateServers(servers);
    });
    ipcMain.handle(discoverOpenApiOperationsChannel, async (event, serverId) => {
      assertTrustedSender(event); return openApiApplication.discover(serverId);
    });
    ipcMain.handle(runOpenApiOperationChannel, async (event, serverId, operationId, args) => {
      assertTrustedSender(event); return openApiApplication.run(serverId, operationId, args);
    });
    if (openApiCredentialVault) {
      for (const method of ['set', 'has', 'delete']) if (typeof openApiCredentialVault[method] !== 'function') {
        throw new TypeError('OpenAPI credential vault composition is incomplete.');
      }
      async function findOpenApiServer(serverId, schemeName) {
        if (typeof serverId !== 'string' || !serverId || typeof schemeName !== 'string' || !schemeName) throw new TypeError('OpenAPI server and scheme are required.');
        const server = (await openApiApplication.listServers()).find((entry) => entry.id === serverId);
        if (!server) throw new TypeError('OpenAPI server is not configured.');
        return { server, schemeName };
      }
      ipcMain.handle(setOpenApiCredentialChannel, async (event, serverId, schemeName, secret) => {
        assertTrustedSender(event);
        const target = await findOpenApiServer(serverId, schemeName);
        return openApiCredentialVault.set(target.server, target.schemeName, secret);
      });
      ipcMain.handle(getOpenApiCredentialStatusChannel, async (event, serverId, schemeName) => {
        assertTrustedSender(event);
        const target = await findOpenApiServer(serverId, schemeName);
        return { stored: await openApiCredentialVault.has(target.server, target.schemeName) };
      });
      ipcMain.handle(deleteOpenApiCredentialChannel, async (event, serverId, schemeName) => {
        assertTrustedSender(event);
        const target = await findOpenApiServer(serverId, schemeName);
        return openApiCredentialVault.delete(target.server, target.schemeName);
      });
    }
  }
  if (webResearchApplication) {
    for (const method of ['getSettings', 'updateSettings', 'search', 'readPage']) if (typeof webResearchApplication[method] !== 'function') {
      throw new TypeError('Web research application composition is incomplete.');
    }
    ipcMain.handle(webGetSettingsChannel, async (event) => { assertTrustedSender(event); return webResearchApplication.getSettings(); });
    ipcMain.handle(webUpdateSettingsChannel, async (event, settings) => { assertTrustedSender(event); return webResearchApplication.updateSettings(settings); });
    ipcMain.handle(webSearchChannel, async (event, query) => { assertTrustedSender(event); return webResearchApplication.search(query); });
    ipcMain.handle(webReadPageChannel, async (event, url) => { assertTrustedSender(event); return webResearchApplication.readPage(url); });
  }
  if (mediaToolsApplication || workspaceMediaFilePort) {
    if (!mediaToolsApplication || typeof mediaToolsApplication.caption !== 'function'
        || typeof mediaToolsApplication.transcribe !== 'function'
        || typeof workspaceMediaFilePort?.pick !== 'function'
        || typeof resolveWorkspace !== 'function' || typeof sessionExecutionStore?.getExecutionData !== 'function') {
      throw new TypeError('Media tools IPC dependencies are incomplete.');
    }
    ipcMain.handle(pickWorkspaceMediaChannel, async (event, projectName, sessionId, kind) => {
      assertTrustedSender(event);
      const { task } = await sessionExecutionStore.getExecutionData(projectName, sessionId);
      const workspaceRoot = await resolveWorkspace({ projectName, sessionId, task });
      return workspaceMediaFilePort.pick({ parentWindow: getMainWindow(), workspaceRoot, kind });
    });
    ipcMain.handle(captionImageChannel, async (event, media, prompt) => {
      assertTrustedSender(event);
      return mediaToolsApplication.caption({ media, prompt });
    });
    ipcMain.handle(transcribeAudioChannel, async (event, media, language) => {
      assertTrustedSender(event);
      return mediaToolsApplication.transcribe({ media, language });
    });
    if (typeof mediaToolsApplication.processAttachment === 'function') {
      ipcMain.handle(processAttachmentMediaChannel, async (event, kind, media) => {
        assertTrustedSender(event);
        return mediaToolsApplication.processAttachment({ kind, media });
      });
    }
    if (typeof workspaceMediaFilePort.readSelected === 'function') {
      ipcMain.handle(conversationMediaPreviewChannel, async (event, projectName, sessionId, entryId, index) => {
        assertTrustedSender(event);
        return readConversationMediaPreview({ projectName, sessionId, entryId, index }, {
          getConversation: (project, session) => conversationApplication.getConversation(project, session),
          getExecutionData: (project, session) => sessionExecutionStore.getExecutionData(project, session),
          resolveWorkspace, readSelected: (options) => workspaceMediaFilePort.readSelected(options),
        });
      });
      if (typeof importConversationImage === 'function') {
        ipcMain.handle(conversationImageReferenceChannel, async (event, projectName, sessionId, entryId, index) => {
          assertTrustedSender(event);
          const result = await readConversationMediaPreview({ projectName, sessionId, entryId, index }, {
            getConversation: (project, session) => conversationApplication.getConversation(project, session),
            getExecutionData: (project, session) => sessionExecutionStore.getExecutionData(project, session),
            resolveWorkspace, readSelected: options => workspaceMediaFilePort.readSelected(options),
          });
          if (result.kind !== 'image') throw new TypeError('An image attachment is required.');
          return importConversationImage(Buffer.from(result.base64, 'base64'));
        });
      }
    }
  }
  if (koboldcppBuildSelectionApplication) {
    if (typeof koboldcppBuildSelectionApplication.selectBuild !== 'function') throw new TypeError('KoboldCpp build selection application is incomplete.');
    ipcMain.handle(selectKoboldCppBuildChannel, async (event, requestedBuild) => {
      assertTrustedSender(event);
      return koboldcppBuildSelectionApplication.selectBuild(requestedBuild);
    });
  }
  if (koboldcppReleaseApplication) {
    if (typeof koboldcppReleaseApplication.installLatest !== 'function') throw new TypeError('KoboldCpp release application is incomplete.');
    ipcMain.handle(installKoboldCppChannel, async (event, requestedBuild) => {
      assertTrustedSender(event);
      return koboldcppReleaseApplication.installLatest(requestedBuild);
    });
  }
  if (koboldcppProcessApplication) {
    if (typeof koboldcppProcessApplication.start !== 'function' || typeof koboldcppProcessApplication.stop !== 'function'
        || typeof koboldcppProcessApplication.getStatus !== 'function') throw new TypeError('KoboldCpp process application is incomplete.');
    ipcMain.handle(koboldCppProcessStartChannel, async (event) => {
      assertTrustedSender(event);
      try { return await koboldcppProcessApplication.start(); }
      catch (error) {
        if (!error?.startupFailure) throw error;
        return { state: 'failed', failure: error.startupFailure };
      }
    });
    ipcMain.handle(koboldCppProcessStopChannel, async (event) => { assertTrustedSender(event); return koboldcppProcessApplication.stop(); });
    ipcMain.handle(koboldCppProcessStatusChannel, async (event) => { assertTrustedSender(event); return koboldcppProcessApplication.getStatus(); });
  }
  if (llamaCppApplication) {
    for (const [channel, operation] of Object.entries({
      'ataraxia:models:llama-cpp-status': () => llamaCppApplication.getStatus(),
      'ataraxia:models:llama-cpp-installation': () => llamaCppApplication.inspectInstallation(),
      'ataraxia:models:install-llama-cpp': () => llamaCppApplication.installLatest(),
      'ataraxia:models:start-llama-cpp': () => llamaCppApplication.start(),
      'ataraxia:models:stop-llama-cpp': () => llamaCppApplication.stop(),
    })) ipcMain.handle(channel, async event => {
      assertTrustedSender(event);
      try { return await operation(); }
      catch (error) {
        if (channel === 'ataraxia:models:start-llama-cpp' && error?.startupFailure) return { state: 'failed', failure: error.startupFailure };
        throw error;
      }
    });
  }
  if (mcpServerApplication) {
    if (typeof mcpServerApplication.listServers !== 'function'
        || typeof mcpServerApplication.updateServers !== 'function'
        || typeof mcpServerApplication.discoverTools !== 'function'
        || typeof mcpServerApplication.callTool !== 'function'
        || typeof mcpServerApplication.discoverResources !== 'function'
        || typeof mcpServerApplication.readResource !== 'function'
        || typeof mcpServerApplication.discoverPrompts !== 'function'
        || typeof mcpServerApplication.getPrompt !== 'function') {
      throw new TypeError('MCP server application composition is incomplete.');
    }
    ipcMain.handle(listMcpServersChannel, async (event) => {
      assertTrustedSender(event); return mcpServerApplication.listServers();
    });
    ipcMain.handle(updateMcpServersChannel, async (event, servers) => {
      assertTrustedSender(event); return mcpServerApplication.updateServers(servers);
    });
    if (mcpCredentialVault) {
      for (const method of ['set', 'has', 'delete']) if (typeof mcpCredentialVault[method] !== 'function') {
        throw new TypeError('MCP credential vault composition is incomplete.');
      }
      async function findHttpServer(serverId) {
        if (typeof serverId !== 'string' || !serverId) throw new TypeError('MCP server ID is required.');
        const server = (await mcpServerApplication.listServers()).find((entry) => entry.id === serverId);
        if (!server || server.transport !== 'streamable-http') throw new TypeError('MCP bearer credentials require a configured HTTP server.');
        return server;
      }
      ipcMain.handle(setMcpCredentialChannel, async (event, serverId, token) => {
        assertTrustedSender(event);
        return mcpCredentialVault.set(await findHttpServer(serverId), token);
      });
      ipcMain.handle(getMcpCredentialStatusChannel, async (event, serverId) => {
        assertTrustedSender(event);
        return { stored: await mcpCredentialVault.has(await findHttpServer(serverId)) };
      });
      ipcMain.handle(deleteMcpCredentialChannel, async (event, serverId) => {
        assertTrustedSender(event);
        return mcpCredentialVault.delete(await findHttpServer(serverId));
      });
      if (mcpOAuthTransactionApplication) {
        for (const method of ['begin', 'complete', 'cancel']) if (typeof mcpOAuthTransactionApplication[method] !== 'function') {
          throw new TypeError('MCP OAuth transaction composition is incomplete.');
        }
        for (const method of ['hasOAuth', 'deleteOAuth']) if (typeof mcpCredentialVault[method] !== 'function') {
          throw new TypeError('MCP OAuth credential vault composition is incomplete.');
        }
        ipcMain.handle(beginMcpOAuthChannel, async (event, serverId, clientId, scopes) => {
          assertTrustedSender(event);
          const server = await findHttpServer(serverId);
          if (!server.enabled) throw new TypeError('MCP OAuth requires an enabled server.');
          if (await mcpCredentialVault.has(server)) throw new TypeError('Remove the Bearer credential before starting OAuth.');
          if (await mcpCredentialVault.hasOAuth(server, clientId)) throw new TypeError('MCP OAuth is already connected for this client.');
          return mcpOAuthTransactionApplication.begin({ server, clientId, scopes });
        });
        ipcMain.handle(completeMcpOAuthChannel, async (event, operationId) => {
          assertTrustedSender(event);
          if (typeof operationId !== 'string' || !/^[0-9a-f-]{36}$/iu.test(operationId)) {
            throw new TypeError('MCP OAuth operation ID is invalid.');
          }
          const result = await mcpOAuthTransactionApplication.complete(operationId);
          if (!result?.connected || typeof result.serverId !== 'string' || typeof result.clientId !== 'string') {
            throw new TypeError('MCP OAuth transaction returned an invalid completion result.');
          }
          const servers = await mcpServerApplication.listServers();
          const server = servers.find((entry) => entry.id === result.serverId);
          if (!server || server.transport !== 'streamable-http') throw new TypeError('MCP OAuth server is no longer configured.');
          try {
            await mcpServerApplication.updateServers(servers.map((entry) => entry.id === result.serverId
              ? { ...entry, oauth_client_id: result.clientId } : entry));
          } catch (error) {
            try { await mcpCredentialVault.deleteOAuth(server, result.clientId); } catch { /* Preserve configuration failure. */ }
            throw error;
          }
          return { connected: true, serverId: result.serverId, clientId: result.clientId,
            ...(typeof result.issuer === 'string' ? { issuer: result.issuer } : {}),
            ...(Array.isArray(result.grantedScopes) ? { grantedScopes: result.grantedScopes } : {}),
            ...(typeof result.expiresAt === 'string' ? { expiresAt: result.expiresAt } : {}) };
        });
        ipcMain.handle(cancelMcpOAuthChannel, async (event, operationId) => {
          assertTrustedSender(event);
          if (typeof operationId !== 'string' || !/^[0-9a-f-]{36}$/iu.test(operationId)) {
            throw new TypeError('MCP OAuth operation ID is invalid.');
          }
          return mcpOAuthTransactionApplication.cancel(operationId);
        });
        ipcMain.handle(mcpOAuthStatusChannel, async (event, serverId) => {
          assertTrustedSender(event);
          const server = await findHttpServer(serverId);
          return { connected: Boolean(server.oauth_client_id)
            && await mcpCredentialVault.hasOAuth(server, server.oauth_client_id) };
        });
        if (mcpOAuthCredentialApplication) {
          if (typeof mcpOAuthCredentialApplication.disconnect !== 'function') throw new TypeError('MCP OAuth credential application is incomplete.');
          ipcMain.handle(disconnectMcpOAuthChannel, async (event, serverId) => {
            assertTrustedSender(event);
            const server = await findHttpServer(serverId);
            if (!server.oauth_client_id || !await mcpCredentialVault.hasOAuth(server, server.oauth_client_id)) {
              throw new TypeError('MCP OAuth is not connected for this server.');
            }
            return mcpOAuthCredentialApplication.disconnect(server);
          });
        }
      }
    }
    ipcMain.handle(discoverMcpToolsChannel, async (event, serverId) => {
      assertTrustedSender(event); return mcpServerApplication.discoverTools(serverId);
    });
    ipcMain.handle(discoverMcpResourcesChannel, async (event, operationId, serverId) => {
      assertTrustedSender(event);
      if (typeof operationId !== 'string' || !/^[0-9a-f-]{36}$/iu.test(operationId)
          || activeMcpToolCalls.has(operationId)) throw new TypeError('MCP resource discovery operation ID is invalid or already active.');
      const controller = new AbortController(); activeMcpToolCalls.set(operationId, controller);
      try { return await mcpServerApplication.discoverResources(serverId, { signal: controller.signal }); }
      finally { if (activeMcpToolCalls.get(operationId) === controller) activeMcpToolCalls.delete(operationId); }
    });
    ipcMain.handle(readMcpResourceChannel, async (event, operationId, serverId, resource) => {
      assertTrustedSender(event);
      if (typeof operationId !== 'string' || !/^[0-9a-f-]{36}$/iu.test(operationId)
          || activeMcpToolCalls.has(operationId)) throw new TypeError('MCP resource read operation ID is invalid or already active.');
      const controller = new AbortController(); activeMcpToolCalls.set(operationId, controller);
      try { return await mcpServerApplication.readResource(serverId, resource, { signal: controller.signal }); }
      finally { if (activeMcpToolCalls.get(operationId) === controller) activeMcpToolCalls.delete(operationId); }
    });
    ipcMain.handle(discoverMcpPromptsChannel, async (event, operationId, serverId) => {
      assertTrustedSender(event);
      if (typeof operationId !== 'string' || !/^[0-9a-f-]{36}$/iu.test(operationId) || activeMcpToolCalls.has(operationId)) throw new TypeError('MCP prompt discovery operation ID is invalid or already active.');
      const controller = new AbortController(); activeMcpToolCalls.set(operationId, controller);
      try { return await mcpServerApplication.discoverPrompts(serverId, { signal: controller.signal }); }
      finally { if (activeMcpToolCalls.get(operationId) === controller) activeMcpToolCalls.delete(operationId); }
    });
    ipcMain.handle(getMcpPromptChannel, async (event, operationId, serverId, promptName, args) => {
      assertTrustedSender(event);
      if (typeof operationId !== 'string' || !/^[0-9a-f-]{36}$/iu.test(operationId) || activeMcpToolCalls.has(operationId)) throw new TypeError('MCP prompt get operation ID is invalid or already active.');
      const controller = new AbortController(); activeMcpToolCalls.set(operationId, controller);
      try { return await mcpServerApplication.getPrompt(serverId, promptName, args, { signal: controller.signal }); }
      finally { if (activeMcpToolCalls.get(operationId) === controller) activeMcpToolCalls.delete(operationId); }
    });
    ipcMain.handle(callMcpToolChannel, async (event, operationId, serverId, toolName, args) => {
      assertTrustedSender(event);
      if (typeof operationId !== 'string' || !/^[0-9a-f-]{36}$/iu.test(operationId)
          || activeMcpToolCalls.has(operationId)) throw new TypeError('MCP tool call operation ID is invalid or already active.');
      const controller = new AbortController();
      activeMcpToolCalls.set(operationId, controller);
      try { return await mcpServerApplication.callTool(serverId, toolName, args, { signal: controller.signal }); }
      finally { if (activeMcpToolCalls.get(operationId) === controller) activeMcpToolCalls.delete(operationId); }
    });
    ipcMain.handle(cancelMcpToolCallChannel, async (event, operationId) => {
      assertTrustedSender(event);
      const controller = activeMcpToolCalls.get(operationId);
      if (!controller) return false;
      controller.abort(new DOMException('MCP tool call was cancelled by the user.', 'AbortError'));
      return true;
    });
  }
  ipcMain.handle(listSessionsChannel, async (event, projectName) => {
    assertTrustedSender(event);
    return sessionApplication.listSessions(projectName);
  });
  if (sessionSummaryApplication) {
    if (typeof sessionSummaryApplication.get !== 'function' || typeof sessionSummaryApplication.save !== 'function'
        || typeof sessionSummaryApplication.generate !== 'function' || typeof sessionSummaryApplication.restorePrevious !== 'function') {
      throw new TypeError('Session summary application is incomplete.');
    }
    ipcMain.handle(getSessionSummaryChannel, async (event, projectName, sessionId) => {
      assertTrustedSender(event);
      return sessionSummaryApplication.get(projectName, sessionId);
    });
    ipcMain.handle(saveSessionSummaryChannel, async (event, projectName, sessionId, summary) => {
      assertTrustedSender(event);
      return sessionSummaryApplication.save(projectName, sessionId, summary);
    });
    ipcMain.handle(restoreSessionSummaryChannel, async (event, projectName, sessionId) => {
      assertTrustedSender(event);
      return sessionSummaryApplication.restorePrevious(projectName, sessionId);
    });
    ipcMain.handle(generateSessionSummaryChannel, async (event, operationId, projectName, sessionId) => {
      assertTrustedSender(event);
      if (typeof operationId !== 'string' || !/^[0-9a-f-]{36}$/iu.test(operationId)
          || activeSessionSummaryGenerations.has(operationId)) {
        throw new TypeError('Session summary operation ID is invalid or already active.');
      }
      const controller = new AbortController();
      activeSessionSummaryGenerations.set(operationId, controller);
      try { return await sessionSummaryApplication.generate(projectName, sessionId, { signal: controller.signal }); }
      finally { if (activeSessionSummaryGenerations.get(operationId) === controller) activeSessionSummaryGenerations.delete(operationId); }
    });
    ipcMain.handle(cancelSessionSummaryChannel, async (event, operationId) => {
      assertTrustedSender(event);
      const controller = activeSessionSummaryGenerations.get(operationId);
      if (!controller) return false;
      controller.abort(new DOMException('Session summary generation was cancelled by the user.', 'AbortError'));
      return true;
    });
  }
  ipcMain.handle(getSessionBranchNavigationChannel, async (event, projectName, currentSessionId) => {
    assertTrustedSender(event);
    return sessionApplication.getBranchNavigation(projectName, currentSessionId);
  });
  ipcMain.handle(searchSessionsChannel, async (event, query) => {
    assertTrustedSender(event);
    return sessionSearchApplication.search(query);
  });
  if (relatedConversationSearchApplication) {
    if (typeof relatedConversationSearchApplication.search !== 'function') {
      throw new TypeError('Related conversation search application is incomplete.');
    }
    ipcMain.handle(searchRelatedConversationChannel, async (event, operationId, projectName, sessionId, query) => {
      assertTrustedSender(event);
      if (typeof operationId !== 'string' || !/^[0-9a-f-]{36}$/iu.test(operationId)
          || activeRelatedConversationSearches.has(operationId)) {
        throw new TypeError('Related conversation search operation ID is invalid or already active.');
      }
      const controller = new AbortController();
      activeRelatedConversationSearches.set(operationId, controller);
      try { return await relatedConversationSearchApplication.search({ projectName, sessionId, query, signal: controller.signal }); }
      finally { if (activeRelatedConversationSearches.get(operationId) === controller) activeRelatedConversationSearches.delete(operationId); }
    });
    ipcMain.handle(cancelRelatedConversationSearchChannel, async (event, operationId) => {
      assertTrustedSender(event);
      const controller = activeRelatedConversationSearches.get(operationId);
      if (!controller) return false;
      controller.abort(new DOMException('Related conversation search was cancelled by the user.', 'AbortError'));
      return true;
    });
  }
  ipcMain.handle(recentSessionsChannel, async (event) => {
    assertTrustedSender(event);
    return sessionSearchApplication.listRecentSessions();
  });
  ipcMain.handle(createSessionChannel, async (event, projectName, title) => {
    assertTrustedSender(event);
    return sessionApplication.createSession(projectName, title);
  });
  ipcMain.handle(renameSessionChannel, async (event, projectName, sessionId, title) => {
    assertTrustedSender(event);
    return sessionApplication.renameSession(projectName, sessionId, title);
  });
  ipcMain.handle(deleteSessionChannel, async (event, projectName, sessionId) => {
    assertTrustedSender(event);
    return sessionApplication.deleteSession(projectName, sessionId);
  });
  ipcMain.handle(branchSessionChannel, async (event, projectName, sessionId, entryIndex) => {
    assertTrustedSender(event);
    return sessionApplication.createSessionBranch(projectName, sessionId, entryIndex);
  });
  ipcMain.handle(setSessionTagsChannel, async (event, projectName, sessionId, tags) => {
    assertTrustedSender(event);
    return sessionApplication.setTags(projectName, sessionId, tags);
  });
  ipcMain.handle(setSessionStatusChannel, async (event, projectName, sessionId, status) => {
    assertTrustedSender(event);
    return sessionApplication.setStatus(projectName, sessionId, status);
  });
  ipcMain.handle(setSessionPriorityChannel, async (event, projectName, sessionId, priority) => {
    assertTrustedSender(event);
    return sessionApplication.setPriority(projectName, sessionId, priority);
  });
  ipcMain.handle(setSessionPinnedChannel, async (event, projectName, sessionId, value) => {
    assertTrustedSender(event);
    return sessionApplication.setPinned(projectName, sessionId, value);
  });
  ipcMain.handle(setSessionArchivedChannel, async (event, projectName, sessionId, value) => {
    assertTrustedSender(event);
    return sessionApplication.setArchived(projectName, sessionId, value);
  });
  ipcMain.handle(setSessionUnreadChannel, async (event, projectName, sessionId, value) => {
    assertTrustedSender(event);
    return sessionApplication.setUnread(projectName, sessionId, value);
  });
  ipcMain.handle('ataraxia:sessions:restore-classification', async (event, projectName, sessionId, change) => {
    assertTrustedSender(event);
    return sessionApplication.restoreClassification(projectName, sessionId, change);
  });
  ipcMain.handle(getConversationChannel, async (event, projectName, sessionId) => {
    assertTrustedSender(event);
    return conversationApplication.getConversation(projectName, sessionId);
  });
  ipcMain.handle(countConversationBodyTokensChannel, async (event, input) => {
    assertTrustedSender(event);
    return messageTokenCountApplication.countBody(input);
  });
  ipcMain.handle(canContinueReporterChannel, async (event, projectName, sessionId) => {
    assertTrustedSender(event);
    return conversationWorkflowApplication.canContinueReporter({ projectName, sessionId });
  });
  ipcMain.handle(recoveryAvailabilityChannel, async (event, projectName, sessionId, requestId, requestIndex) => {
    assertTrustedSender(event);
    return conversationWorkflowApplication.getRecoveryAvailability({ projectName, sessionId, requestId, requestIndex });
  });
  ipcMain.handle(listSessionCheckpointsChannel, async (event, projectName, sessionId) => {
    assertTrustedSender(event);
    return sessionSnapshotManagementApplication.list({ projectName, sessionId });
  });
  ipcMain.handle(createSessionCheckpointChannel, async (event, projectName, sessionId, checkpointName) => {
    assertTrustedSender(event);
    return sessionSnapshotManagementApplication.create({ projectName, sessionId, checkpointName });
  });
  ipcMain.handle(restoreSessionCheckpointChannel, async (event, projectName, sessionId, checkpointName) => {
    assertTrustedSender(event);
    return sessionSnapshotManagementApplication.restore({ projectName, sessionId, checkpointName });
  });
  ipcMain.handle(deleteSessionCheckpointChannel, async (event, projectName, sessionId, checkpointName) => {
    assertTrustedSender(event);
    return sessionSnapshotManagementApplication.remove({ projectName, sessionId, checkpointName });
  });
  ipcMain.handle(getSessionSnapshotStorageChannel, async (event, projectName, sessionId) => {
    assertTrustedSender(event);
    return sessionSnapshotManagementApplication.getStorage({ projectName, sessionId });
  });
  ipcMain.handle(cleanupSessionSnapshotOrphansChannel, async (event, projectName, sessionId, expectedOrphanBlobCount, expectedOrphanBlobBytes) => {
    assertTrustedSender(event);
    return sessionSnapshotManagementApplication.cleanupOrphans({ projectName, sessionId,
      expectedOrphanBlobCount, expectedOrphanBlobBytes });
  });
  ipcMain.handle(exportConversationClipboardChannel, async (event, projectName, sessionId, format) => {
    assertTrustedSender(event);
    const text = await conversationExportApplication.exportSession(projectName, sessionId, format);
    clipboard.writeText(text);
    return { status: 'copied', format };
  });
  ipcMain.handle(copyConversationCodeBlocksChannel, async (event, messageText) => {
    assertTrustedSender(event);
    const blocks = extractMarkdownCodeBlocks(messageText);
    if (!blocks.length) return { status: 'no-code', block_count: 0 };
    const text = blocks.join('\r\n\r\n');
    clipboard.writeText(text);
    return { status: 'copied', block_count: blocks.length };
  });
  ipcMain.handle(saveConversationFileChannel, async (event, projectName, sessionId, format) => {
    assertTrustedSender(event);
    return conversationExportApplication.saveSessionToFile(projectName, sessionId, format);
  });
  ipcMain.handle(importConversationChannel, async (event, projectName) => {
    assertTrustedSender(event);
    const selected = await conversationImportFileAdapter.selectAndRead();
    if (!selected) return { status: 'cancelled' };
    const choices = conversationImportApplication.getImportChoices(selected.content, selected.format);
    if (choices.length === 1) {
      return conversationImportApplication.importIntoProject(projectName, selected.content, selected.format, choices[0].id);
    }
    removeExpiredConversationImports();
    if (pendingConversationImports.size >= 8) {
      throw Object.assign(new Error('Too many pending conversation imports.'), { code: 'CONVERSATION_IMPORT_BUSY' });
    }
    const token = randomUUID();
    pendingConversationImports.set(token, { projectName, content: selected.content, format: selected.format, choices, createdAt: Date.now() });
    return { status: 'selection-required', importToken: token, choices };
  });
  ipcMain.handle(completeConversationImportChannel, async (event, token, conversationId) => {
    assertTrustedSender(event);
    removeExpiredConversationImports();
    const pending = pendingConversationImports.get(token);
    if (!pending || typeof conversationId !== 'string' || !pending.choices.some((choice) => choice.id === conversationId)) {
      throw Object.assign(new Error('Conversation import selection is invalid or expired.'), { code: 'CONVERSATION_IMPORT_SELECTION_INVALID' });
    }
    pendingConversationImports.delete(token);
    return conversationImportApplication.importIntoProject(pending.projectName, pending.content, pending.format, conversationId);
  });
  ipcMain.handle(cancelConversationImportChannel, async (event, token) => {
    assertTrustedSender(event);
    pendingConversationImports.delete(token);
    return { status: 'cancelled' };
  });
  ipcMain.handle(addConversationRequestChannel, async (event, projectName, sessionId, body) => {
    assertTrustedSender(event);
    return conversationApplication.addRequest(projectName, sessionId, body);
  });
  ipcMain.handle(translateConversationMessageChannel, async (event, operationId, sourceText, targetLanguage) => {
    assertTrustedSender(event);
    if (typeof operationId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(operationId)
        || activeTranslations.has(operationId)) {
      throw Object.assign(new Error('翻訳操作IDが不正か重複しています。'), { code: 'TRANSLATION_OPERATION_INVALID' });
    }
    const controller = new AbortController();
    activeTranslations.set(operationId, controller);
    try { return await messageTranslationApplication.translate(sourceText, targetLanguage, { signal: controller.signal }); }
    finally { activeTranslations.delete(operationId); }
  });
  ipcMain.handle(cancelConversationTranslationChannel, async (event, operationId) => {
    assertTrustedSender(event);
    const controller = activeTranslations.get(operationId);
    if (!controller) return false;
    controller.abort(new DOMException('Canceled by the user.', 'AbortError'));
    return true;
  });
  ipcMain.handle(suggestPromptAutocompleteChannel, async (event, operationId, draft) => {
    assertTrustedSender(event);
    if (typeof operationId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(operationId)
        || activePromptAutocompletes.has(operationId)) {
      throw Object.assign(new Error('文章補完操作IDが不正か重複しています。'), { code: 'PROMPT_AUTOCOMPLETE_OPERATION_INVALID' });
    }
    const controller = new AbortController();
    activePromptAutocompletes.set(operationId, controller);
    try { return await promptAutocompleteApplication.suggest(draft, { signal: controller.signal }); }
    finally { activePromptAutocompletes.delete(operationId); }
  });
  ipcMain.handle(cancelPromptAutocompleteChannel, async (event, operationId) => {
    assertTrustedSender(event);
    const controller = activePromptAutocompletes.get(operationId);
    if (!controller) return false;
    controller.abort(new DOMException('Canceled by the user.', 'AbortError'));
    return true;
  });
  ipcMain.handle(suggestFollowUpChannel, async (event, operationId, projectName, sessionId, entryIndex, requestId, candidateId) => {
    assertTrustedSender(event);
    if (typeof operationId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(operationId)
        || activeFollowUpSuggestions.has(operationId) || !Number.isSafeInteger(entryIndex) || entryIndex < 0
        || typeof requestId !== 'string' || typeof candidateId !== 'string') {
      throw Object.assign(new Error('追加候補操作の識別情報が不正です。'), { code: 'FOLLOW_UP_OPERATION_INVALID' });
    }
    const conversation = await conversationApplication.getConversation(projectName, sessionId);
    const entry = conversation.entries[entryIndex];
    const latestIndex = conversation.entries.reduce((latest, item, index) => item.kind === 'user_query' ? index : latest, -1);
    const candidate = entry?.response_candidates?.find((item) => item.id === candidateId);
    if (entryIndex !== latestIndex || entry?.kind !== 'user_query' || entry.entry_id !== requestId
        || entry.turn_status !== 'completed' || entry.active_candidate_id !== candidateId
        || typeof candidate?.response_text !== 'string' || !candidate.response_text.trim()) {
      throw Object.assign(new Error('追加候補には最新の完了turnと選択中の回答が必要です。'), { code: 'FOLLOW_UP_SOURCE_STALE' });
    }
    const controller = new AbortController();
    activeFollowUpSuggestions.set(operationId, controller);
    try { return await followUpSuggestionsApplication.suggest(entry.body, candidate.response_text, { signal: controller.signal }); }
    catch (error) {
      if (controller.signal.aborted && error?.name === 'AbortError') return { status: 'cancelled' };
      throw error;
    }
    finally { activeFollowUpSuggestions.delete(operationId); }
  });
  ipcMain.handle(cancelFollowUpChannel, async (event, operationId) => {
    assertTrustedSender(event);
    const controller = activeFollowUpSuggestions.get(operationId);
    if (!controller) return false;
    controller.abort(new DOMException('Canceled by the user.', 'AbortError'));
    return true;
  });
  ipcMain.handle(temporaryChatTurnChannel, async (event, operationId, state, requestText) => {
    assertTrustedSender(event);
    if (!await modelSettingsApplication.isModelAvailable()) {
      throw Object.assign(new Error('Model is unavailable.'), { code: 'MODEL_UNAVAILABLE' });
    }
    if (typeof operationId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(operationId)
        || activeTemporaryChatTurns.has(operationId)) {
      throw Object.assign(new Error('一時会話操作IDが不正か重複しています。'), { code: 'TEMPORARY_CHAT_OPERATION_INVALID' });
    }
    const controller = new AbortController();
    const operation = { controller, promise: null };
    activeTemporaryChatTurns.set(operationId, operation);
    operation.promise = temporaryChatApplication.turn(state, requestText, { signal: controller.signal });
    try { return await operation.promise; }
    finally { activeTemporaryChatTurns.delete(operationId); }
  });
  ipcMain.handle(cancelTemporaryChatChannel, async (event, operationId) => {
    assertTrustedSender(event);
    const operation = activeTemporaryChatTurns.get(operationId);
    if (!operation) return false;
    operation.controller.abort(new DOMException('Canceled by the user.', 'AbortError'));
    await operation.promise.catch(() => undefined);
    return true;
  });
  ipcMain.handle(favoriteConversationCandidateChannel, async (event, projectName, sessionId, requestId, candidateId, isFavorite) => {
    assertTrustedSender(event);
    return conversationApplication.setCandidateFavorite(projectName, sessionId, requestId, candidateId, isFavorite);
  });
  ipcMain.handle(setConversationEntryVisibilityChannel, async (event, projectName, sessionId, entryIndex, expectedKind, expectedBody, includedInContext) => {
    assertTrustedSender(event);
    return conversationApplication.setEntryVisibility(projectName, sessionId, entryIndex, expectedKind, expectedBody, includedInContext);
  });
  ipcMain.handle(setConversationUserQueryChannel, async (event, projectName, sessionId, entryIndex, expectedBody, body) => {
    assertTrustedSender(event);
    return conversationApplication.setUserQuery(projectName, sessionId, entryIndex, expectedBody, body);
  });
  ipcMain.handle(changeConversationEntryChannel, async (event, projectName, sessionId, operation, entryIndex, kind, expectedBody, body) => {
    assertTrustedSender(event);
    if (operation === 'delete') {
      if (kind === 'assistant_report') {
        const conversation = await conversationApplication.getConversation(projectName, sessionId);
        const entries = conversation.entries;
        const answer = entries[entryIndex];
        const last = entries.findLastIndex(entry => ['user_query', 'assistant_report'].includes(entry.kind));
        const requestIndex = entries.findIndex(entry => entry.kind === 'user_query' && entry.entry_id === answer?.parent_entry_id);
        const importedOwner = answer?.imported === true && Array.isArray(answer.response_candidates);
        const owner = importedOwner ? answer : requestIndex >= 0 ? entries[requestIndex] : null;
        const candidates = owner?.response_candidates ?? [];
        if (entryIndex === last && answer?.kind === kind && answer.body === expectedBody && candidates.length > 1) {
          const selected = candidates.findIndex(candidate => candidate.id === owner.active_candidate_id);
          if (selected < 0 || candidates[selected].response_text !== expectedBody) {
            throw Object.assign(new Error('The selected response has changed.'), { code: 'CONVERSATION_ENTRY_CHANGED' });
          }
          const next = candidates[selected > 0 ? selected - 1 : 1];
          await responseCandidateSelectionApplication.select({ projectName, sessionId,
            entryIndex: importedOwner ? entryIndex : requestIndex, requestId: owner.entry_id, candidateId: next.id });
          return conversationApplication.deleteInactiveCandidate(projectName, sessionId, entryIndex, expectedBody, candidates[selected].id);
        }
      }
      return conversationApplication.deleteEntry(projectName, sessionId, entryIndex, kind, expectedBody);
    }
    if (operation === 'answer' && kind === 'assistant_report') return conversationApplication.setAnswer(projectName, sessionId, entryIndex, expectedBody, body);
    throw new TypeError('Invalid conversation operation.');
  });
  ipcMain.handle(selectConversationCandidateChannel, async (event, projectName, sessionId, entryIndex, requestId, candidateId) => {
    assertTrustedSender(event);
    return responseCandidateSelectionApplication.select({ projectName, sessionId, entryIndex, requestId, candidateId });
  });
  ipcMain.handle(listWorkspaceArtifactsChannel, async (event, projectName, sessionId, entryIndex, candidateId) => {
    assertTrustedSender(event);
    return workspaceArtifactPreviewApplication.list({ projectName, sessionId, queryEntryIndex: entryIndex, candidateId });
  });
  ipcMain.handle(accessWorkspaceArtifactChannel, async (event, projectName, sessionId, queryEntryIndex, candidateId, relativePath, action) => {
    assertTrustedSender(event);
    return workspaceArtifactPreviewApplication.access({ projectName, sessionId, queryEntryIndex, candidateId, relativePath, action });
  });
  ipcMain.handle(readWorkspaceArtifactChannel, async (event, projectName, sessionId, entryIndex, candidateId, relativePath) => {
    assertTrustedSender(event);
    return workspaceArtifactPreviewApplication.read({ projectName, sessionId, queryEntryIndex: entryIndex, candidateId, relativePath });
  });
  ipcMain.handle(compareConversationModelsChannel, async (event, operationId, input) => {
    assertTrustedSender(event);
    if (typeof operationId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(operationId)
        || activeModelComparisons.has(operationId)) {
      throw Object.assign(new Error('モデル比較操作IDが不正か重複しています。'), { code: 'MODEL_COMPARISON_OPERATION_INVALID' });
    }
    const controller = new AbortController();
    activeModelComparisons.set(operationId, controller);
    try { return await modelComparisonSaveApplication.compareAndSave({ ...input, signal: controller.signal }); }
    finally { activeModelComparisons.delete(operationId); }
  });
  ipcMain.handle(cancelConversationModelComparisonChannel, async (event, operationId) => {
    assertTrustedSender(event);
    const controller = activeModelComparisons.get(operationId);
    if (!controller) return false;
    controller.abort(new DOMException('Canceled by the user.', 'AbortError'));
    return true;
  });
  ipcMain.handle(previewResponseRefinementChannel, async (event, input) => {
    assertTrustedSender(event);
    return responseRefinementApplication.preview(input);
  });
  ipcMain.handle(acceptResponseRefinementChannel, async (event, preview, revisedText) => {
    assertTrustedSender(event);
    return responseRefinementApplication.accept(preview, revisedText);
  });
  ipcMain.handle(cancelResponseRefinementChannel, async (event, preview) => {
    assertTrustedSender(event);
    return responseRefinementApplication.cancel(preview);
  });
  ipcMain.handle(runConversationWorkflowChannel, async (event, projectName, sessionId, request, referenceAttachments,
    referenceAttachmentHashes, continueReporter = false, capturePromptInspection = false, mediaAttachments, regenerate, operationId, retryRequest, clarificationResponse, requestParameters, mediaSettings) => {
    assertTrustedSender(event);
    const reportFailure = error => {
      const report = createWorkflowFailureReport(error);
      try { onWorkflowFailure(report); } catch { /* 診断失敗は応答を妨げない。 */ }
      return { workflow_failure: report };
    };
    if (!await modelSettingsApplication.isModelAvailable()) {
      return reportFailure(Object.assign(new Error('Model is unavailable.'), { code: 'MODEL_UNAVAILABLE', workflowRecovery: 'not_required' }));
    }
    if (typeof capturePromptInspection !== 'boolean') {
      throw Object.assign(new TypeError('Prompt Inspection flag must be boolean.'), { code: 'PROMPT_INSPECTION_FLAG_INVALID' });
    }
    const capture = capturePromptInspection ? createPromptInspectionCapture({ enabled: true }) : undefined;
    if (operationId !== undefined && (typeof operationId !== 'string'
        || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(operationId)
        || activeConversationWorkflows.has(operationId))) {
      throw Object.assign(new TypeError('Invalid or duplicate workflow operation ID.'), { code: 'WORKFLOW_OPERATION_INVALID' });
    }
    const controller = operationId === undefined ? undefined : new AbortController();
    const mediaJobs = new Map();
    if (controller) activeMediaJobs.set(operationId, { sender: event.sender.id, jobs: mediaJobs });
    if (controller) activeConversationWorkflows.set(operationId, controller);
    try {
      const result = await conversationWorkflowApplication({ projectName, sessionId, request,
      ...(mediaSettings === undefined ? {} : { mediaSettings }),
      ...(controller ? { signal: controller.signal } : {}),
      ...(controller ? { mediaSignalFor: index => {
        if (!Number.isSafeInteger(index) || index < 0 || index >= 64) throw new TypeError('Invalid media job index.');
        if (!mediaJobs.has(index)) mediaJobs.set(index, new AbortController());
        return AbortSignal.any([controller.signal, mediaJobs.get(index).signal]);
      } } : {}),
        ...(retryRequest === undefined ? {} : { retryRequest }),
      ...(clarificationResponse === undefined ? {} : { resume: true, clarificationResponse }),
      ...(requestParameters === undefined ? {} : { requestParameters }),
      ...(referenceAttachments === undefined ? {} : { referenceAttachments }),
      ...(referenceAttachmentHashes === undefined ? {} : { referenceAttachmentHashes }),
      ...(mediaAttachments === undefined ? {} : { mediaAttachments }),
      ...(regenerate === undefined ? {} : { regenerate }),
      ...(continueReporter ? { continueReporter: true } : {}),
      ...(operationId ? { onWorkflowProgress: (progress) => {
        if (event.sender && !event.sender.isDestroyed?.()) {
          try { event.sender.send?.('ataraxia:conversation:workflow-progress', { operationId, ...progress }); }
          catch { /* The window may have closed during execution. */ }
        }
      } } : {}),
      ...(capture ? { onPromptInspectionEvent: (inspectionEvent) => capture.record(inspectionEvent) } : {}) });
      if (!capture) return result;
      const events = capture.finish();
      return { ...result, prompt_inspection: { events, text: formatPromptInspection(events) } };
    } catch (error) {
      if (controller?.signal.aborted) throw error;
      return reportFailure(error);
    }
    finally {
      if (controller) { activeConversationWorkflows.delete(operationId); activeMediaJobs.delete(operationId); }
    }
  });
  ipcMain.handle(stopConversationWorkflowChannel, async (event, operationId) => {
    assertTrustedSender(event);
    const controller = activeConversationWorkflows.get(operationId);
    if (!controller || controller.signal.aborted) return false;
    controller.abort(new DOMException('Workflow stopped by user.', 'AbortError'));
    return true;
  });
  ipcMain.handle('ataraxia:conversation:cancel-media-job', (event, operationId, index) => {
    assertTrustedSender(event);
    const operation = activeMediaJobs.get(operationId);
    const job = operation?.sender === event.sender.id ? operation.jobs.get(index) : undefined;
    if (!job || job.signal.aborted) return false;
    job.abort();
    return true;
  });
  if (conversationAttachmentFilePort) {
    if (typeof conversationAttachmentFilePort.pick !== 'function' || typeof getAttachmentMediaLimits !== 'function'
        || typeof resolveWorkspace !== 'function' || typeof sessionExecutionStore?.getExecutionData !== 'function') {
      throw new TypeError('会話添付の接続が不足しています。');
    }
    ipcMain.handle(pickConversationAttachmentsChannel, async (event, projectName, sessionId) => {
      assertTrustedSender(event);
      const { task } = await sessionExecutionStore.getExecutionData(projectName, sessionId);
      const workspaceRoot = await resolveWorkspace({ projectName, sessionId, task });
      return conversationAttachmentFilePort.pick({ parentWindow: getMainWindow(), workspaceRoot, ...await getAttachmentMediaLimits() });
    });
  }
  if (workspaceReferenceFilePort) {
    if (typeof workspaceReferenceFilePort.pick !== 'function' || typeof resolveWorkspace !== 'function'
        || typeof sessionExecutionStore?.getExecutionData !== 'function') {
      throw new TypeError('Workspace reference picker dependencies are incomplete.');
    }
    ipcMain.handle(pickWorkspaceReferenceChannel, async (event, projectName, sessionId) => {
      assertTrustedSender(event);
      const { task } = await sessionExecutionStore.getExecutionData(projectName, sessionId);
      const workspaceRoot = await resolveWorkspace({ projectName, sessionId, task });
      return workspaceReferenceFilePort.pick({ parentWindow: getMainWindow(), workspaceRoot });
    });
  }
  ipcMain.handle(getCommandApprovalsChannel, async (event, projectName, sessionId) => {
    assertTrustedSender(event);
    return conversationWorkflowApplication.getCommandApprovals({ projectName, sessionId });
  });
  ipcMain.handle(updateCommandApprovalsChannel, async (event, projectName, sessionId, commandIds, recovery) => {
    assertTrustedSender(event);
    return conversationWorkflowApplication.updateCommandApprovals({ projectName, sessionId, commandIds, ...(recovery === undefined ? {} : { recovery }) });
  });
  ipcMain.handle(getCommandPolicyChannel, async (event) => {
    assertTrustedSender(event);
    return commandPolicyApplication.getAllowedCommands();
  });
  ipcMain.handle(updateCommandPolicyChannel, async (event, rules) => {
    assertTrustedSender(event);
    return commandPolicyApplication.updateAllowedCommands(rules);
  });
  ipcMain.handle(getModelSettingsChannel, async (event) => {
    assertTrustedSender(event);
    return modelSettingsApplication.getSettings();
  });
  ipcMain.handle(updateModelSettingsChannel, async (event, candidate) => {
    assertTrustedSender(event);
    return modelSettingsApplication.updateSettings(candidate);
  });
  ipcMain.handle(createModelProfileChannel, async (event, profile) => {
    assertTrustedSender(event);
    return modelSettingsApplication.createProfile(profile);
  });
  ipcMain.handle(resetModelProfilesChannel, async (event) => {
    assertTrustedSender(event);
    return modelSettingsApplication.resetProfiles();
  });
  ipcMain.handle(updateModelProfileChannel, async (event, profile) => {
    assertTrustedSender(event);
    return modelSettingsApplication.updateProfile(profile);
  });
  ipcMain.handle(deleteModelProfileChannel, async (event, profileId) => {
    assertTrustedSender(event);
    return modelSettingsApplication.deleteProfile(profileId);
  });
  ipcMain.handle(testModelConnectionChannel, async (event, profileId) => {
    assertTrustedSender(event);
    return modelSettingsApplication.testConnection(profileId);
  });
  ipcMain.handle(modelAvailabilityChannel, async (event) => {
    assertTrustedSender(event);
    return modelSettingsApplication.isModelAvailable();
  });
  ipcMain.handle(addKoboldCppModelDirectoryChannel, async (event, kind) => {
    assertTrustedSender(event);
    return modelSettingsApplication.addModelDirectory(kind);
  });
  ipcMain.handle(removeKoboldCppModelDirectoryChannel, async (event, kind, directory) => {
    assertTrustedSender(event);
    return modelSettingsApplication.removeModelDirectory(kind, directory);
  });
  ipcMain.handle(listKoboldCppModelFilesChannel, async (event, kind) => {
    assertTrustedSender(event);
    return modelSettingsApplication.listInstalledModelFiles(kind);
  });
  ipcMain.handle(selectInstalledKoboldCppModelFileChannel, async (event, kind, selectedPath) => {
    assertTrustedSender(event);
    return modelSettingsApplication.selectInstalledModelFile(kind, selectedPath);
  });
  ipcMain.handle(getModelParameterPresetsChannel, async (event) => {
    assertTrustedSender(event); return modelParameterPresetApplication.getCatalog();
  });
  ipcMain.handle(getSessionModelParameterPresetChannel, async (event, projectName, sessionId) => {
    assertTrustedSender(event); return sessionModelParameterPresetApplication.getSelection(projectName, sessionId);
  });
  ipcMain.handle(setSessionModelParameterPresetChannel, async (event, projectName, sessionId, presetId) => {
    assertTrustedSender(event); return sessionModelParameterPresetApplication.setSelection(projectName, sessionId, presetId);
  });
  ipcMain.handle(selectModelParameterPresetChannel, async (event, presetId) => {
    assertTrustedSender(event); return modelParameterPresetApplication.select(presetId);
  });
  ipcMain.handle(createModelParameterPresetChannel, async (event, name, requestParameters) => {
    assertTrustedSender(event); return modelParameterPresetApplication.create(name, requestParameters);
  });
  ipcMain.handle(saveModelParameterPresetChannel, async (event, presetId, values) => {
    assertTrustedSender(event); return modelParameterPresetApplication.saveValues(presetId, values);
  });
  ipcMain.handle(renameModelParameterPresetChannel, async (event, presetId, name) => {
    assertTrustedSender(event); return modelParameterPresetApplication.rename(presetId, name);
  });
  ipcMain.handle(deleteModelParameterPresetChannel, async (event, presetId) => {
    assertTrustedSender(event); return modelParameterPresetApplication.delete(presetId);
  });
  ipcMain.handle(previewModelParameterPresetImportChannel, async (event) => {
    assertTrustedSender(event);
    const selection = await externalModelParameterPresetImportFileAdapter.selectAndRead();
    return selection ? modelParameterPresetApplication.prepareImport(selection.content) : null;
  });
  ipcMain.handle('ataraxia:models:preview-library-preset-import', async (event, entries) => {
    assertTrustedSender(event); return modelParameterPresetApplication.prepareLibraryImport(entries);
  });
  ipcMain.handle(saveModelParameterPresetImportChannel, async (event, reviewId, reviewedPresets) => {
    assertTrustedSender(event); return modelParameterPresetApplication.saveReviewedImport(reviewId, reviewedPresets);
  });
  ipcMain.handle(cancelModelParameterPresetImportChannel, async (event, reviewId) => {
    assertTrustedSender(event); return modelParameterPresetApplication.cancelImport(reviewId);
  });
  ipcMain.handle(getGuiThemeChannel, async (event) => {
    assertTrustedSender(event);
    return guiThemeApplication.getTheme();
  });
  if (typeof getInterfaceLocale === 'function') {
    ipcMain.handle(getUiLocaleChannel, async (event) => {
      assertTrustedSender(event);
      return getInterfaceLocale();
    });
  }
  ipcMain.handle(setGuiThemeChannel, async (event, selection) => {
    assertTrustedSender(event);
    return guiThemeApplication.setTheme(selection);
  });
  ipcMain.handle(getGuiDisplayChannel, async (event) => {
    assertTrustedSender(event); return guiThemeApplication.getDisplaySettings();
  });
  ipcMain.handle(setGuiDisplayChannel, async (event, settings) => {
    assertTrustedSender(event); return guiThemeApplication.setDisplaySettings(settings);
  });
  if (configurationSettings) {
    ipcMain.handle(getApplicationConfigChannel, async (event) => {
      assertTrustedSender(event); return configurationSettings.get();
    });
    ipcMain.handle(getApplicationConfigDefaultChannel, async (event, path) => {
      assertTrustedSender(event); return configurationSettings.getDefault(path);
    });
    if (configurationSettingReferenceApplication) {
      ipcMain.handle(searchApplicationConfigReferencesChannel, async (event, query, limit) => {
        assertTrustedSender(event);
        return configurationSettingReferenceApplication.search(query, limit);
      });
    }
    if (configurationChangeApplication) {
      for (const [name, operation] of Object.entries({
        apply: (changes, context) => configurationChangeApplication.apply(changes, context),
        explicit: (instruction, context) => configurationChangeApplication.explicit(instruction, context),
        list: () => configurationChangeApplication.list(),
        restore: (id, context) => configurationChangeApplication.restore(id, context),
      })) ipcMain.handle('ataraxia:configuration-change:' + name, async (event, ...args) => {
        assertTrustedSender(event);
          const result = await operation(...args);
          const entry = name === 'explicit' ? result.entry : result;
          if (entry?.changes?.some(change => change.path.startsWith('gui.'))) {
            guiThemeApplication.synchronizeConfiguration(configurationSettings.get().gui);
          }
          if (entry?.changes?.some(change => change.path.startsWith('koboldcpp.'))) {
            setImmediate(restartApplication);
          }
          return result;
      });
    }
    ipcMain.handle('ataraxia:application-config:set-many', async (event, changes) => {
      assertTrustedSender(event);
      if (!Array.isArray(changes) || changes.some(({ path } = {}) => typeof path !== 'string'
          || ['gui.background_image', 'gui.background_view', 'gui.background_folders', 'gui.panel_opacity', 'gui.panel_blur', 'gui.panel_blur_disabled'].includes(path)
          || path.startsWith('gui.background_view.'))) throw new TypeError('Use the dedicated settings controls.');
      // まとめて保存する設定は、他の編集中の値を失わないよう再起動を利用者に委ねる。
      return configurationSettings.setMany(changes);
    });
    ipcMain.handle(setApplicationConfigChannel, async (event, path, value) => {
      assertTrustedSender(event);
      if (['gui.background_image', 'gui.background_view', 'gui.background_folders', 'gui.panel_opacity', 'gui.panel_blur', 'gui.panel_blur_disabled'].includes(path)
          || (typeof path === 'string' && path.startsWith('gui.background_view.'))) {
        throw new TypeError('Use the background controls.');
      }
      const result = await configurationSettings.set(path, value);
      if (typeof path === 'string' && path.startsWith('koboldcpp.')) setImmediate(restartApplication);
      return result;
    });
    ipcMain.handle(resetBackendExecutionChannel, async (event, backend) => {
      assertTrustedSender(event);
      return configurationSettings.resetBackendExecution(backend);
    });
    ipcMain.handle(resetApplicationConfigChannel, async (event) => {
      assertTrustedSender(event);
      const result = await configurationSettings.reset();
      setImmediate(restartApplication);
      return result;
    });
  }
  ipcMain.handle(getResponseRefinementsChannel, async (event, projectName) => {
    assertTrustedSender(event);
    return application.getResponseRefinements(projectName);
  });
  ipcMain.handle(setResponseRefinementsChannel, async (event, projectName, templates) => {
    assertTrustedSender(event);
    return application.setResponseRefinements(projectName, templates);
  });
  ipcMain.handle(getQuickRequestsChannel, async (event, projectName) => {
    assertTrustedSender(event);
    return application.getQuickRequests(projectName);
  });
  ipcMain.handle(setQuickRequestsChannel, async (event, projectName, templates) => {
    assertTrustedSender(event);
    return application.setQuickRequests(projectName, templates);
  });
  ipcMain.handle(previewQuickRequestImportChannel, async (event, projectName, jsonText) => {
    assertTrustedSender(event);
    return application.previewOpenWebUiQuickRequestImport(projectName, jsonText);
  });
  ipcMain.handle(getQuickRequestVariablesChannel, async (event, text) => {
    assertTrustedSender(event);
    return application.getQuickRequestVariables(text);
  });
  ipcMain.handle(expandQuickRequestChannel, async (event, text, context, values) => {
    assertTrustedSender(event);
    return application.expandQuickRequest(text, context, values);
  });
  ipcMain.handle(previewPromptPresetImportChannel, async (event, scope, target) => {
    assertTrustedSender(event);
    const selection = await promptPresetImportFileAdapter.selectAndRead();
    if (!selection) return null;
    return promptComponentImportApplication.prepareImport({ scope, target, content: selection.content });
  });
  ipcMain.handle(preparePromptComponentEditChannel, async (event, input) => {
    assertTrustedSender(event);
    return promptComponentImportApplication.prepareEdit(input);
  });
  ipcMain.handle(savePromptPresetImportChannel, async (event, input) => {
    assertTrustedSender(event);
    return promptComponentImportApplication.saveReviewed(input);
  });
  ipcMain.handle(getCommonPromptChannel, async (event, input) => {
    assertTrustedSender(event);
    return promptVersionApplication.getCommon(input);
  });
  ipcMain.handle(setCommonPromptChannel, async (event, input) => {
    assertTrustedSender(event);
    return promptVersionApplication.setCommon(input);
  });
  ipcMain.handle(listPromptVersionsChannel, async (event, input) => {
    assertTrustedSender(event);
    return promptVersionApplication.list(input);
  });
  ipcMain.handle(savePromptVersionChannel, async (event, input) => {
    assertTrustedSender(event);
    return promptVersionApplication.save(input);
  });
  ipcMain.handle(importPromptVersionChannel, async (event, input) => {
    assertTrustedSender(event);
    return promptVersionApplication.importVersion(input);
  });
  ipcMain.handle(restorePromptVersionChannel, async (event, input) => {
    assertTrustedSender(event);
    return promptVersionApplication.restore(input);
  });
  if (mstyPromptImportApplication && mstyPromptLibraryFileAdapter) {
    ipcMain.handle(previewMstyImportChannel, async (event, projectName) => {
      assertTrustedSender(event);
      return mstyPromptImportApplication.prepareImport({ projectName });
    });
    ipcMain.handle(saveMstyImportChannel, async (event, input) => {
      assertTrustedSender(event);
      return mstyPromptImportApplication.saveReviewed(input);
    });
  }
  if (knowledgeNoteImportApplication) {
    for (const method of ['prepareEdit', 'prepareImport', 'saveReviewed']) if (typeof knowledgeNoteImportApplication[method] !== 'function') {
      throw new TypeError('Knowledge note import application is incomplete.');
    }
    ipcMain.handle(prepareKnowledgeNoteEditChannel, async (event, projectName) => {
      assertTrustedSender(event);
      return knowledgeNoteImportApplication.prepareEdit({ projectName });
    });
    ipcMain.handle(previewKnowledgeNoteImportChannel, async (event, projectName) => {
      assertTrustedSender(event);
      return knowledgeNoteImportApplication.prepareImport({ projectName });
    });
    ipcMain.handle(saveKnowledgeNoteImportChannel, async (event, input) => {
      assertTrustedSender(event);
      return knowledgeNoteImportApplication.saveReviewed(input);
    });
  }
  if (personalMemoryApplication) {
    ipcMain.handle(previewPersonalMemoryChannel, async (event) => {
      assertTrustedSender(event);
      return personalMemoryApplication.prepareManagement();
    });
    ipcMain.handle(savePersonalMemoryChannel, async (event, input) => {
      assertTrustedSender(event);
      return personalMemoryApplication.saveReviewed(input);
    });
    ipcMain.handle(searchPersonalMemoryChannel, async (event, filters) => {
      assertTrustedSender(event);
      return personalMemoryApplication.getInsertionCandidates(filters);
    });
    ipcMain.handle(formatPersonalMemoryChannel, async (event, id) => {
      assertTrustedSender(event);
      return personalMemoryApplication.formatInsertion(id);
    });
  }
  if (ragSettingsApplication) {
    if (workspaceIndexManagement) {
      for (const [channel, operation] of [
        ['status', (identity) => workspaceIndexManagement.getStatus(identity)],
        ['rebuild', (identity) => workspaceIndexManagement.rebuild(identity)],
        ['cancel', (identity) => workspaceIndexManagement.cancel(identity)],
        ['search', (identity) => workspaceIndexManagement.search(identity)],
      ]) {
        ipcMain.handle(`ataraxia:workspace-index:${channel}`, async (event, identity) => {
          assertTrustedSender(event);
          return operation(identity);
        });
      }
    }
    if (conversationReferenceBackground) {
      ipcMain.handle('ataraxia:rag-settings:index-status', async (event, projectName, sessionId, retry) => {
        assertTrustedSender(event);
        if (typeof sessionId !== 'string' || !sessionId) throw new TypeError('A session is required.');
        await ragSettingsApplication.get(projectName, sessionId);
        const identity = { projectName, sessionId };
        if (retry === true) conversationReferenceBackground.schedule(identity);
        else conversationReferenceBackground.ensure(identity);
        return conversationReferenceBackground.getStatus(identity);
      });
    }
    ipcMain.handle('ataraxia:rag-settings:get', async (event, projectName, sessionId) => {
      assertTrustedSender(event); return ragSettingsApplication.get(projectName, sessionId);
    });
    ipcMain.handle('ataraxia:rag-settings:set-project', async (event, projectName, settings) => {
      assertTrustedSender(event); return ragSettingsApplication.setProject(projectName, settings);
    });
    ipcMain.handle('ataraxia:rag-settings:set-session', async (event, projectName, sessionId, settings) => {
      assertTrustedSender(event); return ragSettingsApplication.setSession(projectName, sessionId, settings);
    });
  }
  if (structuredStateApplication) {
    ipcMain.handle('ataraxia:structured-state:catalog', async (event, ...args) => { assertTrustedSender(event); return structuredStateApplication.catalog(...args); });
    ipcMain.handle('ataraxia:structured-state:get', async (event, ...args) => { assertTrustedSender(event); return structuredStateApplication.get(...args); });
    ipcMain.handle('ataraxia:structured-state:saveCatalog', async (event, ...args) => { assertTrustedSender(event); return structuredStateApplication.saveCatalog(...args); });
    ipcMain.handle('ataraxia:structured-state:select', async (event, ...args) => { assertTrustedSender(event); return structuredStateApplication.select(...args); });
    ipcMain.handle('ataraxia:structured-state:edit', async (event, ...args) => { assertTrustedSender(event); return structuredStateApplication.edit(...args); });
    ipcMain.handle('ataraxia:structured-state:configure', async (event, ...args) => { assertTrustedSender(event); return structuredStateApplication.configure(...args); });
  }
  if (agentProfileApplication) {
    for (const method of ['list', 'prepareManagement', 'saveReviewed', 'setDefault', 'setSession', 'getSessionSelection', 'setProject', 'resolve']) {
      if (typeof agentProfileApplication[method] !== 'function') throw new TypeError(`Agent profile IPC requires ${method}.`);
    }
    ipcMain.handle(listAgentProfilesChannel, async (event) => { assertTrustedSender(event); return agentProfileApplication.list(); });
    ipcMain.handle(setAgentProfileDefaultChannel, async (event, id) => { assertTrustedSender(event); return agentProfileApplication.setDefault(id); });
    ipcMain.handle(setSessionAgentProfileChannel, async (event, projectName, sessionId, id) => { assertTrustedSender(event); return agentProfileApplication.setSession(projectName, sessionId, id); });
    ipcMain.handle(setProjectAgentProfileChannel, async (event, projectName, id) => { assertTrustedSender(event); return agentProfileApplication.setProject(projectName, id); });
    ipcMain.handle(resolveAgentProfileChannel, async (event, projectName, sessionId) => { assertTrustedSender(event); return agentProfileApplication.resolve(projectName, sessionId); });
    ipcMain.handle(previewAgentProfileCatalogChannel, async (event) => { assertTrustedSender(event); return agentProfileApplication.prepareManagement(); });
    ipcMain.handle(saveAgentProfileCatalogChannel, async (event, input) => { assertTrustedSender(event); return agentProfileApplication.saveReviewed(input); });
    ipcMain.handle(getSessionAgentProfileSelectionChannel, async (event, projectName, sessionId) => { assertTrustedSender(event); return agentProfileApplication.getSessionSelection(projectName, sessionId); });
  }
  if (agentProfileImportApplication) {
    if (typeof agentProfileImportApplication.prepareSillyTavern !== 'function'
        || typeof agentProfileImportApplication.prepareOpenWebUiSkills !== 'function'
        || typeof agentProfileImportApplication.saveReviewed !== 'function'
        || typeof agentProfileImportFileAdapter?.selectSillyTavern !== 'function'
        || typeof agentProfileImportFileAdapter?.selectOpenWebUiSkills !== 'function') {
      throw new TypeError('Agent profile import IPC dependencies are incomplete.');
    }
    ipcMain.handle(previewSillyTavernProfileChannel, async (event) => {
      assertTrustedSender(event);
      const source = await agentProfileImportFileAdapter.selectSillyTavern();
      return source ? agentProfileImportApplication.prepareSillyTavern(source) : null;
    });
    ipcMain.handle(previewOpenWebUiSkillsChannel, async (event) => {
      assertTrustedSender(event);
      const source = await agentProfileImportFileAdapter.selectOpenWebUiSkills();
      return source ? agentProfileImportApplication.prepareOpenWebUiSkills(source) : null;
    });
    ipcMain.handle('ataraxia:agent-profiles:save-import', async (event, input) => {
      assertTrustedSender(event);
      try { return await agentProfileImportApplication.saveReviewed(input); }
      catch (error) {
        if (error?.code === 'AGENT_PROFILE_IMPORT_STALE' || error?.code === 'AGENT_PROFILE_EXISTS') {
          return { status: 'rejected', code: error.code };
        }
        throw error;
      }
    });
  }

  return () => {
    ipcMain.removeHandler('ataraxia:directory:open-related');
    ipcMain.removeHandler(openDataDirectoryChannel);
    ipcMain.removeHandler(openLogDirectoryChannel);
    for (const controller of activeModelComparisons.values()) controller.abort(new DOMException('Application window closed.', 'AbortError'));
    activeModelComparisons.clear();
    for (const controller of activeTranslations.values()) controller.abort(new DOMException('Application window closed.', 'AbortError'));
    activeTranslations.clear();
    for (const controller of activePromptAutocompletes.values()) controller.abort(new DOMException('Application window closed.', 'AbortError'));
    activePromptAutocompletes.clear();
    for (const controller of activeFollowUpSuggestions.values()) controller.abort(new DOMException('Application window closed.', 'AbortError'));
    activeFollowUpSuggestions.clear();
    followUpSuggestionsApplication.cancelAll();
    promptAutocompleteApplication.cancelAll();
    messageTranslationApplication.cancelAll();
    for (const operation of activeTemporaryChatTurns.values()) operation.controller.abort(new DOMException('Application window closed.', 'AbortError'));
    activeTemporaryChatTurns.clear();
    temporaryChatApplication.cancelAll();
    ipcMain.removeHandler(listChannel);
    ipcMain.removeHandler(createChannel);
    ipcMain.removeHandler(renameChannel);
    ipcMain.removeHandler(deleteChannel);
    ipcMain.removeHandler(getSettingsChannel);
    ipcMain.removeHandler(getGlobalCoreWorkflowChannel);
    ipcMain.removeHandler(setGlobalCoreWorkflowChannel);
    if (openApiApplication) {
      ipcMain.removeHandler(listOpenApiServersChannel);
      ipcMain.removeHandler(updateOpenApiServersChannel);
      ipcMain.removeHandler(discoverOpenApiOperationsChannel);
      ipcMain.removeHandler(runOpenApiOperationChannel);
      if (openApiCredentialVault) {
        ipcMain.removeHandler(setOpenApiCredentialChannel);
        ipcMain.removeHandler(getOpenApiCredentialStatusChannel);
        ipcMain.removeHandler(deleteOpenApiCredentialChannel);
      }
    }
    if (webResearchApplication) for (const channel of [webGetSettingsChannel, webUpdateSettingsChannel, webSearchChannel, webReadPageChannel]) ipcMain.removeHandler(channel);
    if (mediaToolsApplication) for (const channel of [pickWorkspaceMediaChannel, captionImageChannel, transcribeAudioChannel]) ipcMain.removeHandler(channel);
    if (mediaToolsApplication?.processAttachment) ipcMain.removeHandler(processAttachmentMediaChannel);
    if (typeof workspaceMediaFilePort?.readSelected === 'function') ipcMain.removeHandler(conversationMediaPreviewChannel);
    if (typeof workspaceMediaFilePort?.readSelected === 'function' && typeof importConversationImage === 'function') ipcMain.removeHandler(conversationImageReferenceChannel);
    if (koboldcppBuildSelectionApplication) ipcMain.removeHandler(selectKoboldCppBuildChannel);
    if (koboldcppReleaseApplication) ipcMain.removeHandler(installKoboldCppChannel);
    if (koboldcppProcessApplication) {
      ipcMain.removeHandler(koboldCppProcessStartChannel);
      ipcMain.removeHandler(koboldCppProcessStopChannel);
      ipcMain.removeHandler(koboldCppProcessStatusChannel);
    }
    // 所有プロセスの停止はアプリ終了時の shutdown に集約する。
    if (llamaCppApplication) {
      for (const channel of ['ataraxia:models:llama-cpp-status', 'ataraxia:models:install-llama-cpp',
        'ataraxia:models:start-llama-cpp', 'ataraxia:models:stop-llama-cpp']) ipcMain.removeHandler(channel);
    }
    if (mcpServerApplication) {
      for (const [operationId, controller] of activeMcpToolCalls) {
        controller.abort(new DOMException('Application window closed.', 'AbortError'));
      }
      activeMcpToolCalls.clear();
      ipcMain.removeHandler(listMcpServersChannel);
      ipcMain.removeHandler(updateMcpServersChannel);
      ipcMain.removeHandler(discoverMcpToolsChannel);
      ipcMain.removeHandler(callMcpToolChannel);
      ipcMain.removeHandler(cancelMcpToolCallChannel);
      ipcMain.removeHandler(discoverMcpResourcesChannel);
      ipcMain.removeHandler(readMcpResourceChannel);
      ipcMain.removeHandler(discoverMcpPromptsChannel);
      ipcMain.removeHandler(getMcpPromptChannel);
      if (mcpCredentialVault) {
        ipcMain.removeHandler(setMcpCredentialChannel);
        ipcMain.removeHandler(getMcpCredentialStatusChannel);
        ipcMain.removeHandler(deleteMcpCredentialChannel);
        ipcMain.removeHandler(beginMcpOAuthChannel);
        ipcMain.removeHandler(completeMcpOAuthChannel);
        ipcMain.removeHandler(cancelMcpOAuthChannel);
        ipcMain.removeHandler(mcpOAuthStatusChannel);
        ipcMain.removeHandler(disconnectMcpOAuthChannel);
      }
    }
    ipcMain.removeHandler(listSessionsChannel);
    if (sessionSummaryApplication) {
      for (const controller of activeSessionSummaryGenerations.values()) {
        controller.abort(new DOMException('Application window closed.', 'AbortError'));
      }
      activeSessionSummaryGenerations.clear();
      for (const channel of [getSessionSummaryChannel, saveSessionSummaryChannel, generateSessionSummaryChannel,
        cancelSessionSummaryChannel, restoreSessionSummaryChannel]) ipcMain.removeHandler(channel);
    }
    ipcMain.removeHandler(getSessionBranchNavigationChannel);
    ipcMain.removeHandler(searchSessionsChannel);
    if (relatedConversationSearchApplication) {
      for (const controller of activeRelatedConversationSearches.values()) {
        controller.abort(new DOMException('Application window closed.', 'AbortError'));
      }
      activeRelatedConversationSearches.clear();
      ipcMain.removeHandler(searchRelatedConversationChannel);
      ipcMain.removeHandler(cancelRelatedConversationSearchChannel);
    }
    ipcMain.removeHandler(recentSessionsChannel);
    ipcMain.removeHandler(createSessionChannel);
    ipcMain.removeHandler(renameSessionChannel);
    ipcMain.removeHandler(deleteSessionChannel);
    ipcMain.removeHandler(branchSessionChannel);
    ipcMain.removeHandler(setSessionTagsChannel);
    ipcMain.removeHandler(setSessionStatusChannel);
    ipcMain.removeHandler(setSessionPriorityChannel);
    ipcMain.removeHandler(setSessionPinnedChannel);
    ipcMain.removeHandler(setSessionArchivedChannel);
    ipcMain.removeHandler(setSessionUnreadChannel);
    ipcMain.removeHandler('ataraxia:sessions:restore-classification');
    ipcMain.removeHandler(getConversationChannel);
    ipcMain.removeHandler(countConversationBodyTokensChannel);
    ipcMain.removeHandler(canContinueReporterChannel);
    ipcMain.removeHandler(recoveryAvailabilityChannel);
    ipcMain.removeHandler(listSessionCheckpointsChannel);
    ipcMain.removeHandler(createSessionCheckpointChannel);
    ipcMain.removeHandler(restoreSessionCheckpointChannel);
    ipcMain.removeHandler(deleteSessionCheckpointChannel);
    ipcMain.removeHandler(getSessionSnapshotStorageChannel);
    ipcMain.removeHandler(cleanupSessionSnapshotOrphansChannel);
    ipcMain.removeHandler(exportConversationClipboardChannel);
    ipcMain.removeHandler(copyConversationCodeBlocksChannel);
    ipcMain.removeHandler(copyStatusChannel);
    ipcMain.removeHandler(saveConversationFileChannel);
    ipcMain.removeHandler(importConversationChannel);
    ipcMain.removeHandler(completeConversationImportChannel);
    ipcMain.removeHandler(cancelConversationImportChannel);
    ipcMain.removeHandler(addConversationRequestChannel);
    ipcMain.removeHandler(favoriteConversationCandidateChannel);
    ipcMain.removeHandler(setConversationEntryVisibilityChannel);
    ipcMain.removeHandler(setConversationUserQueryChannel);
    ipcMain.removeHandler(changeConversationEntryChannel);
    ipcMain.removeHandler(selectConversationCandidateChannel);
    ipcMain.removeHandler(listWorkspaceArtifactsChannel);
    ipcMain.removeHandler(readWorkspaceArtifactChannel);
    ipcMain.removeHandler(accessWorkspaceArtifactChannel);
    ipcMain.removeHandler(compareConversationModelsChannel);
    ipcMain.removeHandler(cancelConversationModelComparisonChannel);
    ipcMain.removeHandler(translateConversationMessageChannel);
    ipcMain.removeHandler(cancelConversationTranslationChannel);
    ipcMain.removeHandler(suggestPromptAutocompleteChannel);
    ipcMain.removeHandler(cancelPromptAutocompleteChannel);
    ipcMain.removeHandler(suggestFollowUpChannel);
    ipcMain.removeHandler(cancelFollowUpChannel);
    ipcMain.removeHandler(temporaryChatTurnChannel);
    ipcMain.removeHandler(cancelTemporaryChatChannel);
    ipcMain.removeHandler(previewResponseRefinementChannel);
    ipcMain.removeHandler(acceptResponseRefinementChannel);
    ipcMain.removeHandler(cancelResponseRefinementChannel);
    ipcMain.removeHandler(runConversationWorkflowChannel);
    for (const controller of activeConversationWorkflows.values()) {
      controller.abort(new DOMException('Application window closed.', 'AbortError'));
    }
    activeConversationWorkflows.clear();
    activeMediaJobs.clear();
    ipcMain.removeHandler('ataraxia:conversation:cancel-media-job');
    ipcMain.removeHandler(stopConversationWorkflowChannel);
  if (workspaceReferenceFilePort) ipcMain.removeHandler(pickWorkspaceReferenceChannel);
  if (conversationAttachmentFilePort) ipcMain.removeHandler(pickConversationAttachmentsChannel);
    ipcMain.removeHandler(getCommandApprovalsChannel);
    ipcMain.removeHandler(updateCommandApprovalsChannel);
    ipcMain.removeHandler(getCommandPolicyChannel);
    ipcMain.removeHandler(updateCommandPolicyChannel);
    ipcMain.removeHandler(getModelSettingsChannel);
    ipcMain.removeHandler(updateModelSettingsChannel);
    ipcMain.removeHandler(createModelProfileChannel);
    ipcMain.removeHandler(resetModelProfilesChannel);
    ipcMain.removeHandler(updateModelProfileChannel);
    ipcMain.removeHandler(deleteModelProfileChannel);
    ipcMain.removeHandler(testModelConnectionChannel);
    ipcMain.removeHandler(modelAvailabilityChannel);
    ipcMain.removeHandler(addKoboldCppModelDirectoryChannel);
    ipcMain.removeHandler(removeKoboldCppModelDirectoryChannel);
    ipcMain.removeHandler(listKoboldCppModelFilesChannel);
    ipcMain.removeHandler(selectInstalledKoboldCppModelFileChannel);
    ipcMain.removeHandler(getModelParameterPresetsChannel);
    ipcMain.removeHandler(getSessionModelParameterPresetChannel);
    ipcMain.removeHandler(setSessionModelParameterPresetChannel);
    ipcMain.removeHandler(selectModelParameterPresetChannel);
    ipcMain.removeHandler(createModelParameterPresetChannel);
    ipcMain.removeHandler(saveModelParameterPresetChannel);
    ipcMain.removeHandler(renameModelParameterPresetChannel);
    ipcMain.removeHandler(deleteModelParameterPresetChannel);
    ipcMain.removeHandler(previewModelParameterPresetImportChannel);
    ipcMain.removeHandler('ataraxia:models:preview-library-preset-import');
    ipcMain.removeHandler(saveModelParameterPresetImportChannel);
    ipcMain.removeHandler(cancelModelParameterPresetImportChannel);
    ipcMain.removeHandler(getGuiThemeChannel);
    ipcMain.removeHandler(getUiLocaleChannel);
    ipcMain.removeHandler(previewPromptPresetImportChannel);
    ipcMain.removeHandler(preparePromptComponentEditChannel);
    ipcMain.removeHandler(savePromptPresetImportChannel);
    ipcMain.removeHandler(getCommonPromptChannel);
    ipcMain.removeHandler(setCommonPromptChannel);
    ipcMain.removeHandler(listPromptVersionsChannel);
    ipcMain.removeHandler(savePromptVersionChannel);
    ipcMain.removeHandler(importPromptVersionChannel);
    ipcMain.removeHandler(restorePromptVersionChannel);
    if (mstyPromptImportApplication && mstyPromptLibraryFileAdapter) {
      ipcMain.removeHandler(previewMstyImportChannel);
      ipcMain.removeHandler(saveMstyImportChannel);
    }
    if (knowledgeNoteImportApplication) {
      ipcMain.removeHandler(prepareKnowledgeNoteEditChannel);
      ipcMain.removeHandler(previewKnowledgeNoteImportChannel);
      ipcMain.removeHandler(saveKnowledgeNoteImportChannel);
    }
    if (personalMemoryApplication) {
      ipcMain.removeHandler(previewPersonalMemoryChannel);
      ipcMain.removeHandler(savePersonalMemoryChannel);
      ipcMain.removeHandler(searchPersonalMemoryChannel);
      ipcMain.removeHandler(formatPersonalMemoryChannel);
    }
    if (ragSettingsApplication) {
      if (workspaceIndexManagement) {
        for (const channel of ['status', 'rebuild', 'cancel', 'search']) ipcMain.removeHandler(`ataraxia:workspace-index:${channel}`);
      }
      if (conversationReferenceBackground) ipcMain.removeHandler('ataraxia:rag-settings:index-status');
      for (const channel of ['ataraxia:rag-settings:get', 'ataraxia:rag-settings:set-project', 'ataraxia:rag-settings:set-session']) {
        ipcMain.removeHandler(channel);
      }
    }
    if (structuredStateApplication) {
      for (const method of ['catalog', 'get', 'saveCatalog', 'select', 'edit', 'configure']) ipcMain.removeHandler(`ataraxia:structured-state:${method}`);
    }
    if (agentProfileApplication) {
      ipcMain.removeHandler(listAgentProfilesChannel);
      ipcMain.removeHandler(setAgentProfileDefaultChannel);
      ipcMain.removeHandler(setSessionAgentProfileChannel);
      ipcMain.removeHandler(setProjectAgentProfileChannel);
      ipcMain.removeHandler(resolveAgentProfileChannel);
      ipcMain.removeHandler(previewAgentProfileCatalogChannel);
      ipcMain.removeHandler(saveAgentProfileCatalogChannel);
      ipcMain.removeHandler(getSessionAgentProfileSelectionChannel);
    }
    if (agentProfileImportApplication) {
      ipcMain.removeHandler(previewSillyTavernProfileChannel);
      ipcMain.removeHandler(previewOpenWebUiSkillsChannel);
      ipcMain.removeHandler('ataraxia:agent-profiles:save-import');
    }
    ipcMain.removeHandler(setGuiThemeChannel);
    ipcMain.removeHandler(getGuiDisplayChannel);
    ipcMain.removeHandler(setGuiDisplayChannel);
      ipcMain.removeHandler(getApplicationConfigChannel);
    ipcMain.removeHandler(getApplicationConfigDefaultChannel);
    if (configurationSettingReferenceApplication) ipcMain.removeHandler(searchApplicationConfigReferencesChannel);
    if (configurationChangeApplication) for (const name of ['apply', 'explicit', 'list', 'restore']) {
      ipcMain.removeHandler('ataraxia:configuration-change:' + name);
    }
      ipcMain.removeHandler(setApplicationConfigChannel);
      ipcMain.removeHandler('ataraxia:application-config:set-many');
      ipcMain.removeHandler(resetApplicationConfigChannel);
      ipcMain.removeHandler(resetBackendExecutionChannel);
    ipcMain.removeHandler(getQuickRequestsChannel);
    ipcMain.removeHandler(getResponseRefinementsChannel);
    ipcMain.removeHandler(setResponseRefinementsChannel);
    ipcMain.removeHandler(setQuickRequestsChannel);
    ipcMain.removeHandler(previewQuickRequestImportChannel);
    ipcMain.removeHandler(getQuickRequestVariablesChannel);
    ipcMain.removeHandler(expandQuickRequestChannel);
  };
}

