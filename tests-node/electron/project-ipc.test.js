import test from 'node:test';
import assert from 'node:assert/strict';
import { registerProjectIpc } from '../../src/electron/project-ipc.js';
import { createConversationApplication } from '../../src/application/conversation-application.js';
import { observeConversationReferenceChanges } from '../../src/application/conversation-reference-background.js';

test('会話取得IPCは選択したセッションの索引を初回に要求し、取得失敗時は要求しない', async () => {
  const { handlers, event, dispose, conversationApplication } = setup();
  const calls = [];
  const store = observeConversationReferenceChanges({
    async getConversation(project, session) {
      if (session === 'missing') throw new Error('missing');
      return { schema_version: 1, artifact_type: 'conversation', entries: [{ body: project + '/' + session }] };
    },
    addRequest() {}, updateRequestStatus() {}, setCandidateFavorite() {}, setCandidateSnapshot() {},
    setEntryVisibility() {}, setUserQuery() {}, addAssistantReport() {},
  }, () => ({ ensure: (identity) => calls.push(identity) }));
  conversationApplication.getConversation = createConversationApplication(store).getConversation;
  try {
    const get = handlers.get('ataraxia:conversation:get');
    const result = await get(event(), 'Research', 'session-a');
    assert.deepEqual(result.entries, [{ body: 'Research/session-a' }]);
    assert.deepEqual(calls, [{ projectName: 'Research', sessionId: 'session-a' }]);
    await assert.rejects(get(event(), 'Research', 'missing'), /missing/u);
    await assert.rejects(get(event('https://untrusted.example/'), 'Research', 'session-b'));
    assert.equal(calls.length, 1);
  } finally { dispose(); }
});

test('設定参照IPCは信頼済みRendererから読み取り専用検索だけを転送する', async () => {
  const calls = [];
  const settingReference = { path: 'gui.font_scale', current: 120, default: 100 };
  const { handlers, event, dispose } = setup(null, {
    configurationSettings: { get: () => ({}), getDefault: () => 100, set: async () => ({}), reset: async () => ({}) },
    configurationSettingReferenceApplication: { search: async (query, limit) => {
      calls.push([query, limit]); return query === 'font size' ? [settingReference] : [];
    } },
  });
  try {
    const search = handlers.get('ataraxia:application-config:search-references');
    assert.deepEqual(await search(event(), 'font size', 3), [settingReference]);
    assert.deepEqual(await search(event(), 'unrelated', 3), []);
    assert.deepEqual(calls, [['font size', 3], ['unrelated', 3]]);
    await assert.rejects(search(event('https://untrusted.example/'), 'font size', 3));
    assert.equal(calls.length, 2);
  } finally { dispose(); }
});

function setup(mcpServerApplication, { mcpCredentialVault, mcpOAuthTransactionApplication, mcpOAuthCredentialApplication, openApiApplication, openApiCredentialVault, webResearchApplication, mediaToolsApplication, workspaceMediaFilePort, workspaceReferenceFilePort, resolveWorkspace, sessionExecutionStore, koboldcppBuildSelectionApplication, koboldcppReleaseApplication, koboldcppProcessApplication, llamaCppApplication, openLogDirectory = async () => '', configurationSettings, configurationSettingReferenceApplication, restartApplication, modelSettingsApplication: modelSettingsOverride, modelComparisonSaveApplication: modelComparisonOverride, followUpSuggestionsApplication: followUpOverride, relatedConversationSearchApplication: relatedSearchOverride, sessionSummaryApplication: sessionSummaryOverride, followUpConversation, getInterfaceLocale = () => ({ language: 'en', sourceLocale: { gui_ready: '準備完了' }, targetLocale: { gui_ready: 'Ready' } }) } = {}) {
  let modelAvailable = true;
  const handlers = new Map();
  const calls = [];
  const ipcMain = {
    handle(channel, handler) { handlers.set(channel, handler); },
    removeHandler(channel) { handlers.delete(channel); },
  };
  const application = {
    async listProjects() { calls.push(['list']); return ['Sample']; },
    async createProject(name) { calls.push(['create', name]); return { name }; },
    async renameProject(oldName, newName) {
      calls.push(['rename', oldName, newName]); return { previousName: oldName, name: newName };
    },
    async deleteProject(name) { calls.push(['delete', name]); return { name }; },
    async getProjectSettings(name) { calls.push(['get-settings', name]); return {}; },
    async getQuickRequests(name) { calls.push(['get-quick-requests', name]); return []; },
    async getResponseRefinements(name) { calls.push(['get-refinements', name]); return []; },
    async setResponseRefinements(name, templates) { calls.push(['set-refinements', name, templates]); return templates; },
    async setQuickRequests(name, templates) { calls.push(['set-quick-requests', name, templates]); return templates; },
    async previewOpenWebUiQuickRequestImport(name, text) { calls.push(['preview-quick-request-import', name, text]); return { templates: [] }; },
    getQuickRequestVariables(text) { calls.push(['quick-request-variables', text]); return []; },
    expandQuickRequest(text, context, values) { calls.push(['expand-quick-request', text, context, values]); return text; },
  };
  const sessionCalls = [];
  const sessionApplication = {
    async listSessions(name) { sessionCalls.push(['list', name]); return []; },
    async getBranchNavigation(name, currentSessionId) {
      sessionCalls.push(['branch-navigation', name, currentSessionId]);
      return { current_id: currentSessionId, can_navigate: false, sessions: [] };
    },
    async createSession(name, title) { sessionCalls.push(['create', name, title]); return { id: 'session-new', title }; },
    async renameSession(name, sessionId, title) { sessionCalls.push(['rename', name, sessionId, title]); return { id: sessionId, title }; },
    async deleteSession(name, sessionId) { sessionCalls.push(['delete', name, sessionId]); return { id: sessionId }; },
    async createSessionBranch(name, sessionId, entryIndex) {
      sessionCalls.push(['branch', name, sessionId, entryIndex]); return { id: 'session-branch' };
    },
    async setTags(name, sessionId, tags) { sessionCalls.push(['set-tags', name, sessionId, tags]); return { id: sessionId, tags }; },
    async setStatus(name, sessionId, status) { sessionCalls.push(['set-status', name, sessionId, status]); return { id: sessionId, status }; },
    async setPriority(name, sessionId, priority) { sessionCalls.push(['set-priority', name, sessionId, priority]); return { id: sessionId, priority }; },
    async setPinned(name, sessionId, value) { sessionCalls.push(['set-pinned', name, sessionId, value]); return { id: sessionId, pinned: value }; },
    async setArchived(name, sessionId, value) { sessionCalls.push(['set-archived', name, sessionId, value]); return { id: sessionId, archived: value }; },
    async setUnread(name, sessionId, value) { sessionCalls.push(['set-unread', name, sessionId, value]); return { id: sessionId, unread: value }; },
  };
  const sessionSearchApplication = {
    async search(query) { sessionCalls.push(['search', query]); return []; },
    async listRecentSessions(maximum) { sessionCalls.push(['recent', maximum]); return []; },
  };
  const relatedConversationSearchCalls = [];
  const relatedConversationSearchApplication = relatedSearchOverride ?? {
    async search(input) { relatedConversationSearchCalls.push(input); return { status: 'completed', results: [] }; },
  };
  const modelSettingsCalls = [];
  const modelSettingsApplication = modelSettingsOverride ?? {
    async isModelAvailable() { return modelAvailable; },
    getSettings() { modelSettingsCalls.push(['get']); return { thinking_enabled: true }; },
    async updateSettings(value) { modelSettingsCalls.push(['update', value]); return value; },
    async createProfile(value) { modelSettingsCalls.push(['create-profile', value]); return value; },
    async resetProfiles() { modelSettingsCalls.push(['reset-profiles']); },
    async updateProfile(value) { modelSettingsCalls.push(['update-profile', value]); return value; },
    async deleteProfile(value) { modelSettingsCalls.push(['delete-profile', value]); return value; },
    async testConnection(value) { modelSettingsCalls.push(['test-connection', value]); return { success: true }; },
    async addModelDirectory(kind) { modelSettingsCalls.push(['add-model-directory', kind]); return { status: 'added' }; },
    async removeModelDirectory(kind, directory) { modelSettingsCalls.push(['remove-model-directory', kind, directory]); return { status: 'removed' }; },
    async listInstalledModelFiles(kind) { modelSettingsCalls.push(['list-model-files', kind]); return []; },
    async selectInstalledModelFile(kind, filePath) { modelSettingsCalls.push(['select-installed-model-file', kind, filePath]); return { status: 'selected', kind }; },
  };
  const modelParameterPresetCalls = [];
  const modelParameterPresetApplication = {
    getCatalog() { modelParameterPresetCalls.push(['get']); return { presets: [], active_preset_id: '' }; },
    async select(id) { modelParameterPresetCalls.push(['select', id]); return { active_preset_id: id }; },
    async create(name, values) { modelParameterPresetCalls.push(['create', name, values]); return { active_preset_id: 'custom' }; },
    async saveValues(id, values) { modelParameterPresetCalls.push(['save', id, values]); return { active_preset_id: id }; },
    async rename(id, name) { modelParameterPresetCalls.push(['rename', id, name]); return { active_preset_id: id }; },
    async delete(id) { modelParameterPresetCalls.push(['delete', id]); return { active_preset_id: 'builtin:test' }; },
    prepareImport(content) { modelParameterPresetCalls.push(['prepare-import', content]); return { status: 'review', review_id: 'review', presets: [] }; },
    async saveReviewedImport(id, presets) { modelParameterPresetCalls.push(['save-import', id, presets]); return { status: 'saved' }; },
    cancelImport(id) { modelParameterPresetCalls.push(['cancel-import', id]); return { status: 'cancelled' }; },
  };
  const sessionModelParameterPresetCalls = [];
  const sessionModelParameterPresetApplication = {
    async getSelection(...args) { sessionModelParameterPresetCalls.push(['get', ...args]); return { selected_id: '@default', presets: [] }; },
    async setSelection(...args) { sessionModelParameterPresetCalls.push(['set', ...args]); return null; },
  };
  const guiThemeCalls = [];
  const promptAutocompleteCalls = [];
  const promptAutocompleteApplication = {
    suggest(draft, { signal }) {
      promptAutocompleteCalls.push(['suggest', draft, signal]);
      if (draft === 'hold') return new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
      return Promise.resolve({ draft, completion: ' next' });
    },
    cancelAll() { promptAutocompleteCalls.push(['cancel-all']); },
  };
  const followUpCalls = [];
  const followUpSuggestionsApplication = followUpOverride ?? {
    async suggest(request, response, { signal }) { followUpCalls.push(['suggest', request, response, signal]); return { suggestions: ['Next?'] }; },
    cancelAll() { followUpCalls.push(['cancel-all']); },
  };
  const guiThemeApplication = {
    getTheme() { guiThemeCalls.push(['get']); return { selection: 'dark', resolved: 'dark' }; },
    async setTheme(selection) { guiThemeCalls.push(['set', selection]); return { selection, resolved: selection }; },
    getDisplaySettings() { return { fontScalePercent: 100, conversationWidthPercent: 100, reduceMotion: false, autoScroll: true }; },
    async setDisplaySettings(settings) { guiThemeCalls.push(['display', settings]); return settings; },
  };
  const conversationCalls = [];
  const messageTokenCountCalls = [];
  const messageTokenCountApplication = {
    async countBody(input) { messageTokenCountCalls.push(input); return { token_count: 17 }; },
  };
  const conversationApplication = {
    async getConversation(project, session) { conversationCalls.push(['get', project, session]); return { entries: [] }; },
    async addRequest(project, session, body) { conversationCalls.push(['add', project, session, body]); return { entries: [{ body }] }; },
    async setCandidateFavorite(...args) { conversationCalls.push(['favorite', ...args]); return { entries: [] }; },
    async setEntryVisibility(...args) { conversationCalls.push(['visibility', ...args]); return { entries: [] }; },
    async setUserQuery(...args) { conversationCalls.push(['edit-query', ...args]); return { entries: [{ kind: 'user_query', body: args.at(-1) }] }; },
  };
  conversationApplication.getConversation = async (project, session) => {
    conversationCalls.push(['get', project, session]);
    return followUpConversation ?? { entries: [] };
  };
  const exportCalls = [];
  const clipboardCalls = [];
  const conversationExportApplication = {
    async exportSession(project, session, format) {
      exportCalls.push([project, session, format]);
      return `exported:${format}`;
    },
    async saveSessionToFile(project, session, format) {
      exportCalls.push(['save', project, session, format]);
      return { status: 'cancelled' };
    },
  };
  const importCalls = [];
  const conversationImportApplication = {
    getImportChoices(content) { return content === 'multiple'
      ? [{ id: 'one', title: 'One' }, { id: 'two', title: 'Two' }] : [{ id: '', title: 'Single' }]; },
    async importIntoProject(...args) { importCalls.push(args); return { status: 'imported' }; },
  };
  let importFile = { content: '{"artifact_type":"conversation","entries":[]}', format: 'json' };
  const conversationImportFileAdapter = { async selectAndRead() { return importFile; } };
  const promptComponentImportCalls = [];
  const promptComponentImportApplication = {
    async prepareEdit(input) { promptComponentImportCalls.push(['edit', input]); return { components: [] }; },
    async prepareImport(input) { promptComponentImportCalls.push(['preview', input]); return { status: 'preview', components: [] }; },
    async saveReviewed(input) { promptComponentImportCalls.push(['save', input]); return { status: 'saved', component_count: input.components.length }; },
  };
  const promptVersionCalls = [];
  const promptVersionApplication = {
    async list(input) { promptVersionCalls.push(['list', input]); return []; },
    async save(input) { promptVersionCalls.push(['save', input]); return { name: input.name }; },
    async importVersion(input) { promptVersionCalls.push(['import', input]); return { name: input.name }; },
    async restore(input) { promptVersionCalls.push(['restore', input]); return { name: input.name }; },
  };
  const promptPresetImportFileAdapter = { async selectAndRead() { return { content: '{"prompts":[]}' }; } };
  const mstyCalls = [];
  const mstyPromptImportApplication = {
    async prepareImport(input) { mstyCalls.push(['preview', input]); return { status: 'preview' }; },
    async saveReviewed(input) { mstyCalls.push(['save', input]); return { status: 'saved' }; },
  };
  const mstyPromptLibraryFileAdapter = { async selectAndRead() { return { files: [] }; } };
  const knowledgeNoteCalls = [];
  const knowledgeNoteImportApplication = {
    async prepareEdit(input) { knowledgeNoteCalls.push(['edit', input]); return { status: 'edit' }; },
    async prepareImport(input) { knowledgeNoteCalls.push(['preview', input]); return { status: 'preview' }; },
    async saveReviewed(input) { knowledgeNoteCalls.push(['save', input]); return { status: 'saved' }; },
  };
  const personalMemoryCalls = [];
  const personalMemoryApplication = {
    async prepareManagement() { personalMemoryCalls.push(['preview']); return { fingerprint: 'x' }; },
    async saveReviewed(input) { personalMemoryCalls.push(['save', input]); return { status: 'saved' }; },
    async getInsertionCandidates(filters) { personalMemoryCalls.push(['search', filters]); return { status: 'empty', entries: [] }; },
    async formatInsertion(id) { personalMemoryCalls.push(['format', id]); return null; },
  };
  const agentProfileCalls = [];
  const agentProfileApplication = {
    async list() { agentProfileCalls.push(['list']); return { schema_version: 1, profiles: [] }; },
    async prepareManagement() { agentProfileCalls.push(['preview']); return { fingerprint: 'f'.repeat(64), catalog: { profiles: [] } }; },
    async saveReviewed(input) { agentProfileCalls.push(['save', input]); return input; },
    async getSessionSelection(...args) { agentProfileCalls.push(['get-session-selection', ...args]); return {}; },
    async setDefault(id) { agentProfileCalls.push(['default', id]); return { id }; },
    async setSession(...args) { agentProfileCalls.push(['session', ...args]); return { id: args[2] }; },
    async setProject(...args) { agentProfileCalls.push(['project', ...args]); return { id: args[1] }; },
    async resolve(...args) { agentProfileCalls.push(['resolve', ...args]); return null; },
  };
  const profileImportCalls = [];
  let profileImportFailure;
  const agentProfileImportApplication = {
    async prepareSillyTavern(source) { profileImportCalls.push(['sillytavern', source]); return { source_format: 'v2-json', profiles: [] }; },
    async prepareOpenWebUiSkills(source) { profileImportCalls.push(['openwebui', source]); return { source_format: 'openwebui_skill_json', profiles: [] }; },
    async saveReviewed(input) {
      profileImportCalls.push(['save', input]);
      if (profileImportFailure) throw profileImportFailure;
      return { status: 'saved', imported_count: 1 };
    },
  };
  const agentProfileImportFileAdapter = {
    async selectSillyTavern() { profileImportCalls.push(['pick-card']); return { jsonText: '{"name":"Card"}' }; },
    async selectOpenWebUiSkills() { profileImportCalls.push(['pick-skills']); return { jsonText: '[]' }; },
  };
  const clipboard = { writeText(text) { clipboardCalls.push(text); } };
  const workflowCalls = [];
  let workflowImplementation;
  const conversationWorkflowApplication = async (input) => {
    workflowCalls.push(input);
    if (workflowImplementation) return workflowImplementation(input);
    input.onPromptInspectionEvent?.({ schema_version: 1, event_kind: 'role_input', phase: 'Research', role: 'researcher',
      messages: [{ role: 'user', content: 'Synthetic inspected request' }], response_format: { type: 'json_schema' } });
    return { response_text: 'Finished' };
  };
  conversationWorkflowApplication.withProjectQuiesced = async (name, operation) => {
    workflowCalls.push(['quiesce-project', name]);
    return operation();
  };
  const refinementCalls = [];
  const responseRefinementApplication = {
    async preview(input) { refinementCalls.push(['preview', input]); return { preview_id: 'preview-id', revision: 'Draft' }; },
    async accept(preview, revision) { refinementCalls.push(['accept', preview, revision]); return { entries: [] }; },
    cancel(preview) { refinementCalls.push(['cancel', preview]); return true; },
  };
  const responseCandidateSelectionCalls = [];
  const responseCandidateSelectionApplication = {
    async select(input) { responseCandidateSelectionCalls.push(input); return { status: 'selected', candidateId: input.candidateId }; },
  };
  const workspaceArtifactPreviewCalls = [];
  const workspaceArtifactPreviewApplication = {
    async list(input) { workspaceArtifactPreviewCalls.push(['list', input]); return [{ relative_path: 'result.md', previewable: true }]; },
    async read(input) { workspaceArtifactPreviewCalls.push(['read', input]); return { relative_path: input.relativePath, content: 'synthetic' }; },
  };
  const sessionSnapshotManagementCalls = [];
  const sessionSnapshotManagementApplication = {
    async list(input) { sessionSnapshotManagementCalls.push(['list', input]); return []; },
    async create(input) { sessionSnapshotManagementCalls.push(['create', input]); return { checkpoint: {} }; },
    async restore(input) { sessionSnapshotManagementCalls.push(['restore', input]); return { snapshot_stage: 'checkpoint' }; },
    async remove(input) { sessionSnapshotManagementCalls.push(['remove', input]); return { removed_blob_count: 0 }; },
    async getStorage(input) { sessionSnapshotManagementCalls.push(['storage', input]); return { orphan_blob_count: 0 }; },
    async cleanupOrphans(input) { sessionSnapshotManagementCalls.push(['cleanup', input]); return { removed_blob_count: 0 }; },
  };
  const modelComparisonCalls = [];
  const modelComparisonSaveApplication = modelComparisonOverride ?? {
    async compareAndSave(input) { modelComparisonCalls.push(input); return { candidates: [], failures: [], prompt_sha256: 'a'.repeat(64) }; },
  };
  const translationCalls = [];
  const messageTranslationApplication = {
    translate(source, language, { signal }) {
      translationCalls.push(['translate', source, language, signal]);
      if (source === 'hold') return new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
      return Promise.resolve({ source, target_language: language, translation: 'translated' });
    },
    cancelAll() { translationCalls.push(['cancel-all']); },
  };
  const temporaryChatCalls = [];
  const temporaryChatApplication = {
    turn(state, requestText, { signal }) {
      temporaryChatCalls.push(['turn', state, requestText, signal]);
      if (requestText === 'hold') return new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
      return Promise.resolve({ status: 'complete', state, answer: 'local answer' });
    },
    cancelAll() { temporaryChatCalls.push(['cancel-all']); },
  };
  conversationWorkflowApplication.getCommandApprovals = async (input) => { workflowCalls.push(['get-approvals', input]); return { commands: [], approved_ids: [] }; };
  conversationWorkflowApplication.updateCommandApprovals = async (input) => { workflowCalls.push(['update-approvals', input]); return { approved_ids: input.commandIds }; };
  conversationWorkflowApplication.canContinueReporter = async (input) => { workflowCalls.push(['can-continue-reporter', input]); return true; };
  const policyCalls = [];
  const commandPolicyApplication = {
    getAllowedCommands() { policyCalls.push(['get']); return []; },
    async updateAllowedCommands(rules) { policyCalls.push(['update', rules]); return { allowed_commands: rules }; },
  };
  const window = { webContents: { id: 17, getURL: () => 'file:///app/src/electron/index.html' } };
  const dispose = registerProjectIpc({ ipcMain, application, restartApplication, configurationSettings, configurationSettingReferenceApplication, sessionApplication, sessionSearchApplication, relatedConversationSearchApplication,
    sessionSummaryApplication: sessionSummaryOverride,
    modelSettingsApplication, modelParameterPresetApplication, sessionModelParameterPresetApplication,
    externalModelParameterPresetImportFileAdapter: { async selectAndRead() { return { content: '{"fixture":true}' }; } },
    guiThemeApplication, getInterfaceLocale, promptAutocompleteApplication, followUpSuggestionsApplication, conversationApplication, conversationExportApplication,
    conversationImportApplication, conversationImportFileAdapter, clipboard,
    sessionSnapshotManagementApplication,
    messageTokenCountApplication,
    promptComponentImportApplication, promptVersionApplication, promptPresetImportFileAdapter,
    mstyPromptImportApplication, mstyPromptLibraryFileAdapter, knowledgeNoteImportApplication,
    personalMemoryApplication,
    agentProfileApplication,
    agentProfileImportApplication, agentProfileImportFileAdapter,
    conversationWorkflowApplication, responseRefinementApplication, responseCandidateSelectionApplication,
    workspaceArtifactPreviewApplication,
    modelComparisonSaveApplication,
    messageTranslationApplication, temporaryChatApplication,
    commandPolicyApplication, mcpServerApplication, mcpCredentialVault, mcpOAuthTransactionApplication, mcpOAuthCredentialApplication,
    openApiApplication, openApiCredentialVault,
    webResearchApplication: webResearchApplication ?? {
      async getSettings() { calls.push(['web-get-settings']); return { enabled: false, endpoint: '', maximum_results: 5 }; },
      async updateSettings(value) { calls.push(['web-update-settings', value]); return value; },
      async search(query) { calls.push(['web-search', query]); return [{ id: 'web-001', url: 'https://news.example.test/' }]; },
      async readPage(url) { calls.push(['web-read-page', url]); return { url, title: 'News', text: 'body' }; },
    },
    mediaToolsApplication, workspaceMediaFilePort, workspaceReferenceFilePort, resolveWorkspace, sessionExecutionStore,
    koboldcppBuildSelectionApplication,
    koboldcppReleaseApplication,
    koboldcppProcessApplication,
    llamaCppApplication,
    openLogDirectory,
    getMainWindow: () => window });
  const event = (url = 'file:///app/src/electron/index.html', senderId = 17, parent = null) => ({
    sender: { id: senderId },
    senderFrame: { url, parent },
  });
  return { handlers, calls, sessionCalls, relatedConversationSearchCalls, modelSettingsCalls, modelParameterPresetCalls, guiThemeCalls, promptAutocompleteCalls, followUpCalls, conversationCalls, conversationApplication, workflowCalls, conversationWorkflowApplication,
    refinementCalls, responseCandidateSelectionCalls, workspaceArtifactPreviewCalls, sessionSnapshotManagementCalls, modelComparisonCalls, policyCalls, exportCalls, importCalls, clipboardCalls, promptComponentImportCalls, promptVersionCalls, mstyCalls, knowledgeNoteCalls, personalMemoryCalls, agentProfileCalls, profileImportCalls, translationCalls, temporaryChatCalls, sessionModelParameterPresetCalls, messageTokenCountCalls, event, dispose,
    setImportFile(value) { importFile = value; },
    setModelAvailable(value) { modelAvailable = value; },
    setWorkflowImplementation(value) { workflowImplementation = value; },
    setProfileImportFailure(error) { profileImportFailure = error; } };
}

test('モデル未接続時は通常・一時セッションを実行せず、再接続後は実行できる', async () => {
  const { handlers, event, setModelAvailable, workflowCalls, temporaryChatCalls, dispose } = setup(null);
  setModelAvailable(false);
  assert.equal(await handlers.get('ataraxia:models:availability')(event()), false);
  const failure = await handlers.get('ataraxia:conversation:run-workflow')(event(), 'Sample', 'session-a', 'Help');
  assert.equal(failure.workflow_failure.category, 'connection');
  assert.equal(failure.workflow_failure.code, 'MODEL_UNAVAILABLE');
  await assert.rejects(handlers.get('ataraxia:temporary-chat:turn')(event(), '11111111-1111-4111-8111-111111111111', {}, 'Help'),
    /Model is unavailable/u);
  assert.equal(workflowCalls.length, 0);
  assert.equal(temporaryChatCalls.length, 0);
  setModelAvailable(true);
  assert.equal(await handlers.get('ataraxia:models:availability')(event()), true);
  await handlers.get('ataraxia:conversation:run-workflow')(event(), 'Sample', 'session-a', 'Help');
  assert.equal(workflowCalls.length, 1);
  dispose();
});

test('Workflow失敗IPCは例外本文を除外して分類を返す', async () => {
  const { handlers, event, setWorkflowImplementation, dispose } = setup(null);
  setWorkflowImplementation(async () => { throw Object.assign(new Error('PRIVATE'), { code: 'ENOSPC', workflowRecovery: 'restored' }); });
  const result = await handlers.get('ataraxia:conversation:run-workflow')(event(), 'Sample', 'session-a', 'Help');
  assert.equal(result.workflow_failure.category, 'storage');
  assert.equal(result.workflow_failure.recovery, 'restored');
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE/u);
  dispose();
});

test('実行停止IPCは対象の実行だけを中断し終了後に解放する', async () => {
  const { handlers, event, dispose, setWorkflowImplementation } = setup(null);
  const operationId = '11111111-1111-4111-8111-111111111111';
  let receivedSignal, markStarted;
  const started = new Promise(resolve => { markStarted = resolve; });
  setWorkflowImplementation(({ signal }) => new Promise((resolve, reject) => {
    receivedSignal = signal;
    markStarted();
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }));
  const run = handlers.get('ataraxia:conversation:run-workflow');
  const stop = handlers.get('ataraxia:conversation:stop-workflow');
  const pending = run(event(), 'Sample', 'session-a', 'Help', undefined, undefined, false, false, undefined, undefined, operationId);
  await started;
  assert.equal(receivedSignal?.aborted, false);
  await assert.rejects(stop(event('file:///untrusted'), operationId), { code: 'IPC_UNTRUSTED_SENDER' });
  assert.equal(await stop(event(), '22222222-2222-4222-8222-222222222222'), false);
  const rejected = assert.rejects(pending, { name: 'AbortError' });
  assert.equal(await stop(event(), operationId), true);
  await rejected;
  assert.equal(receivedSignal.aborted, true);
  assert.equal(await stop(event(), operationId), false);
  dispose();
  assert.equal(handlers.has('ataraxia:conversation:stop-workflow'), false);
});

test('ログフォルダIPCは信頼済みRendererから固定Main操作だけを実行しhandlerを解除する', async () => {
  const calls = [];
  const { handlers, event, dispose } = setup(null, {
    openLogDirectory: async (...args) => { calls.push(args); return ''; },
  });
  const open = handlers.get('ataraxia:diagnostics:open-log-directory');
  assert.equal(typeof open, 'function');
  assert.equal(await open(event()), '');
  await assert.rejects(open(event('https://untrusted.test/')), { code: 'IPC_UNTRUSTED_SENDER' });
  assert.deepEqual(calls, [[]], 'Rendererからpathを受け取らずMain側の固定ログdirectoryだけを開くこと');
  dispose();
  assert.equal(handlers.has('ataraxia:diagnostics:open-log-directory'), false);
});

test('設定IPCは全設定の初期化を保存してからアプリ再起動を予約する', async () => {
  const calls = [];
  const configurationSettings = {
    get() { calls.push(['get']); return { project_name: 'Ataraxia' }; },
    async set(path, value) { calls.push(['set', path, value]); return { project_name: value }; },
    async reset() { calls.push(['reset']); return { core_workflow_enabled: true }; },
  };
  const { handlers, event, dispose } = setup(null, { configurationSettings, restartApplication: () => calls.push(['restart']) });
  assert.deepEqual(await handlers.get('ataraxia:application-config:get')(event()), { project_name: 'Ataraxia' });
  assert.deepEqual(await handlers.get('ataraxia:application-config:set')(event(), 'project_name', 'Sample'), { project_name: 'Sample' });
  assert.deepEqual(await handlers.get('ataraxia:application-config:reset')(event()), { core_workflow_enabled: true });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, [['get'], ['set', 'project_name', 'Sample'], ['reset'], ['restart']]);
  await assert.rejects(handlers.get('ataraxia:application-config:reset')(event('https://untrusted.test/')),
    { code: 'IPC_UNTRUSTED_SENDER' });
  dispose();
  assert.equal(handlers.has('ataraxia:application-config:reset'), false);
});

test('KoboldCppの詳細設定を保存したら実行環境へ反映するため再起動を予約する', async () => {
  const calls = [];
  const configurationSettings = {
    async set(path, value) { calls.push(['set', path, value]); return { saved: true }; },
  };
  const { handlers, event, dispose } = setup(null, { configurationSettings,
    restartApplication: () => calls.push(['restart']) });
  await handlers.get('ataraxia:application-config:set')(event(), 'koboldcpp.paths.install_directory', 'runtime/custom');
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, [['set', 'koboldcpp.paths.install_directory', 'runtime/custom'], ['restart']]);
  dispose();
});

test('routes KoboldCpp build detection through the trusted renderer only', async () => {
  const calls = [];
  const { handlers, event, dispose } = setup(null, { koboldcppBuildSelectionApplication: {
    async selectBuild(requestedBuild) { calls.push(requestedBuild); return { requested_build: requestedBuild, build: 'nocuda' }; },
  } });
  assert.deepEqual(await handlers.get('ataraxia:models:select-koboldcpp-build')(event(), 'auto'),
    { requested_build: 'auto', build: 'nocuda' });
  await assert.rejects(handlers.get('ataraxia:models:select-koboldcpp-build')(event('https://untrusted.test/'), 'auto'));
  assert.deepEqual(calls, ['auto']);
  dispose();
  assert.equal(handlers.has('ataraxia:models:select-koboldcpp-build'), false);
});

test('routes Session summary reads, edits, restore, and cancellable generation through trusted IPC', async () => {
  const calls = [];
  const application = {
    async get(...args) { calls.push(['get', ...args]); return { summary: '' }; },
    async save(...args) { calls.push(['save', ...args]); return { summary: args[2], history: [] }; },
    async restorePrevious(...args) { calls.push(['restore', ...args]); return { summary: 'prior', history: [] }; },
    generate(_project, _session, { signal }) {
      calls.push(['generate', signal]);
      return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    },
  };
  const { handlers, event, dispose } = setup(null, { sessionSummaryApplication: application });
  assert.deepEqual(await handlers.get('ataraxia:sessions:summary:get')(event(), 'Research', 'session-a'), { summary: '' });
  assert.deepEqual(await handlers.get('ataraxia:sessions:summary:save')(event(), 'Research', 'session-a', 'manual'), { summary: 'manual', history: [] });
  assert.deepEqual(await handlers.get('ataraxia:sessions:summary:restore-previous')(event(), 'Research', 'session-a'), { summary: 'prior', history: [] });
  await assert.rejects(handlers.get('ataraxia:sessions:summary:get')(event('https://untrusted.test/'), 'Research', 'session-a'));
  const pending = handlers.get('ataraxia:sessions:summary:generate')(event(), '00000000-0000-4000-8000-000000000001', 'Research', 'session-a');
  assert.equal(await handlers.get('ataraxia:sessions:summary:cancel')(event(), '00000000-0000-4000-8000-000000000001'), true);
  await assert.rejects(pending, { name: 'AbortError' });
  assert.deepEqual(calls.slice(0, 3), [['get', 'Research', 'session-a'], ['save', 'Research', 'session-a', 'manual'], ['restore', 'Research', 'session-a']]);
  dispose();
  for (const channel of ['get', 'save', 'generate', 'cancel', 'restore-previous']) {
    assert.equal(handlers.has(`ataraxia:sessions:summary:${channel}`), false);
  }
});

test('routes Session tag edits through the trusted renderer only', async () => {
  const { handlers, event, dispose, sessionCalls } = setup(null);
  assert.deepEqual(await handlers.get('ataraxia:sessions:set-tags')(event(), 'Research', 'session-1', ['priority', 'review']),
    { id: 'session-1', tags: ['priority', 'review'] });
  await assert.rejects(handlers.get('ataraxia:sessions:set-tags')(event('https://untrusted.test/'), 'Research', 'session-1', []));
  assert.deepEqual(sessionCalls, [['set-tags', 'Research', 'session-1', ['priority', 'review']]]);
  dispose();
  assert.equal(handlers.has('ataraxia:sessions:set-tags'), false);
});

test('routes read-only related conversation search through the trusted renderer only', async () => {
  const { handlers, event, dispose, relatedConversationSearchCalls } = setup(null);
  const operationId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  assert.deepEqual(await handlers.get('ataraxia:conversation:search-related')(event(), operationId, 'Research', 'session-1', 'checkpoint'),
    { status: 'completed', results: [] });
  await assert.rejects(handlers.get('ataraxia:conversation:search-related')(event('https://untrusted.test/'),
    operationId, 'Research', 'session-1', 'checkpoint'), { code: 'IPC_UNTRUSTED_SENDER' });
  assert.equal(relatedConversationSearchCalls.length, 1);
  assert.deepEqual(Object.keys(relatedConversationSearchCalls[0]).sort(), ['projectName', 'query', 'sessionId', 'signal']);
  assert.ok(relatedConversationSearchCalls[0].signal instanceof AbortSignal);
  assert.equal(await handlers.get('ataraxia:conversation:cancel-search-related')(event(), operationId), false);
  dispose();
  assert.equal(handlers.has('ataraxia:conversation:search-related'), false);
  assert.equal(handlers.has('ataraxia:conversation:cancel-search-related'), false);
});

test('cancels an active related conversation search through a trusted IPC operation ID', async () => {
  let receivedSignal;
  const { handlers, event, dispose } = setup(null, { relatedConversationSearchApplication: {
    search({ signal }) {
      receivedSignal = signal;
      return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    },
  } });
  const operationId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const pending = handlers.get('ataraxia:conversation:search-related')(event(), operationId, 'P', 'S', 'query');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(await handlers.get('ataraxia:conversation:cancel-search-related')(event(), operationId), true);
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(receivedSignal.aborted, true);
  assert.equal(await handlers.get('ataraxia:conversation:cancel-search-related')(event(), operationId), false);
  dispose();
});

test('workspace artifact preview IPC is trusted-renderer-only and separates listing from content reads', async () => {
  const { handlers, event, dispose, workspaceArtifactPreviewCalls } = setup(null);
  const candidateId = 'a'.repeat(32);
  assert.deepEqual(await handlers.get('ataraxia:conversation:workspace-artifacts')(event(), 'Research', 'session-1', 4, candidateId),
    [{ relative_path: 'result.md', previewable: true }]);
  assert.deepEqual(await handlers.get('ataraxia:conversation:read-workspace-artifact')(event(),
    'Research', 'session-1', 4, candidateId, 'result.md'), { relative_path: 'result.md', content: 'synthetic' });
  await assert.rejects(handlers.get('ataraxia:conversation:workspace-artifacts')(event('https://untrusted.test/'),
    'Research', 'session-1', 4, candidateId), { code: 'IPC_UNTRUSTED_SENDER' });
  assert.deepEqual(workspaceArtifactPreviewCalls, [
    ['list', { projectName: 'Research', sessionId: 'session-1', queryEntryIndex: 4, candidateId }],
    ['read', { projectName: 'Research', sessionId: 'session-1', queryEntryIndex: 4, candidateId, relativePath: 'result.md' }],
  ]);
  dispose();
  assert.equal(handlers.has('ataraxia:conversation:workspace-artifacts'), false);
  assert.equal(handlers.has('ataraxia:conversation:read-workspace-artifact'), false);
});

test('routes Session status and priority changes through trusted IPC only', async () => {
  const { handlers, event, dispose, sessionCalls } = setup(null);
  assert.deepEqual(await handlers.get('ataraxia:sessions:set-status')(event(), 'Research', 'session-1', 'done'),
    { id: 'session-1', status: 'done' });
  assert.deepEqual(await handlers.get('ataraxia:sessions:set-priority')(event(), 'Research', 'session-1', 'urgent'),
    { id: 'session-1', priority: 'urgent' });
  await assert.rejects(handlers.get('ataraxia:sessions:set-status')(event('https://untrusted.test/'), 'Research', 'session-1', 'done'));
  assert.deepEqual(sessionCalls, [['set-status', 'Research', 'session-1', 'done'], ['set-priority', 'Research', 'session-1', 'urgent']]);
  dispose();
  assert.equal(handlers.has('ataraxia:sessions:set-status'), false);
  assert.equal(handlers.has('ataraxia:sessions:set-priority'), false);
});

test('routes checkpoint management and confirmed orphan cleanup through trusted IPC', async () => {
  const { handlers, event, dispose, sessionSnapshotManagementCalls } = setup(null);
  const channels = [
    ['ataraxia:sessions:checkpoints:list', ['Research', 'session-1']],
    ['ataraxia:sessions:checkpoints:create', ['Research', 'session-1', 'Before release']],
    ['ataraxia:sessions:checkpoints:restore', ['Research', 'session-1', 'Before release']],
    ['ataraxia:sessions:checkpoints:delete', ['Research', 'session-1', 'Before release']],
    ['ataraxia:sessions:snapshots:storage', ['Research', 'session-1']],
    ['ataraxia:sessions:snapshots:cleanup-orphans', ['Research', 'session-1', 3, 64]],
  ];
  for (const [channel, args] of channels) await handlers.get(channel)(event(), ...args);
  for (const [channel, args] of channels) {
    await assert.rejects(handlers.get(channel)(event('https://untrusted.test/'), ...args), { code: 'IPC_UNTRUSTED_SENDER' });
  }
  assert.deepEqual(sessionSnapshotManagementCalls.map(([operation]) => operation),
    ['list', 'create', 'restore', 'remove', 'storage', 'cleanup']);
  assert.deepEqual(sessionSnapshotManagementCalls.at(-1), ['cleanup', { projectName: 'Research', sessionId: 'session-1',
    expectedOrphanBlobCount: 3, expectedOrphanBlobBytes: 64 }]);
  dispose();
  for (const [channel] of channels) assert.equal(handlers.has(channel), false);
});

test('routes Session pinned, archived, and unread changes through trusted IPC only', async () => {
  const { handlers, event, dispose, sessionCalls } = setup(null);
  assert.deepEqual(await handlers.get('ataraxia:sessions:set-pinned')(event(), 'Research', 'session-1', true),
    { id: 'session-1', pinned: true });
  assert.deepEqual(await handlers.get('ataraxia:sessions:set-archived')(event(), 'Research', 'session-1', true),
    { id: 'session-1', archived: true });
  assert.deepEqual(await handlers.get('ataraxia:sessions:set-unread')(event(), 'Research', 'session-1', false),
    { id: 'session-1', unread: false });
  for (const channel of ['ataraxia:sessions:set-pinned', 'ataraxia:sessions:set-archived', 'ataraxia:sessions:set-unread']) {
    await assert.rejects(handlers.get(channel)(event('https://untrusted.test/'), 'Research', 'session-1', true));
  }
  assert.deepEqual(sessionCalls, [
    ['set-pinned', 'Research', 'session-1', true],
    ['set-archived', 'Research', 'session-1', true],
    ['set-unread', 'Research', 'session-1', false],
  ]);
  dispose();
  for (const channel of ['ataraxia:sessions:set-pinned', 'ataraxia:sessions:set-archived', 'ataraxia:sessions:set-unread']) {
    assert.equal(handlers.has(channel), false);
  }
});

test('lists recent sessions through the trusted renderer IPC only', async () => {
  const { handlers, event, dispose, sessionCalls } = setup(null);
  assert.deepEqual(await handlers.get('ataraxia:sessions:recent')(event()), []);
  await assert.rejects(handlers.get('ataraxia:sessions:recent')(event('https://untrusted.test/')));
  assert.deepEqual(sessionCalls, [['recent', undefined]]);
  dispose();
  assert.equal(handlers.has('ataraxia:sessions:recent'), false);
});

test('cancels an active local model comparison through the trusted renderer IPC', async () => {
  const modelComparisonSaveApplication = {
    compareAndSave({ signal }) {
      return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    },
  };
  const { handlers, event, dispose } = setup(undefined, { modelComparisonSaveApplication });
  const operationId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const pending = handlers.get('ataraxia:conversation:compare-models')(event(), operationId, {});
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(await handlers.get('ataraxia:conversation:cancel-model-comparison')(event(), operationId), true);
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(await handlers.get('ataraxia:conversation:cancel-model-comparison')(event(), operationId), false);
  dispose();
});

test('follow-up suggestions reread and verify the latest selected completed candidate before local generation', async () => {
  const fixture = { entries: [{ kind: 'user_query', entry_id: 'request-1', body: 'Question',
    turn_status: 'completed', active_candidate_id: 'candidate-1', response_candidates: [
      { id: 'candidate-1', response_text: 'Verified answer' },
    ] }] };
  const { handlers, event, dispose, followUpCalls, conversationCalls } = setup(undefined, { followUpConversation: fixture });
  const operationId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  assert.deepEqual(await handlers.get('ataraxia:conversation:suggest-follow-ups')(event(), operationId,
    'Project', 'Session', 0, 'request-1', 'candidate-1'), { suggestions: ['Next?'] });
  assert.deepEqual(conversationCalls.at(-1), ['get', 'Project', 'Session']);
  assert.deepEqual(followUpCalls.at(-1).slice(0, 3), ['suggest', 'Question', 'Verified answer']);
  await assert.rejects(handlers.get('ataraxia:conversation:suggest-follow-ups')(event('https://untrusted.test/'),
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Project', 'Session', 0, 'request-1', 'candidate-1'));
  const stale = setup(undefined, { followUpConversation: { entries: [
    { kind: 'user_query', entry_id: 'request-1', body: 'Question', turn_status: 'running', active_candidate_id: 'candidate-1',
      response_candidates: [{ id: 'candidate-1', response_text: 'Partial answer' }] },
    { kind: 'user_query', entry_id: 'request-2', body: 'New question', turn_status: 'running' },
  ] } });
  await assert.rejects(stale.handlers.get('ataraxia:conversation:suggest-follow-ups')(stale.event(),
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Project', 'Session', 0, 'request-1', 'candidate-1'), { code: 'FOLLOW_UP_SOURCE_STALE' });
  assert.equal(stale.followUpCalls.length, 0);
  stale.dispose();
  dispose();
});

test('follow-up cancellation resolves through IPC as a normal cancelled result', async () => {
  const fixture = { entries: [{ kind: 'user_query', entry_id: 'request-1', body: 'Question',
    turn_status: 'completed', active_candidate_id: 'candidate-1', response_candidates: [
      { id: 'candidate-1', response_text: 'Verified answer' },
    ] }] };
  const followUpSuggestionsApplication = {
    suggest(_request, _response, { signal }) {
      return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    },
    cancelAll() {},
  };
  const { handlers, event, dispose } = setup(undefined, { followUpConversation: fixture, followUpSuggestionsApplication });
  const operationId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const pending = handlers.get('ataraxia:conversation:suggest-follow-ups')(event(), operationId,
    'Project', 'Session', 0, 'request-1', 'candidate-1');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(await handlers.get('ataraxia:conversation:cancel-follow-ups')(event(), operationId), true);
  assert.deepEqual(await pending, { status: 'cancelled' });
  dispose();
});

test('routes KoboldCpp installation through trusted IPC and cleans up the handler', async () => {
  const calls = [];
  const { handlers, event, dispose } = setup(null, { koboldcppReleaseApplication: {
    async installLatest(build) { calls.push(build); return { status: 'installed', assetName: 'koboldcpp.exe' }; },
  } });
  assert.deepEqual(await handlers.get('ataraxia:models:install-koboldcpp')(event(), 'cuda'), { status: 'installed', assetName: 'koboldcpp.exe' });
  await assert.rejects(handlers.get('ataraxia:models:install-koboldcpp')(event('https://untrusted.test/'), 'auto'));
  assert.deepEqual(calls, ['cuda']);
  dispose(); assert.equal(handlers.has('ataraxia:models:install-koboldcpp'), false);
});

test('routes installed KoboldCpp model inventory through trusted IPC and cleans up the handler', async () => {
  const { handlers, event, dispose } = setup(null);
  assert.deepEqual(await handlers.get('ataraxia:models:list-koboldcpp-model-files')(event(), 'main'), []);
  assert.deepEqual(await handlers.get('ataraxia:models:select-installed-koboldcpp-model-file')(event(), 'main', 'C:\\models\\model.gguf'), { status: 'selected', kind: 'main' });
  await assert.rejects(handlers.get('ataraxia:models:list-koboldcpp-model-files')(event('https://untrusted.test/'), 'main'));
  await assert.rejects(handlers.get('ataraxia:models:select-installed-koboldcpp-model-file')(event('https://untrusted.test/'), 'main', 'C:\\models\\model.gguf'));
  dispose(); assert.equal(handlers.has('ataraxia:models:list-koboldcpp-model-files'), false);
  assert.equal(handlers.has('ataraxia:models:select-installed-koboldcpp-model-file'), false);
});

test('routes KoboldCpp process lifecycle only through trusted IPC and leaves process shutdown to the application lifecycle', async () => {
  const calls = [];
  const { handlers, event, dispose } = setup(null, { koboldcppProcessApplication: {
    async start() { calls.push('start'); return { state: 'running', pid: 42 }; },
    async stop() { calls.push('stop'); return { state: 'stopped' }; },
    getStatus() { calls.push('status'); return { state: 'stopped' }; },
  } });
  assert.deepEqual(await handlers.get('ataraxia:models:start-koboldcpp')(event()), { state: 'running', pid: 42 });
  assert.deepEqual(await handlers.get('ataraxia:models:koboldcpp-status')(event()), { state: 'stopped' });
  await assert.rejects(handlers.get('ataraxia:models:stop-koboldcpp')(event('https://untrusted.test/')));
  assert.deepEqual(calls, ['start', 'status']);
  dispose(); await Promise.resolve();
  assert.deepEqual(calls, ['start', 'status']);
  assert.equal(handlers.has('ataraxia:models:start-koboldcpp'), false);
});

test('ウィンドウのIPC破棄は起動中の別バックエンドを停止しない', async () => {
  const stops = [];
  const process = id => ({
    start: async () => ({}), getStatus: () => ({ state: 'starting' }),
    stop: async () => { stops.push(id); throw new Error('Another local backend is running.'); },
  });
  const { handlers, dispose } = setup(null, {
    koboldcppProcessApplication: process('koboldcpp'), llamaCppApplication: process('llama-cpp'),
  });
  dispose();
  await Promise.resolve();
  assert.deepEqual(stops, []);
  assert.equal(handlers.has('ataraxia:models:stop-llama-cpp'), false);
  assert.equal(handlers.has('ataraxia:models:stop-koboldcpp'), false);
});

test('KoboldCppの起動失敗は信頼済みIPCへ構造化診断を返す', async () => {
  const { handlers, event, dispose } = setup(null, { koboldcppProcessApplication: {
    async start() { throw Object.assign(new Error('startup failed'), { startupFailure: { reason: 'out_of_memory', exitCode: 17 } }); },
    async stop() { return { state: 'stopped' }; },
    getStatus() { return { state: 'stopped' }; },
  } });
  assert.deepEqual(await handlers.get('ataraxia:models:start-koboldcpp')(event()),
    { state: 'failed', failure: { reason: 'out_of_memory', exitCode: 17 } });
  await assert.rejects(handlers.get('ataraxia:models:start-koboldcpp')(event('https://untrusted.test/')));
  dispose();
});

test('routes workspace media selection and processing through trusted IPC and active session workspace', async () => {
  const calls = [];
  const mediaToolsApplication = {
    async caption(input) { calls.push(['caption', input]); return { caption: 'caption' }; },
    async transcribe(input) { calls.push(['transcribe', input]); return { transcript: 'words' }; },
  };
  const workspaceMediaFilePort = { async pick(input) { calls.push(['pick', input]); return { path: 'image.png' }; } };
  const resolveWorkspace = async (input) => { calls.push(['workspace', input]); return 'C:/safe/workspace'; };
  const sessionExecutionStore = { async getExecutionData(projectName, sessionId) {
    calls.push(['execution', projectName, sessionId]); return { task: { name: sessionId, working_directory: 'workspace' } };
  } };
  const { handlers, event, dispose } = setup(null, { mediaToolsApplication, workspaceMediaFilePort, resolveWorkspace, sessionExecutionStore });
  assert.deepEqual(await handlers.get('ataraxia:media:pick-workspace-file')(event(), 'Research', 'session-a', 'image'), { path: 'image.png' });
  assert.deepEqual(await handlers.get('ataraxia:media:caption-image')(event(), { path: 'image.png' }, 'describe'), { caption: 'caption' });
  assert.deepEqual(await handlers.get('ataraxia:media:transcribe-audio')(event(), { path: 'audio.wav' }, 'ja'), { transcript: 'words' });
  await assert.rejects(handlers.get('ataraxia:media:pick-workspace-file')(event('https://untrusted.test/'), 'Research', 'session-a', 'image'));
  assert.equal(calls[0][0], 'execution');
  assert.equal(calls[1][0], 'workspace');
  assert.equal(calls[2][1].workspaceRoot, 'C:/safe/workspace');
  assert.deepEqual(calls.slice(3).map((call) => call[0]), ['caption', 'transcribe']);
  dispose();
  assert.equal(handlers.has('ataraxia:media:caption-image'), false);
});

test('routes explicit web search and selected page reading through trusted IPC', async () => {
  const calls = [];
  const app = { async getSettings() { return { enabled: true, endpoint: 'https://search.example.test', maximumResults: 5 }; },
    async updateSettings(settings) { calls.push(['update', settings]); return settings; },
    async search(query) { calls.push(['search', query]); return [{ id: 'web-001', url: 'https://news.example.test/' }]; },
    async readPage(url) { calls.push(['read-page', url]); return { url, title: 'News', text: 'body' }; } };
  const { handlers, event, dispose } = setup(null, { webResearchApplication: app });
  assert.deepEqual(await handlers.get('ataraxia:web:search')(event(), 'query'), [{ id: 'web-001', url: 'https://news.example.test/' }]);
  assert.deepEqual(await handlers.get('ataraxia:web:read-page')(event(), 'https://news.example.test/'),
    { url: 'https://news.example.test/', title: 'News', text: 'body' });
  await assert.rejects(handlers.get('ataraxia:web:search')(event('https://untrusted.test/'), 'query'));
  assert.deepEqual(calls, [['search', 'query'], ['read-page', 'https://news.example.test/']]);
  dispose();
  assert.equal(handlers.has('ataraxia:web:search'), false);
  assert.equal(handlers.has('ataraxia:web:read-page'), false);
});

test('routes OpenAPI settings, discovery, execution, and credential operations only through trusted IPC', async () => {
  const calls = [];
  const app = { async listServers() { calls.push(['list']); return [{ id: 'api', name: 'API', spec_url: 'https://api.example.test/openapi.json', enabled: true }]; },
    async updateServers(value) { calls.push(['update', value]); return value; }, async discover(id) { calls.push(['discover', id]); return { operations: [] }; },
    async run(...args) { calls.push(['run', ...args]); return { status: 'cancelled' }; } };
  const vault = { async set(...args) { calls.push(['set-credential', ...args]); return { saved: true }; },
    async has(...args) { calls.push(['has-credential', ...args]); return true; }, async delete(...args) { calls.push(['delete-credential', ...args]); return { deleted: true }; } };
  const { handlers, event, dispose } = setup(null, { openApiApplication: app, openApiCredentialVault: vault });
  assert.deepEqual(await handlers.get('ataraxia:openapi:list-servers')(event()), await app.listServers());
  assert.deepEqual(await handlers.get('ataraxia:openapi:discover-operations')(event(), 'api'), { operations: [] });
  assert.deepEqual(await handlers.get('ataraxia:openapi:run-operation')(event(), 'api', 'read', {}), { status: 'cancelled' });
  assert.deepEqual(await handlers.get('ataraxia:openapi:set-credential')(event(), 'api', 'auth', 'secret'), { saved: true });
  assert.deepEqual(await handlers.get('ataraxia:openapi:get-credential-status')(event(), 'api', 'auth'), { stored: true });
  assert.deepEqual(await handlers.get('ataraxia:openapi:delete-credential')(event(), 'api', 'auth'), { deleted: true });
  await assert.rejects(handlers.get('ataraxia:openapi:list-servers')(event('https://untrusted.test/')));
  dispose();
  for (const channel of ['ataraxia:openapi:list-servers', 'ataraxia:openapi:update-servers', 'ataraxia:openapi:discover-operations',
    'ataraxia:openapi:run-operation', 'ataraxia:openapi:set-credential', 'ataraxia:openapi:get-credential-status', 'ataraxia:openapi:delete-credential']) {
    assert.equal(handlers.has(channel), false);
  }
  assert.equal(calls.some((entry) => entry.includes('secret')), true);
});

test('routes MCP settings and explicit tool discovery through trusted IPC and removes handlers on disposal', async () => {
  const calls = [];
  const mcp = {
    async listServers() { calls.push(['list']); return []; },
    async updateServers(servers) { calls.push(['update', servers]); return servers; },
    async discoverTools(id) { calls.push(['discover', id]); return [{ name: 'echo' }]; },
    async discoverResources(id, options) { calls.push(['discover-resources', id, options.signal]); return { resources: [], templates: [] }; },
    async readResource(id, resource, options) { calls.push(['read-resource', id, resource.uri, options.signal]); return { uri: resource.uri, text: 'text' }; },
    async discoverPrompts(id, options) { calls.push(['discover-prompts', id, options.signal]); return []; },
    async getPrompt(id, name, args, options) { calls.push(['get-prompt', id, name, args, options.signal]); return { messages: [] }; },
    async callTool(serverId, toolName, args, options) {
      calls.push(['call-tool', serverId, toolName, args, options.signal]);
      if (args.hold) return new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true }));
      return { content: [] };
    },
  };
  const { handlers, event, dispose } = setup(mcp);
  assert.deepEqual(await handlers.get('ataraxia:mcp:list-servers')(event()), []);
  assert.deepEqual(await handlers.get('ataraxia:mcp:update-servers')(event(), []), []);
  assert.deepEqual(await handlers.get('ataraxia:mcp:discover-tools')(event(), 'tools'), [{ name: 'echo' }]);
  const operationId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  assert.deepEqual(await handlers.get('ataraxia:mcp:discover-resources')(event(), operationId, 'tools'), { resources: [], templates: [] });
  assert.deepEqual(await handlers.get('ataraxia:mcp:read-resource')(event(), operationId, 'tools', { uri: 'ataraxia://guide' }), { uri: 'ataraxia://guide', text: 'text' });
  assert.deepEqual(await handlers.get('ataraxia:mcp:discover-prompts')(event(), operationId, 'tools'), []);
  assert.deepEqual(await handlers.get('ataraxia:mcp:get-prompt')(event(), operationId, 'tools', 'draft', {}), { messages: [] });
  const callOperationId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  assert.deepEqual(await handlers.get('ataraxia:mcp:call-tool')(event(), callOperationId, 'tools', 'echo', { text: 'x' }), { content: [] });
  assert.equal(await handlers.get('ataraxia:mcp:cancel-tool-call')(event(), operationId), false);
  const pendingId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const pending = handlers.get('ataraxia:mcp:call-tool')(event(), pendingId, 'tools', 'echo', { hold: true });
  await Promise.resolve();
  assert.equal(await handlers.get('ataraxia:mcp:cancel-tool-call')(event(), pendingId), true);
  await assert.rejects(pending, /cancel/i);
  await assert.rejects(handlers.get('ataraxia:mcp:list-servers')(event('https://evil.test')),
    (error) => error.code === 'IPC_UNTRUSTED_SENDER');
  assert.deepEqual(calls.slice(0, 3), [['list'], ['update', []], ['discover', 'tools']]);
  assert.equal(calls.length, 9);
  assert.deepEqual(calls.slice(3, 5).map(([kind]) => kind), ['discover-resources', 'read-resource']);
  assert.deepEqual(calls.slice(5, 7).map(([kind]) => kind), ['discover-prompts', 'get-prompt']);
  assert.equal(calls[7][0], 'call-tool');
  assert.equal(calls[8][0], 'call-tool');
  assert.equal(calls[8][1], 'tools');
  assert.equal(calls[8][4].aborted, true);
  dispose();
  assert.equal(handlers.has('ataraxia:mcp:list-servers'), false);
  assert.equal(handlers.has('ataraxia:mcp:call-tool'), false);
  assert.equal(handlers.has('ataraxia:mcp:discover-resources'), false);
});

test('routes MCP OAuth begin, completion, cancellation and credential status through trusted IPC', async () => {
  const calls = [];
  let server = { id: 'mcp-http', name: 'MCP HTTP', enabled: true, transport: 'streamable-http', endpoint: 'https://mcp.example.test/api', oauth_client_id: '' };
  const mcp = { async listServers() { return [server]; }, async updateServers(servers) { calls.push(['update', servers]); server = servers[0]; return servers; },
    async discoverTools() { return []; }, async callTool() { return { content: [] }; },
    async discoverResources() { return { resources: [], templates: [] }; }, async readResource() { return {}; },
    async discoverPrompts() { return []; }, async getPrompt() { return { messages: [] }; } };
  let connected = false;
  const vault = {
    async has() { return false; }, async set() {}, async delete() {},
    async hasOAuth(_server, clientId) { calls.push(['has-oauth', clientId]); return connected && clientId === 'public-client'; },
    async deleteOAuth(_server, clientId) { calls.push(['delete-oauth', clientId]); return { deleted: true }; },
  };
  const oauth = {
    async begin(input) { calls.push(['begin', input]); return { operationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', serverId: input.server.id }; },
    async complete(id) { calls.push(['complete', id]); connected = true; return { connected: true, serverId: server.id, clientId: 'public-client' }; },
    async cancel(id) { calls.push(['cancel', id]); return { cancelled: true }; },
  };
  const oauthCredentialApplication = {
    async disconnect(target) { calls.push(['disconnect', target.id]); server.oauth_client_id = ''; connected = false;
      return { disconnected: true, serverId: target.id, clientId: 'public-client' }; },
  };
  const state = setup(mcp, { mcpCredentialVault: vault, mcpOAuthTransactionApplication: oauth,
    mcpOAuthCredentialApplication: oauthCredentialApplication });
  const { handlers, event, dispose } = state;
  const op = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  assert.deepEqual(await handlers.get('ataraxia:mcp:oauth-begin')(event(), server.id, 'public-client', ['read']),
    { operationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', serverId: server.id });
  assert.deepEqual(await handlers.get('ataraxia:mcp:oauth-complete')(event(), 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
    { connected: true, serverId: server.id, clientId: 'public-client' });
  assert.equal(calls.at(-1)[0], 'update');
  assert.equal(calls.at(-1)[1][0].oauth_client_id, 'public-client');
  assert.deepEqual(await handlers.get('ataraxia:mcp:oauth-status')(event(), server.id), { connected: true });
  assert.deepEqual(await handlers.get('ataraxia:mcp:oauth-disconnect')(event(), server.id),
    { disconnected: true, serverId: server.id, clientId: 'public-client' });
  assert.deepEqual(await handlers.get('ataraxia:mcp:oauth-status')(event(), server.id), { connected: false });
  assert.deepEqual(await handlers.get('ataraxia:mcp:oauth-cancel')(event(), op), { cancelled: true });
  await assert.rejects(handlers.get('ataraxia:mcp:oauth-begin')(event('https://evil.test'), server.id, 'client', []),
    (error) => error.code === 'IPC_UNTRUSTED_SENDER');
  dispose();
  for (const channel of ['ataraxia:mcp:oauth-begin', 'ataraxia:mcp:oauth-complete',
    'ataraxia:mcp:oauth-cancel', 'ataraxia:mcp:oauth-status', 'ataraxia:mcp:oauth-disconnect']) assert.equal(handlers.has(channel), false);
});

test('routes model parameter preset selection and persistence through trusted IPC', async () => {
  const state = setup(); const { handlers, event } = state;
  assert.deepEqual(await handlers.get('ataraxia:models:get-parameter-presets')(event()), { presets: [], active_preset_id: '' });
  await handlers.get('ataraxia:models:select-parameter-preset')(event(), 'builtin:test');
  await handlers.get('ataraxia:models:create-parameter-preset')(event(), 'Personal', { temperature: 0.4 });
  await handlers.get('ataraxia:models:save-parameter-preset')(event(), 'custom', { temperature: 0.5 });
  await handlers.get('ataraxia:models:rename-parameter-preset')(event(), 'custom', 'Renamed');
  await handlers.get('ataraxia:models:delete-parameter-preset')(event(), 'custom');
  await handlers.get('ataraxia:models:preview-parameter-preset-import')(event());
  await handlers.get('ataraxia:models:save-parameter-preset-import')(event(), 'review', []);
  await handlers.get('ataraxia:models:cancel-parameter-preset-import')(event(), 'review');
  await handlers.get('ataraxia:models:get-session-parameter-preset')(event(), 'Alpha', 'session-a');
  await handlers.get('ataraxia:models:set-session-parameter-preset')(event(), 'Alpha', 'session-a', 'preset-a');
  assert.deepEqual(state.sessionModelParameterPresetCalls, [['get', 'Alpha', 'session-a'], ['set', 'Alpha', 'session-a', 'preset-a']]);
  assert.deepEqual(state.modelParameterPresetCalls.map(([kind]) => kind), ['get', 'select', 'create', 'save', 'rename', 'delete', 'prepare-import', 'save-import', 'cancel-import']);
  await assert.rejects(handlers.get('ataraxia:models:get-parameter-presets')(event('https://evil.test')), (error) => error.code === 'IPC_UNTRUSTED_SENDER');
  state.dispose();
  assert.equal(handlers.has('ataraxia:models:get-parameter-presets'), false);
  assert.equal(handlers.has('ataraxia:models:get-session-parameter-preset'), false);
  assert.equal(handlers.has('ataraxia:models:set-session-parameter-preset'), false);
  assert.equal(handlers.has('ataraxia:models:rename-parameter-preset'), false);
  assert.equal(handlers.has('ataraxia:models:delete-parameter-preset'), false);
  assert.equal(handlers.has('ataraxia:models:preview-parameter-preset-import'), false);
});

test('routes individual message token counts through trusted IPC and removes the handler on disposal', async () => {
  const { handlers, event, dispose, messageTokenCountCalls } = setup();
  const input = { text: 'Exact body', sourceKind: 'user_query' };
  assert.deepEqual(await handlers.get('ataraxia:conversation:count-body-tokens')(event(), input), { token_count: 17 });
  await assert.rejects(handlers.get('ataraxia:conversation:count-body-tokens')(event('https://untrusted.test/'), input),
    { code: 'IPC_UNTRUSTED_SENDER' });
  assert.deepEqual(messageTokenCountCalls, [input]);
  dispose();
  assert.equal(handlers.has('ataraxia:conversation:count-body-tokens'), false);
});

test('routes list and create only from the trusted main document', async () => {
  const { handlers, calls, conversationCalls, responseCandidateSelectionCalls, modelComparisonCalls,
    workflowCalls, policyCalls, event } = setup();
  const { handlers: themeHandlers, guiThemeCalls, event: themeEvent } = setup();
  assert.deepEqual(await themeHandlers.get('ataraxia:gui-theme:get')(themeEvent()), { selection: 'dark', resolved: 'dark' });
  assert.deepEqual(await themeHandlers.get('ataraxia:gui-theme:set')(themeEvent(), 'light'), { selection: 'light', resolved: 'light' });
  const initialDisplay = await themeHandlers.get('ataraxia:gui-display:get')(themeEvent());
  assert.equal(initialDisplay.autoScroll, true);
  const displaySettings = { fontScalePercent: 110, conversationWidthPercent: 90, reduceMotion: true, autoScroll: false };
  assert.deepEqual(await themeHandlers.get('ataraxia:gui-display:set')(themeEvent(), displaySettings), displaySettings);
  assert.deepEqual(guiThemeCalls, [['get'], ['set', 'light'], ['display', displaySettings]]);
  const { handlers: modelHandlers, modelSettingsCalls, event: modelEvent } = setup();
  assert.deepEqual(await modelHandlers.get('ataraxia:models:get-settings')(modelEvent()), { thinking_enabled: true });
  assert.deepEqual(await modelHandlers.get('ataraxia:models:update-settings')(modelEvent(), { thinking_enabled: false }), {
    thinking_enabled: false,
  });
  assert.deepEqual(modelSettingsCalls, [['get'], ['update', { thinking_enabled: false }]]);
  assert.deepEqual(await modelHandlers.get('ataraxia:models:create-profile')(modelEvent(), { name: 'new' }), { name: 'new' });
  assert.deepEqual(await modelHandlers.get('ataraxia:models:update-profile')(modelEvent(), { id: 'local' }), { id: 'local' });
  assert.equal(await modelHandlers.get('ataraxia:models:delete-profile')(modelEvent(), 'local'), 'local');
  assert.deepEqual(await modelHandlers.get('ataraxia:models:test-connection')(modelEvent(), 'local'), { success: true });
  assert.deepEqual(await modelHandlers.get('ataraxia:models:add-koboldcpp-model-directory')(modelEvent(), 'embedding'), { status: 'added' });
  assert.deepEqual(await modelHandlers.get('ataraxia:models:remove-koboldcpp-model-directory')(modelEvent(), 'embedding', 'C:/models'), { status: 'removed' });
  await assert.rejects(modelHandlers.get('ataraxia:models:add-koboldcpp-model-directory')(modelEvent('https://untrusted.test/')));
  await assert.rejects(modelHandlers.get('ataraxia:models:remove-koboldcpp-model-directory')(modelEvent('https://untrusted.test/')));
  assert.deepEqual(modelSettingsCalls.slice(2), [
    ['create-profile', { name: 'new' }], ['update-profile', { id: 'local' }], ['delete-profile', 'local'],
    ['test-connection', 'local'], ['add-model-directory', 'embedding'], ['remove-model-directory', 'embedding', 'C:/models'],
  ]);

  assert.deepEqual(await handlers.get('ataraxia:projects:list')(event()), ['Sample']);
  assert.deepEqual(await handlers.get('ataraxia:projects:create')(event(), 'Sample'), { name: 'Sample' });
  assert.deepEqual(await handlers.get('ataraxia:projects:rename')(event(), 'Sample', 'Renamed'), {
    previousName: 'Sample', name: 'Renamed',
  });
  assert.deepEqual(await handlers.get('ataraxia:projects:delete')(event(), 'Sample'), { name: 'Sample' });
  assert.deepEqual(await handlers.get('ataraxia:projects:get-settings')(event(), 'Sample'), {});
  assert.deepEqual(await handlers.get('ataraxia:response-refinements:get')(event(), 'Sample'), []);
  assert.deepEqual(await handlers.get('ataraxia:response-refinements:set')(event(), 'Sample', []), []);
  assert.deepEqual(await handlers.get('ataraxia:quick-requests:get')(event(), 'Sample'), []);
  assert.deepEqual(await handlers.get('ataraxia:quick-requests:set')(event(), 'Sample', []), []);
  assert.deepEqual(await handlers.get('ataraxia:quick-requests:preview-import')(event(), 'Sample', '[]'), { templates: [] });
  assert.deepEqual(await handlers.get('ataraxia:quick-requests:get-variables')(event(), '{{project}}'), []);
  assert.equal(await handlers.get('ataraxia:quick-requests:expand')(event(), 'x', {}, {}), 'x');
  assert.deepEqual(calls, [
    ['list'], ['create', 'Sample'], ['rename', 'Sample', 'Renamed'], ['delete', 'Sample'],
    ['get-settings', 'Sample'],
    ['get-refinements', 'Sample'], ['set-refinements', 'Sample', []],
    ['get-quick-requests', 'Sample'], ['set-quick-requests', 'Sample', []],
    ['preview-quick-request-import', 'Sample', '[]'], ['quick-request-variables', '{{project}}'],
    ['expand-quick-request', 'x', {}, {}],
  ]);
  assert.deepEqual(workflowCalls, [['quiesce-project', 'Sample'], ['quiesce-project', 'Renamed'], ['quiesce-project', 'Sample']]);
  const { handlers: sessionHandlers, sessionCalls, event: trustedEvent } = setup();
  assert.deepEqual(await sessionHandlers.get('ataraxia:sessions:list')(trustedEvent(), 'Sample'), []);
  assert.deepEqual(await sessionHandlers.get('ataraxia:sessions:branch-navigation')(trustedEvent(), 'Sample', 'session-a'), {
    current_id: 'session-a', can_navigate: false, sessions: [],
  });
  assert.deepEqual(await sessionHandlers.get('ataraxia:sessions:search')(trustedEvent(), 'hello'), []);
  assert.deepEqual(await sessionHandlers.get('ataraxia:sessions:create')(trustedEvent(), 'Sample', 'New session'), {
    id: 'session-new', title: 'New session',
  });
  assert.deepEqual(await sessionHandlers.get('ataraxia:sessions:rename')(trustedEvent(), 'Sample', 'session-a', 'Renamed'), {
    id: 'session-a', title: 'Renamed',
  });
  assert.deepEqual(await sessionHandlers.get('ataraxia:sessions:delete')(trustedEvent(), 'Sample', 'session-a'), { id: 'session-a' });
  assert.deepEqual(await sessionHandlers.get('ataraxia:sessions:branch')(trustedEvent(), 'Sample', 'session-a', 2), {
    id: 'session-branch',
  });
  assert.deepEqual(sessionCalls, [['list', 'Sample'], ['branch-navigation', 'Sample', 'session-a'],
    ['search', 'hello'], ['create', 'Sample', 'New session'],
    ['rename', 'Sample', 'session-a', 'Renamed'], ['delete', 'Sample', 'session-a'],
    ['branch', 'Sample', 'session-a', 2]]);
  assert.deepEqual(await handlers.get('ataraxia:conversation:get')(event(), 'Sample', 'session-a'), { entries: [] });
  assert.deepEqual(await handlers.get('ataraxia:conversation:add-request')(event(), 'Sample', 'session-a', 'Help'), {
    entries: [{ body: 'Help' }],
  });
  assert.deepEqual(await handlers.get('ataraxia:conversation:set-candidate-favorite')(event(), 'Sample', 'session-a', 'request', 'candidate', true), { entries: [] });
  assert.deepEqual(await handlers.get('ataraxia:conversation:set-entry-visibility')(event(), 'Sample', 'session-a', 0, 'user_query', 'Help', false), { entries: [] });
  assert.deepEqual(await handlers.get('ataraxia:conversation:set-user-query')(event(), 'Sample', 'session-a', 0, 'Help', 'Edited help'), {
    entries: [{ kind: 'user_query', body: 'Edited help' }],
  });
  await assert.rejects(handlers.get('ataraxia:conversation:set-user-query')(event('https://untrusted.test/'),
    'Sample', 'session-a', 0, 'Help', 'Injected'), { code: 'IPC_UNTRUSTED_SENDER' });
  assert.deepEqual(await handlers.get('ataraxia:conversation:select-candidate')(event(), 'Sample', 'session-a', 2, 'request', 'candidate'), {
    status: 'selected', candidateId: 'candidate',
  });
  assert.deepEqual(responseCandidateSelectionCalls, [{ projectName: 'Sample', sessionId: 'session-a', entryIndex: 2,
    requestId: 'request', candidateId: 'candidate' }]);
  const comparisonInput = { projectName: 'Sample', sessionId: 'session-a', entryIndex: 2,
    requestId: 'request', sourceCandidateId: 'candidate', selectedProfileIds: ['local-a', 'local-b'] };
  assert.deepEqual(await handlers.get('ataraxia:conversation:compare-models')(event(), 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', comparisonInput), {
    candidates: [], failures: [], prompt_sha256: 'a'.repeat(64),
  });
  assert.equal(modelComparisonCalls[0].projectName, 'Sample');
  assert.equal(typeof modelComparisonCalls[0].signal.throwIfAborted, 'function');
  assert.deepEqual(conversationCalls, [['get', 'Sample', 'session-a'], ['add', 'Sample', 'session-a', 'Help'],
    ['favorite', 'Sample', 'session-a', 'request', 'candidate', true],
    ['visibility', 'Sample', 'session-a', 0, 'user_query', 'Help', false],
    ['edit-query', 'Sample', 'session-a', 0, 'Help', 'Edited help']]);
  const { handlers: refinementHandlers, refinementCalls: refinementEvents, event: refinementEvent } = setup();
  const refinementInput = { projectName: 'Sample', sessionId: 'session-a', entryIndex: 0,
    requestId: 'request', requestText: 'Question', sourceCandidateId: 'candidate', sourceResponse: 'Answer',
    refinementPrompt: 'Make concise.' };
  assert.deepEqual(await refinementHandlers.get('ataraxia:conversation:refinement-preview')(refinementEvent(), refinementInput), {
    preview_id: 'preview-id', revision: 'Draft',
  });
  assert.deepEqual(await refinementHandlers.get('ataraxia:conversation:refinement-accept')(refinementEvent(), { preview_id: 'preview-id', revision: 'Draft' }, 'Edited'), { entries: [] });
  assert.equal(await refinementHandlers.get('ataraxia:conversation:refinement-cancel')(refinementEvent(), { preview_id: 'preview-id' }), true);
  assert.deepEqual(refinementEvents, [['preview', refinementInput],
    ['accept', { preview_id: 'preview-id', revision: 'Draft' }, 'Edited'], ['cancel', { preview_id: 'preview-id' }]]);
  assert.deepEqual(await handlers.get('ataraxia:conversation:run-workflow')(event(), 'Sample', 'session-a', 'Help'), {
    response_text: 'Finished',
  });
  assert.deepEqual(workflowCalls, [['quiesce-project', 'Sample'], ['quiesce-project', 'Renamed'], ['quiesce-project', 'Sample'],
    { projectName: 'Sample', sessionId: 'session-a', request: 'Help' }]);
  const inspectedResult = await handlers.get('ataraxia:conversation:run-workflow')(event(), 'Sample', 'session-a', 'Inspect',
    undefined, undefined, false, true);
  assert.deepEqual(inspectedResult.prompt_inspection.events.map((entry) => entry.event_kind), ['role_input']);
  assert.match(inspectedResult.prompt_inspection.text, /Synthetic inspected request/u);
  assert.equal(typeof workflowCalls.at(-1).onPromptInspectionEvent, 'function');
  assert.equal(Object.hasOwn(await handlers.get('ataraxia:conversation:run-workflow')(event(), 'Sample', 'session-a', 'No capture'),
    'prompt_inspection'), false);
  await assert.rejects(handlers.get('ataraxia:conversation:run-workflow')(event(), 'Sample', 'session-a', 'Bad flag',
    undefined, undefined, false, 'yes'), { code: 'PROMPT_INSPECTION_FLAG_INVALID' });
  assert.equal(await handlers.get('ataraxia:conversation:can-continue-reporter')(event(), 'Sample', 'session-a'), true);
  assert.deepEqual(workflowCalls.at(-1), ['can-continue-reporter', { projectName: 'Sample', sessionId: 'session-a' }]);
  const selectedPaths = ['docs/brief.md'];
  const selectedHashes = { 'docs/brief.md': 'a'.repeat(64) };
  await handlers.get('ataraxia:conversation:run-workflow')(event(), 'Sample', 'session-a', 'Use brief', selectedPaths, selectedHashes);
  assert.deepEqual(workflowCalls.at(-1), { projectName: 'Sample', sessionId: 'session-a', request: 'Use brief',
    referenceAttachments: selectedPaths, referenceAttachmentHashes: selectedHashes });
  const mediaPaths = ['images/cover.png', 'audio/sample.wav'];
  await handlers.get('ataraxia:conversation:run-workflow')(event(), 'Sample', 'session-a', 'Inspect media',
    undefined, undefined, false, false, mediaPaths);
  assert.deepEqual(workflowCalls.at(-1), { projectName: 'Sample', sessionId: 'session-a', request: 'Inspect media',
    mediaAttachments: mediaPaths });
  const regeneration = { entryIndex: 2, requestId: 'request-id', expectedBody: 'Latest query' };
  await handlers.get('ataraxia:conversation:run-workflow')(event(), 'Sample', 'session-a', 'Latest query',
    undefined, undefined, false, false, undefined, regeneration);
  assert.deepEqual(workflowCalls.at(-1), { projectName: 'Sample', sessionId: 'session-a', request: 'Latest query', regenerate: regeneration });
  assert.deepEqual(await handlers.get('ataraxia:sessions:get-command-approvals')(event(), 'Sample', 'session-a'), { commands: [], approved_ids: [] });
  assert.deepEqual(await handlers.get('ataraxia:sessions:update-command-approvals')(event(), 'Sample', 'session-a', ['git_status']), { approved_ids: ['git_status'] });
  assert.deepEqual(await handlers.get('ataraxia:commands:get-policy')(event()), []);
  assert.deepEqual(await handlers.get('ataraxia:commands:update-policy')(event(), []), { allowed_commands: [] });
  assert.deepEqual(policyCalls, [['get'], ['update', []]]);
});

test('returns selected UI locale dictionaries only to the trusted Renderer and removes the route on dispose', async () => {
  const locale = { language: 'en', sourceLocale: { gui_ready: '準備完了' }, targetLocale: { gui_ready: 'Ready' } };
  const { handlers, event, dispose } = setup(undefined, { getInterfaceLocale: () => locale });
  const handler = handlers.get('ataraxia:ui:get-locale');
  assert.equal(typeof handler, 'function');
  assert.deepEqual(await handler(event()), locale);
  await assert.rejects(handler(event('https://evil.example/')), { code: 'IPC_UNTRUSTED_SENDER' });
  dispose();
  assert.equal(handlers.has('ataraxia:ui:get-locale'), false);
});

test('opens the workspace reference picker using only the active session workspace', async () => {
  const pickerCalls = [];
  const { handlers, event, dispose } = setup(null, {
    workspaceReferenceFilePort: { async pick(input) { pickerCalls.push(input); return [{ path: 'docs/brief.md', sha256: 'a'.repeat(64) }]; } },
    resolveWorkspace: async (input) => { pickerCalls.push(input); return 'C:/safe/workspace'; },
    sessionExecutionStore: { async getExecutionData(projectName, sessionId) {
      pickerCalls.push(['execution', projectName, sessionId]); return { task: { workspace: 'session' } };
    } },
  });
  assert.deepEqual(await handlers.get('ataraxia:workspace-references:pick')(event(), 'Sample', 'session-a'), [
    { path: 'docs/brief.md', sha256: 'a'.repeat(64) },
  ]);
  assert.deepEqual(pickerCalls.slice(0, 2), [['execution', 'Sample', 'session-a'],
    { projectName: 'Sample', sessionId: 'session-a', task: { workspace: 'session' } }]);
  assert.equal(pickerCalls[2].workspaceRoot, 'C:/safe/workspace');
  assert.equal(pickerCalls[2].parentWindow.webContents.id, 17);
  dispose();
});

test('routes local message translation and user cancellation through trusted IPC only', async () => {
  const { handlers, translationCalls, event, dispose } = setup();
  const operationId = 'c43f1d5e-4280-4d16-8cf3-6b7c8a9d0e12';
  assert.deepEqual(await handlers.get('ataraxia:conversation:translate-message')(event(), operationId, 'Hello', 'Japanese'), {
    source: 'Hello', target_language: 'Japanese', translation: 'translated',
  });
  const pendingId = 'd43f1d5e-4280-4d16-8cf3-6b7c8a9d0e12';
  const pending = handlers.get('ataraxia:conversation:translate-message')(event(), pendingId, 'hold', 'Japanese');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(await handlers.get('ataraxia:conversation:cancel-translation')(event(), pendingId), true);
  await assert.rejects(pending);
  assert.equal(await handlers.get('ataraxia:conversation:cancel-translation')(event(), pendingId), false);
  await assert.rejects(handlers.get('ataraxia:conversation:translate-message')(event('file:///untrusted'),
    'e43f1d5e-4280-4d16-8cf3-6b7c8a9d0e12', 'Hello', 'Japanese'), { code: 'IPC_UNTRUSTED_SENDER' });
  assert.deepEqual(translationCalls.slice(0, 2).map(([action, source, language]) => [action, source, language]), [
    ['translate', 'Hello', 'Japanese'], ['translate', 'hold', 'Japanese'],
  ]);
  dispose();
  assert.equal(translationCalls.at(-1)[0], 'cancel-all');
  assert.equal(handlers.has('ataraxia:conversation:translate-message'), false);
  assert.equal(handlers.has('ataraxia:conversation:cancel-translation'), false);
});

test('routes prompt completion through trusted IPC with bounded operation IDs and cancellation', async () => {
  const { handlers, promptAutocompleteCalls, event, dispose } = setup();
  const operationId = 'a43f1d5e-4280-4d16-8cf3-6b7c8a9d0e12';
  assert.deepEqual(await handlers.get('ataraxia:conversation:suggest-prompt-autocomplete')(event(), operationId, 'draft'), {
    draft: 'draft', completion: ' next',
  });
  const pendingId = 'b43f1d5e-4280-4d16-8cf3-6b7c8a9d0e12';
  const pending = handlers.get('ataraxia:conversation:suggest-prompt-autocomplete')(event(), pendingId, 'hold');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(await handlers.get('ataraxia:conversation:cancel-prompt-autocomplete')(event(), pendingId), true);
  await assert.rejects(pending);
  assert.equal(await handlers.get('ataraxia:conversation:cancel-prompt-autocomplete')(event(), pendingId), false);
  await assert.rejects(handlers.get('ataraxia:conversation:suggest-prompt-autocomplete')(event('file:///untrusted'),
    'c43f1d5e-4280-4d16-8cf3-6b7c8a9d0e12', 'draft'), { code: 'IPC_UNTRUSTED_SENDER' });
  await assert.rejects(handlers.get('ataraxia:conversation:cancel-prompt-autocomplete')(event('file:///untrusted'), pendingId),
    { code: 'IPC_UNTRUSTED_SENDER' });
  dispose();
  assert.equal(promptAutocompleteCalls.at(-1)[0], 'cancel-all');
  assert.equal(handlers.has('ataraxia:conversation:suggest-prompt-autocomplete'), false);
  assert.equal(handlers.has('ataraxia:conversation:cancel-prompt-autocomplete'), false);
});

test('routes volatile temporary chat turns and cancellation through trusted IPC only', async () => {
  const { handlers, temporaryChatCalls, event, dispose } = setup();
  const state = { schema_version: 1, messages: [] };
  const operationId = 'c43f1d5e-4280-4d16-8cf3-6b7c8a9d0e12';
  assert.deepEqual(await handlers.get('ataraxia:temporary-chat:turn')(event(), operationId, state, 'Hello'), {
    status: 'complete', state, answer: 'local answer',
  });
  const pendingId = 'd43f1d5e-4280-4d16-8cf3-6b7c8a9d0e12';
  const pending = handlers.get('ataraxia:temporary-chat:turn')(event(), pendingId, state, 'hold');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(await handlers.get('ataraxia:temporary-chat:cancel')(event(), pendingId), true);
  await assert.rejects(pending);
  assert.equal(await handlers.get('ataraxia:temporary-chat:cancel')(event(), pendingId), false);
  await assert.rejects(handlers.get('ataraxia:temporary-chat:turn')(event('file:///untrusted'),
    'e43f1d5e-4280-4d16-8cf3-6b7c8a9d0e12', state, 'Hello'), { code: 'IPC_UNTRUSTED_SENDER' });
  assert.equal(temporaryChatCalls[0][0], 'turn');
  assert.equal(temporaryChatCalls[0][1], state);
  assert.equal(temporaryChatCalls[0][2], 'Hello');
  dispose();
  assert.equal(temporaryChatCalls.at(-1)[0], 'cancel-all');
  assert.equal(handlers.has('ataraxia:temporary-chat:turn'), false);
  assert.equal(handlers.has('ataraxia:temporary-chat:cancel'), false);
});

test('routes agent profile catalog and selection requests through trusted IPC only', async () => {
  const { handlers, agentProfileCalls, event, dispose } = setup();
  assert.deepEqual(await handlers.get('ataraxia:agent-profiles:list')(event()), { schema_version: 1, profiles: [] });
  assert.deepEqual(await handlers.get('ataraxia:agent-profiles:preview')(event()), { fingerprint: 'f'.repeat(64), catalog: { profiles: [] } });
  assert.deepEqual(await handlers.get('ataraxia:agent-profiles:get-session-selection')(event(), 'Research', 'session-a'), {});
  assert.deepEqual(await handlers.get('ataraxia:agent-profiles:set-default')(event(), 'writer'), { id: 'writer' });
  assert.deepEqual(await handlers.get('ataraxia:agent-profiles:set-session')(event(), 'Research', 'session-a', 'writer'), { id: 'writer' });
  assert.deepEqual(await handlers.get('ataraxia:agent-profiles:set-project')(event(), 'Research', 'writer'), { id: 'writer' });
  assert.equal(await handlers.get('ataraxia:agent-profiles:resolve')(event(), 'Research', 'session-a'), null);
  await assert.rejects(handlers.get('ataraxia:agent-profiles:list')(event('file:///untrusted')), { code: 'IPC_UNTRUSTED_SENDER' });
  assert.deepEqual(agentProfileCalls, [['list'], ['preview'], ['get-session-selection', 'Research', 'session-a'], ['default', 'writer'], ['session', 'Research', 'session-a', 'writer'],
    ['project', 'Research', 'writer'], ['resolve', 'Research', 'session-a']]);
  dispose();
  assert.equal(handlers.has('ataraxia:agent-profiles:list'), false);
});

test('routes both supported profile imports through trusted file selection and reviewed save IPC', async () => {
  const { handlers, profileImportCalls, event, dispose } = setup();
  assert.equal((await handlers.get('ataraxia:agent-profiles:preview-sillytavern')(event())).source_format, 'v2-json');
  assert.equal((await handlers.get('ataraxia:agent-profiles:preview-openwebui')(event())).source_format, 'openwebui_skill_json');
  const payload = { fingerprint: 'a'.repeat(64), candidateProfiles: [], reviewedProfiles: [] };
  assert.deepEqual(await handlers.get('ataraxia:agent-profiles:save-import')(event(), payload), { status: 'saved', imported_count: 1 });
  await assert.rejects(handlers.get('ataraxia:agent-profiles:preview-sillytavern')(event('file:///untrusted')), { code: 'IPC_UNTRUSTED_SENDER' });
  assert.deepEqual(profileImportCalls, [['pick-card'], ['sillytavern', { jsonText: '{"name":"Card"}' }],
    ['pick-skills'], ['openwebui', { jsonText: '[]' }], ['save', payload]]);
  dispose();
  assert.equal(handlers.has('ataraxia:agent-profiles:save-import'), false);
});

test('profile import IPC preserves expected review rejections as structured Renderer results', async () => {
  const { handlers, profileImportCalls, event, setProfileImportFailure } = setup();
  const input = { fingerprint: 'a'.repeat(64), candidateProfiles: [], reviewedProfiles: [] };
  setProfileImportFailure(Object.assign(new Error('Duplicate profile.'), { code: 'AGENT_PROFILE_EXISTS' }));
  assert.deepEqual(await handlers.get('ataraxia:agent-profiles:save-import')(event(), input),
    { status: 'rejected', code: 'AGENT_PROFILE_EXISTS' });
  setProfileImportFailure(Object.assign(new Error('Catalog changed.'), { code: 'AGENT_PROFILE_IMPORT_STALE' }));
  assert.deepEqual(await handlers.get('ataraxia:agent-profiles:save-import')(event(), input),
    { status: 'rejected', code: 'AGENT_PROFILE_IMPORT_STALE' });
  setProfileImportFailure(Object.assign(new Error('Unexpected failure.'), { code: 'UNEXPECTED_FAILURE' }));
  await assert.rejects(handlers.get('ataraxia:agent-profiles:save-import')(event(), input), { code: 'UNEXPECTED_FAILURE' });
  assert.deepEqual(profileImportCalls, [['save', input], ['save', input], ['save', input]]);
});

test('rejects foreign windows, navigated frames, and subframes before calling the application', async () => {
  const { handlers, calls, conversationCalls, workflowCalls, policyCalls, guiThemeCalls, exportCalls, clipboardCalls, event } = setup();
  const untrustedEvents = [
    event('https://attacker.invalid/'),
    event('file:///app/other.html'),
    event('file:///app/src/electron/index.html', 99),
    event('file:///app/src/electron/index.html', 17, {}),
  ];

  for (const [channel, args] of [
    ['ataraxia:projects:list', []],
    ['ataraxia:projects:create', ['New']],
    ['ataraxia:projects:rename', ['Sample', 'Renamed']],
    ['ataraxia:projects:delete', ['Sample']],
    ['ataraxia:projects:get-settings', ['Sample']],
    ['ataraxia:quick-requests:get', ['Sample']],
    ['ataraxia:response-refinements:get', ['Sample']],
    ['ataraxia:response-refinements:set', ['Sample', []]],
    ['ataraxia:quick-requests:set', ['Sample', []]],
    ['ataraxia:quick-requests:preview-import', ['Sample', '[]']],
    ['ataraxia:quick-requests:get-variables', ['{{project}}']],
    ['ataraxia:quick-requests:expand', ['x', {}, {}]],
    ['ataraxia:sessions:list', ['Sample']],
    ['ataraxia:sessions:search', ['hello']],
    ['ataraxia:sessions:create', ['Sample', 'New session']],
    ['ataraxia:sessions:branch', ['Sample', 'session-a', 2]],
    ['ataraxia:conversation:get', ['Sample', 'session-a']],
    ['ataraxia:conversation:can-continue-reporter', ['Sample', 'session-a']],
    ['ataraxia:conversation:export-to-clipboard', ['Sample', 'session-a', 'json']],
    ['ataraxia:conversation:copy-code-blocks', ['```js\nalert(1)\n```']],
    ['ataraxia:conversation:add-request', ['Sample', 'session-a', 'Help']],
    ['ataraxia:conversation:run-workflow', ['Sample', 'session-a', 'Help']],
    ['ataraxia:sessions:get-command-approvals', ['Sample', 'session-a']],
    ['ataraxia:sessions:update-command-approvals', ['Sample', 'session-a', ['git_status']]],
    ['ataraxia:models:get-settings', []],
    ['ataraxia:models:update-settings', [{ thinking_enabled: false }]],
    ['ataraxia:models:create-profile', [{ name: 'new' }]],
    ['ataraxia:models:update-profile', [{ id: 'local' }]],
    ['ataraxia:models:delete-profile', ['local']],
    ['ataraxia:models:test-connection', ['local']],
    ['ataraxia:gui-theme:get', []],
    ['ataraxia:gui-theme:set', ['dark']],
    ['ataraxia:gui-display:get', []],
    ['ataraxia:gui-display:set', [{ fontScalePercent: 100, conversationWidthPercent: 100, reduceMotion: false, autoScroll: true }]],
    ['ataraxia:commands:get-policy', []],
    ['ataraxia:commands:update-policy', [[]]],
  ]) {
    for (const untrusted of untrustedEvents) {
      await assert.rejects(handlers.get(channel)(untrusted, ...args), { code: 'IPC_UNTRUSTED_SENDER' });
    }
  }
  assert.deepEqual(calls, []);
  assert.deepEqual(conversationCalls, []);
  assert.deepEqual(workflowCalls, []);
  assert.deepEqual(policyCalls, []);
  assert.deepEqual(guiThemeCalls, []);
  assert.deepEqual(exportCalls, []);
  assert.deepEqual(clipboardCalls, []);
});

test('exports the specified session to the main-process clipboard only after trusted IPC', async () => {
  const { handlers, exportCalls, clipboardCalls, event } = setup();
  assert.deepEqual(await handlers.get('ataraxia:conversation:export-to-clipboard')(event(), 'Research', 'session-other', 'markdown'), {
    status: 'copied', format: 'markdown',
  });
  assert.deepEqual(exportCalls, [['Research', 'session-other', 'markdown']]);
  assert.deepEqual(clipboardCalls, ['exported:markdown']);
});

test('状態コピーは信頼済み送信元と有効な表示文面だけを許可する', async () => {
  const { handlers, clipboardCalls, event } = setup();
  const copy = handlers.get('ataraxia:ui:copy-status');
  assert.equal(typeof copy, 'function');
  await assert.rejects(copy(event('https://example.invalid/'), '保存しました。'));
  for (const value of ['', null, 'x'.repeat(4097)]) await assert.rejects(copy(event(), value));
  assert.deepEqual(clipboardCalls, []);
  assert.deepEqual(await copy(event(), '保存しました。'), { status: 'copied' });
  assert.deepEqual(clipboardCalls, ['保存しました。']);
});

test('copies bounded complete code blocks through trusted Main-process clipboard IPC only', async () => {
  const { handlers, clipboardCalls, event } = setup();
  assert.deepEqual(await handlers.get('ataraxia:conversation:copy-code-blocks')(event(), 'before\n```js\nconst value = 1;\n```\nafter'), {
    status: 'copied', block_count: 1,
  });
  assert.deepEqual(clipboardCalls, ['const value = 1;']);
  await assert.rejects(handlers.get('ataraxia:conversation:copy-code-blocks')(event('https://attacker.invalid/'), '```\nx\n```'),
    { code: 'IPC_UNTRUSTED_SENDER' });
  assert.deepEqual(await handlers.get('ataraxia:conversation:copy-code-blocks')(event(), 'no code here'), {
    status: 'no-code', block_count: 0,
  });
  assert.deepEqual(clipboardCalls, ['const value = 1;']);
});

test('saves the specified session through trusted IPC', async () => {
  const { handlers, exportCalls, event } = setup();
  assert.deepEqual(await handlers.get('ataraxia:conversation:save-to-file')(event(), 'Research', 'session-other', 'json'), { status: 'cancelled' });
  assert.deepEqual(exportCalls, [['save', 'Research', 'session-other', 'json']]);
});

test('imports the selected file through trusted IPC into the requested project', async () => {
  const { handlers, importCalls, event } = setup();
  assert.deepEqual(await handlers.get('ataraxia:conversation:import')(event(), 'Research'), { status: 'imported' });
  assert.deepEqual(importCalls, [['Research', '{"artifact_type":"conversation","entries":[]}', 'json', '']]);
});

test('retains multi-conversation input in Main until one trusted choice completes or cancels', async () => {
  const { handlers, importCalls, event, setImportFile } = setup();
  setImportFile({ content: 'multiple', format: 'json' });
  const prepared = await handlers.get('ataraxia:conversation:import')(event(), 'Research');
  assert.equal(prepared.status, 'selection-required');
  assert.deepEqual(prepared.choices.map((choice) => choice.id), ['one', 'two']);
  await assert.rejects(handlers.get('ataraxia:conversation:complete-import')(event(), prepared.importToken, 'other'),
    { code: 'CONVERSATION_IMPORT_SELECTION_INVALID' });
  assert.deepEqual(await handlers.get('ataraxia:conversation:complete-import')(event(), prepared.importToken, 'two'), { status: 'imported' });
  assert.deepEqual(importCalls, [['Research', 'multiple', 'json', 'two']]);
  const cancelled = await handlers.get('ataraxia:conversation:import')(event(), 'Research');
  await handlers.get('ataraxia:conversation:cancel-import')(event(), cancelled.importToken);
  await assert.rejects(handlers.get('ataraxia:conversation:complete-import')(event(), cancelled.importToken, 'one'),
    { code: 'CONVERSATION_IMPORT_SELECTION_INVALID' });
});

test('removes the fixed IPC handlers when the composition is disposed', () => {
  const { handlers, dispose } = setup();
  dispose();
  assert.equal(handlers.size, 0);
});

test('SillyTavern prompt presetは信頼済みIPCでscope別にpreviewし、明示保存まで変更しない', async () => {
  const { handlers, event, promptComponentImportCalls } = setup();
  const editInput = { scope: 'session', target: { projectName: 'Research', sessionId: 'session-a' } };
  assert.deepEqual(await handlers.get('ataraxia:prompt-components:prepare-edit')(event(), editInput), { components: [] });
  await assert.rejects(handlers.get('ataraxia:prompt-components:prepare-edit')(event('https://evil.test'), editInput),
    { code: 'IPC_UNTRUSTED_SENDER' });
  promptComponentImportCalls.length = 0;
  assert.deepEqual(await handlers.get('ataraxia:prompt-components:preview-import')(event(), 'session', {
    projectName: 'Research', sessionId: 'session-a',
  }), { status: 'preview', components: [] });
  assert.deepEqual(promptComponentImportCalls, [['preview', {
    scope: 'session', target: { projectName: 'Research', sessionId: 'session-a' }, content: '{"prompts":[]}',
  }]]);
  await assert.rejects(handlers.get('ataraxia:prompt-components:preview-import')(event('https://evil.test'), 'project', 'Research'),
    { code: 'IPC_UNTRUSTED_SENDER' });
  assert.deepEqual(await handlers.get('ataraxia:prompt-components:save-import')(event(), {
    scope: 'project', target: 'Research', catalogFingerprint: 'a'.repeat(64), components: [],
  }), { status: 'saved', component_count: 0 });
  assert.equal(promptComponentImportCalls[1][0], 'save');
});

test('Msty import IPCは信頼済みRendererからだけpreview/saveを受け付ける', async () => {
  const { handlers, event, mstyCalls } = setup();
  assert.deepEqual(await handlers.get('ataraxia:msty-prompts:preview-import')(event(), 'Research'), { status: 'preview' });
  await assert.rejects(handlers.get('ataraxia:msty-prompts:preview-import')(event('https://evil.test'), 'Research'),
    { code: 'IPC_UNTRUSTED_SENDER' });
  const input = { projectName: 'Research', fingerprint: 'b'.repeat(64), catalog: {} };
  assert.deepEqual(await handlers.get('ataraxia:msty-prompts:save-import')(event(), input), { status: 'saved' });
  assert.deepEqual(mstyCalls, [['preview', { projectName: 'Research' }], ['save', input]]);
});

test('知識メモの編集・取込IPCは信頼済みRendererに限定される', async () => {
  const { handlers, event, knowledgeNoteCalls } = setup();
  assert.deepEqual(await handlers.get('ataraxia:knowledge-notes:prepare-edit')(event(), 'Research'), { status: 'edit' });
  assert.deepEqual(await handlers.get('ataraxia:knowledge-notes:preview-import')(event(), 'Research'), { status: 'preview' });
  const input = { projectName: 'Research', fingerprint: 'c'.repeat(64), catalog: { notes: [] } };
  assert.deepEqual(await handlers.get('ataraxia:knowledge-notes:save-import')(event(), input), { status: 'saved' });
  await assert.rejects(handlers.get('ataraxia:knowledge-notes:save-import')(event('https://evil.test'), input), { code: 'IPC_UNTRUSTED_SENDER' });
  assert.deepEqual(knowledgeNoteCalls, [['edit', { projectName: 'Research' }], ['preview', { projectName: 'Research' }], ['save', input]]);
});

test('prompt version IPC is scoped to the trusted renderer and exposes history operations', async () => {
  const { handlers, event, promptVersionCalls } = setup();
  const input = { scope: 'session', projectName: 'Research', sessionId: 'session-a', name: 'Before' };
  assert.deepEqual(await handlers.get('ataraxia:prompt-versions:list')(event(), input), []);
  assert.deepEqual(await handlers.get('ataraxia:prompt-versions:save')(event(), input), { name: 'Before' });
  assert.deepEqual(await handlers.get('ataraxia:prompt-versions:import')(event(), input), { name: 'Before' });
  assert.deepEqual(await handlers.get('ataraxia:prompt-versions:restore')(event(), input), { name: 'Before' });
  await assert.rejects(handlers.get('ataraxia:prompt-versions:save')(event('https://evil.test'), input), { code: 'IPC_UNTRUSTED_SENDER' });
  await assert.rejects(handlers.get('ataraxia:prompt-versions:import')(event('https://evil.test'), input), { code: 'IPC_UNTRUSTED_SENDER' });
  assert.deepEqual(promptVersionCalls, [['list', input], ['save', input], ['import', input], ['restore', input]]);
});

test('個人メモリIPCは信頼済みRendererにだけ検索・保存・挿入書式を公開する', async () => {
  const { handlers, event, personalMemoryCalls } = setup();
  assert.deepEqual(await handlers.get('ataraxia:personal-memories:preview')(event()), { fingerprint: 'x' });
  const filters = { query: 'evidence', path: 'work', type: 'context' };
  assert.deepEqual(await handlers.get('ataraxia:personal-memories:search')(event(), filters), { status: 'empty', entries: [] });
  assert.equal(await handlers.get('ataraxia:personal-memories:format-insertion')(event(), 'memory-1'), null);
  const input = { fingerprint: 'a'.repeat(64), json: '{"schema_version":1,"entries":[]}' };
  assert.deepEqual(await handlers.get('ataraxia:personal-memories:save')(event(), input), { status: 'saved' });
  await assert.rejects(handlers.get('ataraxia:personal-memories:save')(event('https://evil.test'), input),
    { code: 'IPC_UNTRUSTED_SENDER' });
  assert.deepEqual(personalMemoryCalls, [['preview'], ['search', filters], ['format', 'memory-1'], ['save', input]]);
});

test('プロジェクト名変更は移動元と移動先の排他が取れない場合に実行しない', async () => {
  for (const busyName of ['Sample', 'Renamed']) {
    const { handlers, event, calls, conversationWorkflowApplication } = setup();
    const quiesced = [];
    conversationWorkflowApplication.withProjectQuiesced = async (name, operation) => {
      quiesced.push(name);
      if (name === busyName) throw Object.assign(new Error('busy'), { code: 'PROJECT_BUSY' });
      return operation();
    };
    await assert.rejects(handlers.get('ataraxia:projects:rename')(event(), 'Sample', 'Renamed'), { code: 'PROJECT_BUSY' });
    assert.deepEqual(quiesced, busyName === 'Sample' ? ['Sample'] : ['Sample', 'Renamed']);
    assert.deepEqual(calls, []);
  }
});

test('確認回答は信頼済みIPCから再開として渡す', async () => {
  const { handlers, event, workflowCalls } = setup();
  const response = { request_id: 'q-1', answers: [{ id: 'target', value: '合成対象' }] };
  await handlers.get('ataraxia:conversation:run-workflow')(event(), 'Sample', 'session-a', '依頼',
    undefined, undefined, false, false, undefined, undefined, undefined, undefined, response);
  assert.deepEqual(workflowCalls.at(-1), { projectName: 'Sample', sessionId: 'session-a', request: '依頼',
    resume: true, clarificationResponse: response });
});
