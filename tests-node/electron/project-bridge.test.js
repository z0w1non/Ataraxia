import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

test('preload bridge exposes only typed project, session, conversation, profile, and workflow operations', async () => {
  const calls = [];
  const sent = [];
  const listeners = new Map();
  let exposedName;
  let bridge;
  const preloadSource = await readFile(new URL('../../src/electron/preload.cjs', import.meta.url), 'utf8');
  runInNewContext(preloadSource, {
    process: { argv: [] },
    require(name) {
      assert.equal(name, 'electron');
      return {
        contextBridge: { exposeInMainWorld(nameToExpose, api) { exposedName = nameToExpose; bridge = api; } },
        ipcRenderer: {
          invoke(...args) {
            calls.push(args);
            if (args[0] === 'ataraxia:projects:rename') {
              return Promise.resolve({ previousName: args[1], name: args[2] });
            }
            return Promise.resolve(args[1] ?? []);
          },
          on(name, listener) { listeners.set(name, listener); },
          removeListener(name, listener) { if (listeners.get(name) === listener) listeners.delete(name); },
          send(...args) { sent.push(args); },
        },
      };
    },
    Object,
  });

  assert.equal(exposedName, 'ataraxia');
  const progress = [];
  const unsubscribeProgress = bridge.conversation.onWorkflowProgress((event) => progress.push(event));
  listeners.get('ataraxia:conversation:workflow-progress')({}, { operationId: 'operation', status: 'running' });
  assert.deepEqual(progress, [{ operationId: 'operation', status: 'running' }]);
  unsubscribeProgress();
  assert.equal(listeners.has('ataraxia:conversation:workflow-progress'), false);
  assert.deepEqual(await bridge.projects.list(), []);
  assert.deepEqual(await bridge.projects.create('Research'), 'Research');
  assert.deepEqual(await bridge.projects.rename('Research', 'Renamed'), {
    previousName: 'Research', name: 'Renamed',
  });
  assert.equal(await bridge.projects.delete('Research'), 'Research');
  assert.deepEqual(await bridge.projects.getSettings('Research'), 'Research');
  assert.deepEqual(await bridge.sessions.list('Research'), 'Research');
  await bridge.sessions.getSummary('Research', 'session-a');
  await bridge.sessions.saveSummary('Research', 'session-a', 'handover');
  await bridge.sessions.generateSummary('operation', 'Research', 'session-a');
  await bridge.sessions.cancelSummary('operation');
  await bridge.sessions.restorePreviousSummary('Research', 'session-a');
  assert.deepEqual(await bridge.sessions.search('term OR other'), 'term OR other');
  assert.deepEqual(await bridge.sessions.recent(), []);
  assert.deepEqual(await bridge.sessions.getBranchNavigation('Research', 'session-a'), 'Research');
  assert.deepEqual(await bridge.sessions.create('Research', 'New session'), 'Research');
  assert.deepEqual(await bridge.sessions.rename('Research', 'session-a', 'Renamed'), 'Research');
  assert.deepEqual(await bridge.sessions.delete('Research', 'session-a'), 'Research');
  assert.deepEqual(await bridge.sessions.branch('Research', 'session-a', 2), 'Research');
  assert.deepEqual(await bridge.sessions.setTags('Research', 'session-a', ['one']), 'Research');
  assert.deepEqual(await bridge.sessions.setStatus('Research', 'session-a', 'done'), 'Research');
  assert.deepEqual(await bridge.sessions.setPriority('Research', 'session-a', 'urgent'), 'Research');
  assert.deepEqual(await bridge.sessions.setPinned('Research', 'session-a', true), 'Research');
  assert.deepEqual(await bridge.sessions.setArchived('Research', 'session-a', true), 'Research');
  assert.deepEqual(await bridge.sessions.setUnread('Research', 'session-a', true), 'Research');
  await bridge.sessions.restoreClassification('Research', 'session-a', { field: 'unread', previous: false, expected: true });
  assert.deepEqual(await bridge.sessions.listCheckpoints('Research', 'session-a'), 'Research');
  assert.deepEqual(await bridge.sessions.createCheckpoint('Research', 'session-a', 'Before release'), 'Research');
  assert.deepEqual(await bridge.sessions.restoreCheckpoint('Research', 'session-a', 'Before release'), 'Research');
  assert.deepEqual(await bridge.sessions.deleteCheckpoint('Research', 'session-a', 'Before release'), 'Research');
  assert.deepEqual(await bridge.sessions.getSnapshotStorage('Research', 'session-a'), 'Research');
  assert.deepEqual(await bridge.sessions.cleanupSnapshotOrphans('Research', 'session-a', 2, 128), 'Research');
  assert.deepEqual(await bridge.sessions.getCommandApprovals('Research', 'session-a'), 'Research');
  assert.deepEqual(await bridge.sessions.updateCommandApprovals('Research', 'session-a', ['git_status']), 'Research');
  assert.deepEqual(await bridge.conversation.get('Research', 'session-a'), 'Research');
  assert.deepEqual(await bridge.conversation.countBodyTokens({ text: 'body', sourceKind: 'user_query' }),
    { text: 'body', sourceKind: 'user_query' });
  assert.deepEqual(await bridge.conversation.searchRelated('operation', 'Research', 'session-a', 'checkpoint'), 'operation');
  assert.deepEqual(await bridge.conversation.cancelRelatedSearch('operation'), 'operation');
  assert.deepEqual(await bridge.conversation.canContinueReporter('Research', 'session-a'), 'Research');
  assert.deepEqual(await bridge.conversation.exportToClipboard('Research', 'session-a', 'json'), 'Research');
  assert.deepEqual(await bridge.conversation.copyCodeBlocks('```ts\nconst x = 1;\n```'), '```ts\nconst x = 1;\n```');
  assert.deepEqual(await bridge.conversation.saveToFile('Research', 'session-a', 'json'), 'Research');
  assert.deepEqual(await bridge.conversation.importIntoProject('Research'), 'Research');
  assert.deepEqual(await bridge.conversation.completeImport('token', 'choice'), 'token');
  assert.deepEqual(await bridge.conversation.cancelImport('token'), 'token');
  assert.deepEqual(await bridge.conversation.addRequest('Research', 'session-a', 'Help'), 'Research');
  assert.deepEqual(await bridge.conversation.setCandidateFavorite('Research', 'session-a', 'request', 'candidate', true), 'Research');
  assert.deepEqual(await bridge.conversation.setEntryVisibility('Research', 'session-a', 0, 'user_query', 'Help', false), 'Research');
  assert.deepEqual(await bridge.conversation.setUserQuery('Research', 'session-a', 0, 'Help', 'Edited help'), 'Research');
  assert.deepEqual(await bridge.conversation.selectCandidate('Research', 'session-a', 2, 'request', 'candidate'), 'Research');
  assert.deepEqual(await bridge.conversation.listWorkspaceArtifacts('Research', 'session-a', 2, 'candidate'), 'Research');
  assert.equal(await bridge.conversation.accessWorkspaceArtifact('Research', 'session-a', 2, 'candidate', 'result.md', 'reveal'), 'Research');
  assert.deepEqual(await bridge.conversation.readWorkspaceArtifact('Research', 'session-a', 2, 'candidate', 'result.md'), 'Research');
  assert.deepEqual(await bridge.conversation.compareModels('operation', { projectName: 'Research' }), 'operation');
  assert.deepEqual(await bridge.conversation.cancelModelComparison('operation'), 'operation');
  assert.deepEqual(await bridge.conversation.translateMessage('operation', 'Hello', 'Japanese'), 'operation');
  assert.deepEqual(await bridge.conversation.cancelTranslation('operation'), 'operation');
  assert.deepEqual(await bridge.workspaceReferences.pick('Research', 'session-a'), 'Research');
  assert.deepEqual(await bridge.temporaryChat.turn('operation', { schema_version: 1, messages: [] }, 'Hello'), 'operation');
  assert.deepEqual(await bridge.temporaryChat.cancel('operation'), 'operation');
  const referencePaths = ['docs/brief.md'];
  const referenceHashes = { 'docs/brief.md': 'a'.repeat(64) };
  const mediaPaths = ['images/cover.png'];
  assert.deepEqual(await bridge.conversation.runWorkflow('Research', 'session-a', 'Help', referencePaths, referenceHashes), 'Research');
  await bridge.conversation.runWorkflow('Research', 'session-a', 'Inspect', undefined, undefined, false, true);
  await bridge.conversation.runWorkflow('Research', 'session-a', 'Inspect media', undefined, undefined, false, false, mediaPaths);
  const regeneration = { entryIndex: 2, requestId: 'request-id', expectedBody: 'Latest query' };
  await bridge.conversation.runWorkflow('Research', 'session-a', 'Latest query', undefined, undefined, false, false, undefined, regeneration);
  const workflowOperationId = '11111111-1111-4111-8111-111111111111';
  await bridge.conversation.runWorkflow('Research', 'session-a', 'Stop test', undefined, undefined, false, false, undefined, undefined, workflowOperationId);
  await bridge.conversation.stopWorkflow(workflowOperationId);
  const refinementInput = { projectName: 'Research', sessionId: 'session-a', requestId: 'request' };
  assert.deepEqual(await bridge.conversation.previewRefinement(refinementInput), refinementInput);
  assert.deepEqual(await bridge.conversation.acceptRefinement({ preview_id: 'preview' }, 'Edited'), { preview_id: 'preview' });
  assert.deepEqual(await bridge.conversation.cancelRefinement({ preview_id: 'preview' }), { preview_id: 'preview' });
  assert.deepEqual(await bridge.commands.getPolicy(), []);
  assert.deepEqual(await bridge.commands.updatePolicy([]), []);
  assert.deepEqual(await bridge.models.getSettings(), []);
  assert.deepEqual(await bridge.models.updateSettings({ thinking_enabled: false }), { thinking_enabled: false });
  assert.deepEqual(await bridge.mcpServers.list(), []);
  assert.deepEqual(await bridge.mcpServers.update([]), []);
  await bridge.mcpServers.setCredential('http-server', 'synthetic');
  await bridge.mcpServers.getCredentialStatus('http-server');
  await bridge.mcpServers.deleteCredential('http-server');
  await bridge.mcpServers.beginOAuth('http-server', 'public-client', ['read']);
  await bridge.mcpServers.completeOAuth('oauth-operation');
  await bridge.mcpServers.cancelOAuth('oauth-operation');
  await bridge.mcpServers.getOAuthStatus('http-server');
  await bridge.mcpServers.disconnectOAuth('http-server');
  assert.deepEqual(await bridge.mcpServers.discoverTools('tools'), 'tools');
  assert.deepEqual(await bridge.mcpServers.discoverResources('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'tools'), 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
  assert.deepEqual(await bridge.mcpServers.readResource('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'tools', { uri: 'ataraxia://guide' }), 'cccccccc-cccc-4ccc-8ccc-cccccccccccc');
  assert.deepEqual(await bridge.mcpServers.discoverPrompts('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'tools'), 'dddddddd-dddd-4ddd-8ddd-dddddddddddd');
  assert.deepEqual(await bridge.mcpServers.getPrompt('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'tools', 'draft', {}), 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee');
  assert.deepEqual(await bridge.mcpServers.callTool('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'tools', 'echo', { text: 'x' }), 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  assert.equal(await bridge.mcpServers.cancelToolCall('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  await bridge.openApi.listServers(); await bridge.openApi.updateServers([]); await bridge.openApi.discover('api');
  await bridge.openApi.run('api', 'read', {}); await bridge.openApi.setCredential('api', 'bearer', 'secret');
  await bridge.openApi.getCredentialStatus('api', 'bearer'); await bridge.openApi.deleteCredential('api', 'bearer');
  await bridge.webResearch.getSettings(); await bridge.webResearch.updateSettings({ enabled: true, endpoint: 'https://search.example.test', maximum_results: 5 });
  await bridge.webResearch.search('query'); await bridge.webResearch.readPage('https://news.example.test/');
  await bridge.models.selectKoboldCppBuild('auto');
  await bridge.models.installKoboldCpp('nocuda');
  await bridge.models.startKoboldCpp();
  await bridge.models.stopKoboldCpp();
  await bridge.models.getKoboldCppStatus();
  let processStatus;
  const unsubscribeProcessStatus = bridge.models.onKoboldCppStatusChanged((status) => { processStatus = status; });
  listeners.get('ataraxia:models:koboldcpp-status-changed')({}, { state: 'stopped' });
  assert.deepEqual(processStatus, { state: 'stopped' });
  unsubscribeProcessStatus();
  assert.equal(listeners.has('ataraxia:models:koboldcpp-status-changed'), false);
  await bridge.diagnostics.openLogDirectory();
  await bridge.diagnostics.getMediaCapacity();
  assert.deepEqual(calls.at(-1), ['ataraxia:diagnostics:media-capacity']);
  await bridge.diagnostics.getSessionMediaCapacity('Project', 'session-test');
  assert.equal(calls.at(-1)[0], 'ataraxia:diagnostics:media-capacity');
  assert.equal(calls.at(-1)[1].projectName, 'Project');
  assert.equal(calls.at(-1)[1].sessionId, 'session-test');
  await bridge.models.addKoboldCppModelDirectory('transcription');
  await bridge.models.removeKoboldCppModelDirectory('embedding', 'C:\\models');
  await bridge.models.listKoboldCppModelFiles('main');
  await bridge.models.selectInstalledKoboldCppModelFile('main', 'C:\\models\\model.gguf');
  await bridge.media.pickAttachments('Research', 'session-a');
  await bridge.media.previewAttachment('Research', 'session-a', 'entry-a', 0);
  await bridge.media.processAttachment('image', { path: 'images/sample.png' });
  await bridge.media.pickWorkspaceFile('Research', 'session-a', 'image');
  await bridge.media.captionImage({ path: 'images/sample.png' }, 'describe');
  await bridge.media.transcribeAudio({ path: 'audio/sample.wav' }, 'ja');
  assert.deepEqual(await bridge.models.createProfile({ name: 'new' }), { name: 'new' });
  assert.deepEqual(await bridge.models.updateProfile({ id: 'local' }), { id: 'local' });
  assert.equal(await bridge.models.deleteProfile('local'), 'local');
  assert.equal(await bridge.models.testConnection('local'), 'local');
  await bridge.models.getParameterPresets();
  await bridge.models.getSessionParameterPreset('Research', 'session-a');
  await bridge.models.setSessionParameterPreset('Research', 'session-a', 'preset-a');
  await bridge.models.selectParameterPreset('builtin:test');
  await bridge.models.createParameterPreset('Personal', { temperature: 0.5 });
  await bridge.models.saveParameterPreset('personal', { temperature: 0.6 });
  await bridge.models.renameParameterPreset('personal', 'Renamed');
  await bridge.models.deleteParameterPreset('personal');
  await bridge.models.previewParameterPresetImport();
  await bridge.models.previewLibraryPresetImport([{ id: 'personal' }]);
  assert.deepEqual(calls.at(-1), ['ataraxia:models:preview-library-preset-import', [{ id: 'personal' }]]);
  await bridge.models.saveParameterPresetImport('review', []);
  await bridge.models.cancelParameterPresetImport('review');
  assert.deepEqual(await bridge.ui.getLocale(), []);
  assert.equal(await bridge.ui.copyStatus('保存しました。'), '保存しました。');
  assert.deepEqual(await bridge.guiTheme.get(), []);
  assert.equal(await bridge.guiTheme.set('dark'), 'dark');
  assert.deepEqual(await bridge.guiTheme.getDisplaySettings(), []);
  assert.deepEqual(await bridge.guiTheme.setDisplaySettings({ fontScalePercent: 100 }), { fontScalePercent: 100 });
  assert.equal(await bridge.promptAutocomplete.suggest('operation', 'draft'), 'operation');
  assert.equal(await bridge.promptAutocomplete.cancel('operation'), 'operation');
  assert.equal(await bridge.followUpSuggestions.suggest('operation', 'Research', 'session-a', 0, 'request', 'candidate'), 'operation');
  assert.equal(await bridge.followUpSuggestions.cancel('operation'), 'operation');
  let themeUpdate;
  const stopThemeListener = bridge.guiTheme.onSystemChanged((theme) => { themeUpdate = theme; });
  listeners.get('ataraxia:gui-theme:system-changed')({}, { resolved: 'dark' });
  assert.deepEqual(themeUpdate, { resolved: 'dark' });
  stopThemeListener();
  assert.deepEqual([...listeners.keys()], ['ataraxia:conversation-media:changed']);
  let mediaChanges = 0;
  const stopMediaListener = bridge.conversationMedia.onChanged(() => { mediaChanges += 1; });
  listeners.get('ataraxia:conversation-media:changed')();
  stopMediaListener();
  listeners.get('ataraxia:conversation-media:changed')();
  assert.equal(mediaChanges, 1);
  assert.deepEqual(await bridge.quickRequests.get('Research'), 'Research');
  assert.deepEqual(await bridge.quickRequests.set('Research', []), 'Research');
  assert.deepEqual(await bridge.quickRequests.previewImport('Research', '[]'), 'Research');
  assert.deepEqual(await bridge.quickRequests.getVariables('{{project}}'), '{{project}}');
  assert.deepEqual(await bridge.quickRequests.expand('x', {}, {}), 'x');
  assert.deepEqual(await bridge.promptComponents.previewImport('project', 'Research'), 'project');
  const promptEdit = { scope: 'project', target: 'Research' };
  assert.deepEqual(await bridge.promptComponents.prepareEdit(promptEdit), promptEdit);
  const promptSave = { scope: 'project', target: 'Research', catalogFingerprint: 'a'.repeat(64), components: [] };
  assert.deepEqual(await bridge.promptComponents.saveImport(promptSave), promptSave);
  const versionInput = { scope: 'project', projectName: 'Research', name: 'Before' };
  assert.deepEqual(await bridge.promptVersions.list(versionInput), versionInput);
  assert.deepEqual(await bridge.promptVersions.save(versionInput), versionInput);
  assert.deepEqual(await bridge.promptVersions.importVersion(versionInput), versionInput);
  assert.deepEqual(await bridge.promptVersions.restore(versionInput), versionInput);
  assert.deepEqual(await bridge.mstyPrompts.previewImport('Research'), 'Research');
  const mstySave = { projectName: 'Research', fingerprint: 'a'.repeat(64), catalog: {} };
  assert.deepEqual(await bridge.mstyPrompts.saveImport(mstySave), mstySave);
  assert.deepEqual(await bridge.knowledgeNotes.prepareEdit('Research'), 'Research');
  assert.deepEqual(await bridge.knowledgeNotes.previewImport('Research'), 'Research');
  const knowledgeNoteSave = { projectName: 'Research', fingerprint: 'd'.repeat(64), catalog: { notes: [] } };
  assert.deepEqual(await bridge.knowledgeNotes.saveImport(knowledgeNoteSave), knowledgeNoteSave);
  assert.deepEqual(await bridge.personalMemories.preview(), []);
  const memorySave = { fingerprint: 'c'.repeat(64), json: '{"schema_version":1,"entries":[]}' };
  assert.deepEqual(await bridge.personalMemories.save(memorySave), memorySave);
  assert.deepEqual(await bridge.personalMemories.search({ query: 'term' }), { query: 'term' });
  assert.equal(await bridge.personalMemories.formatInsertion('memory-1'), 'memory-1');
  assert.deepEqual(await bridge.agentProfiles.list(), []);
  assert.deepEqual(await bridge.agentProfiles.previewSillyTavernImport(), []);
  assert.deepEqual(await bridge.agentProfiles.previewOpenWebUiSkillsImport(), []);
  const profileImport = { fingerprint: 'a'.repeat(64), candidateProfiles: [], reviewedProfiles: [] };
  assert.deepEqual(await bridge.agentProfiles.saveImport(profileImport), profileImport);
  assert.deepEqual(await bridge.agentProfiles.preview(), []);
  assert.deepEqual(await bridge.agentProfiles.getSessionSelection('Research', 'session-a'), 'Research');
  assert.equal(await bridge.agentProfiles.setDefault('writer'), 'writer');
  assert.equal(await bridge.agentProfiles.setSession('Research', 'session-a', 'writer'), 'Research');
  assert.equal(await bridge.agentProfiles.setProject('Research', 'writer'), 'Research');
  assert.equal(await bridge.agentProfiles.resolve('Research', 'session-a'), 'Research');
  assert.deepEqual(calls, [
    ['ataraxia:projects:list'],
    ['ataraxia:projects:create', 'Research'],
    ['ataraxia:projects:rename', 'Research', 'Renamed'],
    ['ataraxia:projects:delete', 'Research'],
    ['ataraxia:projects:get-settings', 'Research'],
    ['ataraxia:sessions:list', 'Research'],
    ['ataraxia:sessions:summary:get', 'Research', 'session-a'],
    ['ataraxia:sessions:summary:save', 'Research', 'session-a', 'handover'],
    ['ataraxia:sessions:summary:generate', 'operation', 'Research', 'session-a'],
    ['ataraxia:sessions:summary:cancel', 'operation'],
    ['ataraxia:sessions:summary:restore-previous', 'Research', 'session-a'],
    ['ataraxia:sessions:search', 'term OR other'],
    ['ataraxia:sessions:recent'],
    ['ataraxia:sessions:branch-navigation', 'Research', 'session-a'],
    ['ataraxia:sessions:create', 'Research', 'New session'],
    ['ataraxia:sessions:rename', 'Research', 'session-a', 'Renamed'],
    ['ataraxia:sessions:delete', 'Research', 'session-a'],
    ['ataraxia:sessions:branch', 'Research', 'session-a', 2],
    ['ataraxia:sessions:set-tags', 'Research', 'session-a', ['one']],
    ['ataraxia:sessions:set-status', 'Research', 'session-a', 'done'],
    ['ataraxia:sessions:set-priority', 'Research', 'session-a', 'urgent'],
    ['ataraxia:sessions:set-pinned', 'Research', 'session-a', true],
    ['ataraxia:sessions:set-archived', 'Research', 'session-a', true],
    ['ataraxia:sessions:set-unread', 'Research', 'session-a', true],
    ['ataraxia:sessions:restore-classification', 'Research', 'session-a', { field: 'unread', previous: false, expected: true }],
    ['ataraxia:sessions:checkpoints:list', 'Research', 'session-a'],
    ['ataraxia:sessions:checkpoints:create', 'Research', 'session-a', 'Before release'],
    ['ataraxia:sessions:checkpoints:restore', 'Research', 'session-a', 'Before release'],
    ['ataraxia:sessions:checkpoints:delete', 'Research', 'session-a', 'Before release'],
    ['ataraxia:sessions:snapshots:storage', 'Research', 'session-a'],
    ['ataraxia:sessions:snapshots:cleanup-orphans', 'Research', 'session-a', 2, 128],
    ['ataraxia:sessions:get-command-approvals', 'Research', 'session-a'],
    ['ataraxia:sessions:update-command-approvals', 'Research', 'session-a', ['git_status']],
    ['ataraxia:conversation:get', 'Research', 'session-a'],
    ['ataraxia:conversation:count-body-tokens', { text: 'body', sourceKind: 'user_query' }],
    ['ataraxia:conversation:search-related', 'operation', 'Research', 'session-a', 'checkpoint'],
    ['ataraxia:conversation:cancel-search-related', 'operation'],
    ['ataraxia:conversation:can-continue-reporter', 'Research', 'session-a'],
    ['ataraxia:conversation:export-to-clipboard', 'Research', 'session-a', 'json'],
    ['ataraxia:conversation:copy-code-blocks', '```ts\nconst x = 1;\n```'],
    ['ataraxia:conversation:save-to-file', 'Research', 'session-a', 'json'],
    ['ataraxia:conversation:import', 'Research'],
    ['ataraxia:conversation:complete-import', 'token', 'choice'],
    ['ataraxia:conversation:cancel-import', 'token'],
    ['ataraxia:conversation:add-request', 'Research', 'session-a', 'Help'],
    ['ataraxia:conversation:set-candidate-favorite', 'Research', 'session-a', 'request', 'candidate', true],
    ['ataraxia:conversation:set-entry-visibility', 'Research', 'session-a', 0, 'user_query', 'Help', false],
    ['ataraxia:conversation:set-user-query', 'Research', 'session-a', 0, 'Help', 'Edited help'],
    ['ataraxia:conversation:select-candidate', 'Research', 'session-a', 2, 'request', 'candidate'],
    ['ataraxia:conversation:workspace-artifacts', 'Research', 'session-a', 2, 'candidate'],
    ['ataraxia:conversation:access-workspace-artifact', 'Research', 'session-a', 2, 'candidate', 'result.md', 'reveal'],
    ['ataraxia:conversation:read-workspace-artifact', 'Research', 'session-a', 2, 'candidate', 'result.md'],
    ['ataraxia:conversation:compare-models', 'operation', { projectName: 'Research' }],
    ['ataraxia:conversation:cancel-model-comparison', 'operation'],
    ['ataraxia:conversation:translate-message', 'operation', 'Hello', 'Japanese'],
    ['ataraxia:conversation:cancel-translation', 'operation'],
    ['ataraxia:workspace-references:pick', 'Research', 'session-a'],
    ['ataraxia:temporary-chat:turn', 'operation', { schema_version: 1, messages: [] }, 'Hello'],
    ['ataraxia:temporary-chat:cancel', 'operation'],
    ['ataraxia:conversation:run-workflow', 'Research', 'session-a', 'Help', referencePaths, referenceHashes],
    ['ataraxia:conversation:run-workflow', 'Research', 'session-a', 'Inspect', undefined, undefined, false, true],
    ['ataraxia:conversation:run-workflow', 'Research', 'session-a', 'Inspect media', undefined, undefined, false, false, mediaPaths],
    ['ataraxia:conversation:run-workflow', 'Research', 'session-a', 'Latest query', undefined, undefined, false, false, undefined, regeneration],
    ['ataraxia:conversation:run-workflow', 'Research', 'session-a', 'Stop test', undefined, undefined, false, false, undefined, undefined, workflowOperationId],
    ['ataraxia:conversation:stop-workflow', workflowOperationId],
    ['ataraxia:conversation:refinement-preview', refinementInput],
    ['ataraxia:conversation:refinement-accept', { preview_id: 'preview' }, 'Edited'],
    ['ataraxia:conversation:refinement-cancel', { preview_id: 'preview' }],
    ['ataraxia:commands:get-policy'],
    ['ataraxia:commands:update-policy', []],
    ['ataraxia:models:get-settings'],
    ['ataraxia:models:update-settings', { thinking_enabled: false }],
    ['ataraxia:mcp:list-servers'],
    ['ataraxia:mcp:update-servers', []],
    ['ataraxia:mcp:set-credential', 'http-server', 'synthetic'],
    ['ataraxia:mcp:get-credential-status', 'http-server'],
    ['ataraxia:mcp:delete-credential', 'http-server'],
    ['ataraxia:mcp:oauth-begin', 'http-server', 'public-client', ['read']],
    ['ataraxia:mcp:oauth-complete', 'oauth-operation'],
    ['ataraxia:mcp:oauth-cancel', 'oauth-operation'],
    ['ataraxia:mcp:oauth-status', 'http-server'],
    ['ataraxia:mcp:oauth-disconnect', 'http-server'],
    ['ataraxia:mcp:discover-tools', 'tools'],
    ['ataraxia:mcp:discover-resources', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'tools'],
    ['ataraxia:mcp:read-resource', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'tools', { uri: 'ataraxia://guide' }],
    ['ataraxia:mcp:discover-prompts', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'tools'],
    ['ataraxia:mcp:get-prompt', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'tools', 'draft', {}],
    ['ataraxia:mcp:call-tool', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'tools', 'echo', { text: 'x' }],
    ['ataraxia:mcp:cancel-tool-call', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'],
    ['ataraxia:openapi:list-servers'],
    ['ataraxia:openapi:update-servers', []],
    ['ataraxia:openapi:discover-operations', 'api'],
    ['ataraxia:openapi:run-operation', 'api', 'read', {}],
    ['ataraxia:openapi:set-credential', 'api', 'bearer', 'secret'],
    ['ataraxia:openapi:get-credential-status', 'api', 'bearer'],
    ['ataraxia:openapi:delete-credential', 'api', 'bearer'],
    ['ataraxia:web:get-settings'],
    ['ataraxia:web:update-settings', { enabled: true, endpoint: 'https://search.example.test', maximum_results: 5 }],
    ['ataraxia:web:search', 'query'],
    ['ataraxia:web:read-page', 'https://news.example.test/'],
    ['ataraxia:models:select-koboldcpp-build', 'auto'],
    ['ataraxia:models:install-koboldcpp', 'nocuda'],
    ['ataraxia:models:start-koboldcpp'],
    ['ataraxia:models:stop-koboldcpp'],
    ['ataraxia:models:koboldcpp-status'],
    ['ataraxia:diagnostics:open-log-directory'],
    ['ataraxia:diagnostics:media-capacity'],
    ['ataraxia:diagnostics:media-capacity', calls.find(call => call[1]?.sessionId === 'session-test')?.[1]],
    ['ataraxia:models:add-koboldcpp-model-directory', 'transcription'],
    ['ataraxia:models:remove-koboldcpp-model-directory', 'embedding', 'C:\\models'],
    ['ataraxia:models:list-koboldcpp-model-files', 'main'],
    ['ataraxia:models:select-installed-koboldcpp-model-file', 'main', 'C:\\models\\model.gguf'],
    ['ataraxia:conversation:pick-attachments', 'Research', 'session-a'],
    ['ataraxia:conversation:media-preview', 'Research', 'session-a', 'entry-a', 0],
    ['ataraxia:media:process-attachment', 'image', { path: 'images/sample.png' }],
    ['ataraxia:media:pick-workspace-file', 'Research', 'session-a', 'image'],
    ['ataraxia:media:caption-image', { path: 'images/sample.png' }, 'describe'],
    ['ataraxia:media:transcribe-audio', { path: 'audio/sample.wav' }, 'ja'],
    ['ataraxia:models:create-profile', { name: 'new' }],
    ['ataraxia:models:update-profile', { id: 'local' }],
    ['ataraxia:models:delete-profile', 'local'],
    ['ataraxia:models:test-connection', 'local'],
    ['ataraxia:models:get-parameter-presets'],
    ['ataraxia:models:get-session-parameter-preset', 'Research', 'session-a'],
    ['ataraxia:models:set-session-parameter-preset', 'Research', 'session-a', 'preset-a'],
    ['ataraxia:models:select-parameter-preset', 'builtin:test'],
    ['ataraxia:models:create-parameter-preset', 'Personal', { temperature: 0.5 }],
    ['ataraxia:models:save-parameter-preset', 'personal', { temperature: 0.6 }],
    ['ataraxia:models:rename-parameter-preset', 'personal', 'Renamed'],
    ['ataraxia:models:delete-parameter-preset', 'personal'],
    ['ataraxia:models:preview-parameter-preset-import'],
    ['ataraxia:models:preview-library-preset-import', [{ id: 'personal' }]],
    ['ataraxia:models:save-parameter-preset-import', 'review', []],
    ['ataraxia:models:cancel-parameter-preset-import', 'review'],
    ['ataraxia:ui:get-locale'],
    ['ataraxia:ui:copy-status', '保存しました。'],
    ['ataraxia:gui-theme:get'],
    ['ataraxia:gui-theme:set', 'dark'],
    ['ataraxia:gui-display:get'],
    ['ataraxia:gui-display:set', { fontScalePercent: 100 }],
    ['ataraxia:conversation:suggest-prompt-autocomplete', 'operation', 'draft'],
    ['ataraxia:conversation:cancel-prompt-autocomplete', 'operation'],
    ['ataraxia:conversation:suggest-follow-ups', 'operation', 'Research', 'session-a', 0, 'request', 'candidate'],
    ['ataraxia:conversation:cancel-follow-ups', 'operation'],
    ['ataraxia:quick-requests:get', 'Research'],
    ['ataraxia:quick-requests:set', 'Research', []],
    ['ataraxia:quick-requests:preview-import', 'Research', '[]'],
    ['ataraxia:quick-requests:get-variables', '{{project}}'],
    ['ataraxia:quick-requests:expand', 'x', {}, {}],
    ['ataraxia:prompt-components:preview-import', 'project', 'Research'],
    ['ataraxia:prompt-components:prepare-edit', promptEdit],
    ['ataraxia:prompt-components:save-import', promptSave],
    ['ataraxia:prompt-versions:list', versionInput],
    ['ataraxia:prompt-versions:save', versionInput],
    ['ataraxia:prompt-versions:import', versionInput],
    ['ataraxia:prompt-versions:restore', versionInput],
    ['ataraxia:msty-prompts:preview-import', 'Research'],
    ['ataraxia:msty-prompts:save-import', mstySave],
    ['ataraxia:knowledge-notes:prepare-edit', 'Research'],
    ['ataraxia:knowledge-notes:preview-import', 'Research'],
    ['ataraxia:knowledge-notes:save-import', knowledgeNoteSave],
    ['ataraxia:personal-memories:preview'],
    ['ataraxia:personal-memories:save', memorySave],
    ['ataraxia:personal-memories:search', { query: 'term' }],
    ['ataraxia:personal-memories:format-insertion', 'memory-1'],
    ['ataraxia:agent-profiles:list'],
    ['ataraxia:agent-profiles:preview-sillytavern'],
    ['ataraxia:agent-profiles:preview-openwebui'],
    ['ataraxia:agent-profiles:save-import', profileImport],
    ['ataraxia:agent-profiles:preview'],
    ['ataraxia:agent-profiles:get-session-selection', 'Research', 'session-a'],
    ['ataraxia:agent-profiles:set-default', 'writer'],
    ['ataraxia:agent-profiles:set-session', 'Research', 'session-a', 'writer'],
    ['ataraxia:agent-profiles:set-project', 'Research', 'writer'],
    ['ataraxia:agent-profiles:resolve', 'Research', 'session-a'],
  ]);
  assert.equal(Object.keys(bridge).join(','), 'conversationMedia,lanWeb,agentMedia,videoGeneration,mixedMediaGoal,remoteMedia,mediaComposition,audioGallery,videoEdit,music,audioMix,speech,generatedImages,initialSetup,textModels,localModelImport,mediaModels,managedMediaAssets,acquisitionRecovery,agentPermissions,structuredState,roleplay,projects,sessions,conversation,workspaceReferences,temporarySession,temporaryChat,commands,models,mcpServers,openApi,webResearch,media,guiTheme,guiBackground,configuration,ui,diagnostics,promptAutocomplete,followUpSuggestions,responseRefinements,quickRequests,promptComponents,promptVersions,mstyPrompts,knowledgeNotes,personalMemories,ragSettings,agentProfiles,jsonRepair');
  assert.deepEqual(Object.keys(bridge.initialSetup), ['stageQueue', 'finishQueueJob', 'releaseQueue', 'revisions', 'installBackend', 'cancelBackend', 'standardMediaDirectories', 'listStoredModels', 'selectTextModel', 'inspect', 'quote', 'select']);
  await bridge.initialSetup.standardMediaDirectories();
  assert.deepEqual(calls.at(-1), ['ataraxia:initial-setup:standard-media-directories']);
  await bridge.initialSetup.listStoredModels();
  assert.deepEqual(calls.at(-1), ['ataraxia:initial-setup:stored-models']);
  await bridge.initialSetup.selectTextModel('synthetic.gguf');
  assert.deepEqual(calls.at(-1), ['ataraxia:initial-setup:select-text', 'synthetic.gguf']);
  await bridge.initialSetup.inspect('llama-cpp');
  assert.deepEqual(calls.at(-1), ['ataraxia:initial-setup:inspect', 'llama-cpp']);
  await bridge.initialSetup.quote('llama-cpp');
  assert.deepEqual(calls.at(-1), ['ataraxia:initial-setup:quote', 'llama-cpp']);
  await bridge.initialSetup.select('koboldcpp');
  assert.deepEqual(calls.at(-1), ['ataraxia:initial-setup:select', 'koboldcpp']);
  assert.deepEqual(Object.keys(bridge.textModels), ['list', 'recommend', 'preview', 'catalogPreview', 'install', 'cancel', 'link', 'onProgress']);
  assert.deepEqual(Object.keys(bridge.music), ['styles', 'generate', 'cancel']);
  await bridge.music.generate({ music: {} });
  assert.deepEqual(calls.at(-1), ['ataraxia:music:generate', { music: {} }]);
  assert.deepEqual(Object.keys(bridge.videoGeneration), ['images', 'videos', 'audios', 'jobs', 'enqueue', 'retryQueued', 'cancelJob', 'retry', 'run', 'cancel']);
  await bridge.videoGeneration.enqueue({ prompt: 'synthetic' });
  assert.deepEqual(calls.at(-1), ['ataraxia:video-generation:enqueue', { prompt: 'synthetic' }]);
  await bridge.videoGeneration.retryQueued('job');
  assert.deepEqual(calls.at(-1), ['ataraxia:video-generation:retry-queued', 'job']);
  await bridge.videoGeneration.cancelJob('job');
  assert.deepEqual(calls.at(-1), ['ataraxia:video-generation:cancel-job', 'job']);
  await bridge.videoGeneration.jobs();
  assert.deepEqual(calls.at(-1), ['ataraxia:video-generation:jobs']);
  await bridge.videoGeneration.retry('job');
  assert.deepEqual(calls.at(-1), ['ataraxia:video-generation:retry', 'job']);
  await bridge.videoGeneration.audios();
  assert.deepEqual(calls.at(-1), ['ataraxia:video-generation:audios']);
  await bridge.videoGeneration.videos();
  assert.deepEqual(calls.at(-1), ['ataraxia:video-generation:videos']);
  await bridge.videoGeneration.images(100);
  assert.deepEqual(calls.at(-1), ['ataraxia:video-generation:images', 100]);
  await bridge.videoGeneration.audios(100);
  assert.deepEqual(calls.at(-1), ['ataraxia:video-generation:audios', 100]);
  await bridge.videoGeneration.videos(50);
  assert.deepEqual(calls.at(-1), ['ataraxia:video-generation:videos', 50]);
  assert.deepEqual(Object.keys(bridge.mediaComposition), ['prepare', 'list', 'export', 'run', 'cancel']);
  await bridge.mediaComposition.export({ source: {}, settings: { format: 'png' } });
  assert.deepEqual(calls.at(-1), ['ataraxia:media-composition:export', { source: {}, settings: { format: 'png' } }]);
  await bridge.videoGeneration.run({ prompt: 'synthetic' });
  assert.deepEqual(calls.at(-1), ['ataraxia:video-generation:run', { prompt: 'synthetic' }]);
  await bridge.mediaComposition.run({ plan: {} });
  assert.deepEqual(calls.at(-1), ['ataraxia:media-composition:run', { plan: {} }]);
  assert.deepEqual(Object.keys(bridge.audioGallery), ['list', 'import', 'preview', 'thumbnail', 'favorite', 'revoke', 'export', 'cancel']);
  await bridge.audioGallery.import('music');
  assert.deepEqual(calls.at(-1), ['ataraxia:audio-gallery:import', 'music']);
  assert.deepEqual(Object.keys(bridge.videoEdit), ['list', 'select', 'run', 'quality', 'favorite', 'revoke', 'thumbnail', 'preview', 'reveal', 'cancel']);
  await bridge.videoEdit.preview('video');
  assert.deepEqual(calls.at(-1), ['ataraxia:video-edit:preview', 'video']);
  await bridge.videoEdit.favorite({ favorite: true });
  assert.deepEqual(calls.at(-1), ['ataraxia:video-edit:favorite', { favorite: true }]);
  await bridge.videoEdit.quality({ description: 'scene' });
  assert.deepEqual(calls.at(-1), ['ataraxia:video-edit:quality', { description: 'scene' }]);
  await bridge.videoEdit.list();
  assert.deepEqual(calls.at(-1), ['ataraxia:video-edit:list']);
  await bridge.videoEdit.select();
  assert.deepEqual(calls.at(-1), ['ataraxia:video-edit:select']);
  await bridge.videoEdit.run({ edit: { speed: 2 } });
  assert.deepEqual(calls.at(-1), ['ataraxia:video-edit:run', { edit: { speed: 2 } }]);
  assert.deepEqual(Object.keys(bridge.audioMix), ['select', 'gallery', 'restore', 'forgetGallery', 'run', 'separate', 'effect', 'cancel']);
  await bridge.audioMix.separate({ id: 'sample', stem: 'center' });
  assert.deepEqual(calls.at(-1), ['ataraxia:audio-mix:separate', { id: 'sample', stem: 'center' }]);
  await bridge.audioMix.restore([{ id: 'sample' }]);
  assert.deepEqual(calls.at(-1), ['ataraxia:audio-mix:restore', [{ id: 'sample' }]]);
  await bridge.audioMix.forgetGallery({ id: 'sample' });
  assert.deepEqual(calls.at(-1), ['ataraxia:audio-mix:forget-gallery', { id: 'sample' }]);
  await bridge.audioMix.gallery({ id: 'sample' });
  assert.deepEqual(calls.at(-1), ['ataraxia:audio-mix:gallery', { id: 'sample' }]);
  await bridge.audioMix.effect({ kind: 'noise' });
  assert.deepEqual(calls.at(-1), ['ataraxia:audio-mix:effect', { kind: 'noise' }]);
  await bridge.audioMix.select();
  assert.deepEqual(calls.at(-1), ['ataraxia:audio-mix:select']);
  await bridge.audioMix.run({ tracks: [], normalize: true });
  assert.deepEqual(calls.at(-1), ['ataraxia:audio-mix:run', { tracks: [], normalize: true }]);
  await bridge.audioMix.cancel();
  assert.deepEqual(calls.at(-1), ['ataraxia:audio-mix:cancel']);
  assert.deepEqual(Object.keys(bridge.speech), ['generate', 'quality', 'speakers', 'cancel']);
  await bridge.speech.quality({ policy: { maxAttempts: 2 } });
  assert.deepEqual(calls.at(-1), ['ataraxia:speech:quality', { policy: { maxAttempts: 2 } }]);
  await bridge.speech.speakers();
  assert.deepEqual(calls.at(-1), ['ataraxia:speech:speakers']);
  await bridge.speech.generate([{ text: 'synthetic', speaker: 1 }]);
  assert.deepEqual(calls.at(-1), ['ataraxia:speech:generate', [{ text: 'synthetic', speaker: 1 }]]);
  await bridge.speech.cancel();
  assert.deepEqual(calls.at(-1), ['ataraxia:speech:cancel']);
  assert.deepEqual(Object.keys(bridge.generatedImages), ['workflows', 'inspectWorkflow', 'importWorkflow', 'saveWorkflow', 'generate', 'generateScene', 'cancelScene', 'quality', 'compare', 'enqueue', 'upscale', 'removeBackground', 'cancel', 'list', 'importReference', 'setFavorite', 'revoke', 'thumbnail', 'preview', 'export', 'attach', 'jobs', 'goalRead', 'goalSave', 'goalReconcile', 'goalDispatch', 'retry', 'cancelJob']);
  await bridge.generatedImages.compare('synthetic-id');
  assert.deepEqual(calls.at(-1), ['ataraxia:generated-images:compare', 'synthetic-id']);
  await bridge.generatedImages.generateScene({ id: 'operation', request: {} });
  assert.deepEqual(calls.at(-1), ['ataraxia:generated-images:generate-scene', { id: 'operation', request: {} }]);
  await bridge.generatedImages.cancelScene('operation');
  assert.deepEqual(calls.at(-1), ['ataraxia:generated-images:cancel-scene', 'operation']);
  await bridge.generatedImages.quality({ request: {}, policy: {} });
  assert.deepEqual(calls.at(-1), ['ataraxia:generated-images:quality', { request: {}, policy: {} }]);
  await bridge.generatedImages.attach('Sample', 'session-test', 'image-id');
  assert.deepEqual(calls.at(-1), ['ataraxia:generated-images:attach', 'Sample', 'session-test', 'image-id']);
  await bridge.generatedImages.importWorkflow();
  assert.deepEqual(calls.at(-1), ['ataraxia:image-workflows:import']);
  await bridge.generatedImages.removeBackground({ imageId: 'sample', color: '#ffffff', tolerance: 20 });
  assert.deepEqual(calls.at(-1), ['ataraxia:generated-images:remove-background', { imageId: 'sample', color: '#ffffff', tolerance: 20 }]);
  await bridge.generatedImages.upscale({ imageId: 'sample', modelId: 'upscaler', scale: 2 });
  assert.deepEqual(calls.at(-1), ['ataraxia:generated-images:upscale', { imageId: 'sample', modelId: 'upscaler', scale: 2 }]);
  await bridge.generatedImages.importReference();
  assert.deepEqual(calls.at(-1), ['ataraxia:generated-images:import-reference']);
  assert.deepEqual(Object.keys(bridge.mediaModels), ['list', 'files', 'select', 'benchmark', 'copy', 'move', 'removeLocation', 'register', 'setImageComponents', 'unregister']);
  await bridge.mediaModels.files();
  assert.deepEqual(calls.at(-1), ['ataraxia:media-models:files']);
  assert.deepEqual(Object.keys(bridge.managedMediaAssets), ['backendStatus', 'backendAction', 'status', 'registerModel', 'repair', 'install', 'cancel', 'cancelAsset', 'onProgress']);
  await bridge.managedMediaAssets.cancelAsset('sdxl-base-1');
  assert.deepEqual(calls.at(-1), ['ataraxia:media-assets:cancel-asset', 'sdxl-base-1']);
  await bridge.managedMediaAssets.registerModel('kobold-whisper-small-q5');
  assert.deepEqual(calls.at(-1), ['ataraxia:media-assets:register', 'kobold-whisper-small-q5']);
  await bridge.managedMediaAssets.backendStatus();
  await bridge.managedMediaAssets.backendAction('start');
  assert.deepEqual(calls.slice(-2), [['ataraxia:comfy-management:status'], ['ataraxia:comfy-management:action', 'start']]);
  await bridge.mediaModels.select({ mode: 'balanced' });
  await bridge.managedMediaAssets.status('ffmpeg-windows');
  assert.deepEqual(calls.slice(-2), [['ataraxia:media-models:select', { mode: 'balanced' }],
    ['ataraxia:media-assets:status', 'ffmpeg-windows']]);
  assert.deepEqual(Object.keys(bridge.agentPermissions), ['onPending', 'get', 'preview', 'previewTarget', 'save', 'savePreset', 'approvals', 'approve', 'dismiss', 'revoke']);
  await bridge.agentPermissions.previewTarget({ level: 'project', project: 'Research' }, { rules: [] }, 'file.read', { path: 'sample.txt' });
  assert.deepEqual(calls.at(-1), ['ataraxia:agent-permissions:previewTarget', { level: 'project', project: 'Research' }, { rules: [] }, 'file.read', { path: 'sample.txt' }]);
  assert.deepEqual(Object.keys(bridge.structuredState), ['catalog', 'get', 'saveCatalog', 'configure']);
  await bridge.structuredState.configure('Research', 'session-a', ['progress'], { progress: 2 }, 1);
  assert.deepEqual(calls.at(-1), ['ataraxia:structured-state:configure', 'Research', 'session-a', ['progress'], { progress: 2 }, 1]);
  assert.deepEqual(Object.keys(bridge.ragSettings), ['workspaceIndex', 'get', 'getIndexStatus', 'setProject', 'setSession']);
  await bridge.ragSettings.get('Research', 'session-a');
  await bridge.ragSettings.getIndexStatus('Research', 'session-a', true);
  await bridge.ragSettings.setProject('Research', { reference_enabled: false });
  await bridge.ragSettings.setSession('Research', 'session-a', null);
  assert.deepEqual(calls.slice(-4), [
    ['ataraxia:rag-settings:get', 'Research', 'session-a'],
    ['ataraxia:rag-settings:index-status', 'Research', 'session-a', true],
    ['ataraxia:rag-settings:set-project', 'Research', { reference_enabled: false }],
    ['ataraxia:rag-settings:set-session', 'Research', 'session-a', null],
  ]);
  const identity = { projectName: 'Research', sessionId: 'session-a' };
  for (const operation of ['status', 'rebuild', 'cancel', 'search']) await bridge.ragSettings.workspaceIndex[operation](identity);
  assert.deepEqual(calls.slice(-4), ['status', 'rebuild', 'cancel', 'search'].map((operation) =>
    [`ataraxia:workspace-index:${operation}`, identity]));
  assert.deepEqual(Object.keys(bridge.responseRefinements), ['get', 'set']);
  assert.equal(await bridge.responseRefinements.get('Research'), 'Research');
  assert.equal(await bridge.responseRefinements.set('Research', []), 'Research');
  assert.deepEqual(Object.keys(bridge.configuration), ['get', 'getDefault', 'searchReferences', 'applyChanges', 'applyExplicit', 'changeHistory', 'restoreChanges', 'set', 'setMany', 'chooseMediaModelDirectory', 'getLocation', 'reset', 'resetBackendExecution', 'openDataDirectory', 'openRelatedDirectory']);
  await bridge.configuration.setMany([{ path: 'gui.auto_scroll', value: false }]);
  assert.deepEqual(calls.at(-1), ['ataraxia:application-config:set-many', [{ path: 'gui.auto_scroll', value: false }]]);
  await bridge.configuration.getLocation();
  assert.deepEqual(calls.at(-1), ['ataraxia:application-config:location']);
  await bridge.configuration.chooseMediaModelDirectory();
  assert.deepEqual(calls.at(-1), ['ataraxia:application-config:choose-media-model-directory']);
  await bridge.configuration.openRelatedDirectory({ kind: 'resources' });
  assert.deepEqual(calls.at(-1), ['ataraxia:directory:open-related', { kind: 'resources' }]);
  await bridge.configuration.applyExplicit('set gui.auto_scroll to false', { project: 'Research', session: 'session-a' });
  assert.deepEqual(calls.at(-1), ['ataraxia:configuration-change:explicit', 'set gui.auto_scroll to false', { project: 'Research', session: 'session-a' }]);
  assert.equal(await bridge.configuration.searchReferences('font size', 3), 'font size');
  assert.deepEqual(calls.at(-1), ['ataraxia:application-config:search-references', 'font size', 3]);
  assert.deepEqual(Object.keys(bridge.diagnostics), ['openLogDirectory', 'getMediaCapacity', 'getSessionMediaCapacity']);
  assert.deepEqual(Object.keys(bridge.promptAutocomplete), ['suggest', 'cancel']);
  assert.deepEqual(Object.keys(bridge.followUpSuggestions), ['suggest', 'cancel']);
  assert.deepEqual(Object.keys(bridge.jsonRepair), ['onRequest', 'respond', 'onCompleted']);
  let repairRequest;
  const unsubscribeRepair = bridge.jsonRepair.onRequest((request) => { repairRequest = request; });
  listeners.get('ataraxia:json-repair:request')({}, { requestId: 'repair-1', path: 'config.json' });
  assert.deepEqual(repairRequest, { requestId: 'repair-1', path: 'config.json' });
  bridge.jsonRepair.respond('repair-1', false);
  assert.deepEqual(sent, [['ataraxia:json-repair:respond', 'repair-1', false]]);
  unsubscribeRepair();
  assert.equal(listeners.has('ataraxia:json-repair:request'), false);
  assert.deepEqual(Object.keys(bridge.agentProfiles), ['list', 'preview', 'save', 'getSessionSelection', 'previewSillyTavernImport', 'previewOpenWebUiSkillsImport', 'saveImport', 'setDefault', 'setSession', 'setProject', 'resolve']);
assert.deepEqual(Object.keys(bridge.models), ['diagnoseSettings', 'runSettingsTrial', 'cancelSettingsTrial', 'getScopedParameters', 'setScopedParameters', 'selectKoboldCppBuild', 'getLlamaCppStatus', 'inspectLlamaCppInstallation', 'installLlamaCpp', 'startLlamaCpp', 'stopLlamaCpp', 'onLlamaCppStatusChanged', 'installKoboldCpp', 'startKoboldCpp', 'stopKoboldCpp', 'getKoboldCppStatus', 'onKoboldCppStatusChanged', 'addKoboldCppModelDirectory', 'removeKoboldCppModelDirectory', 'listKoboldCppModelFiles', 'selectInstalledKoboldCppModelFile', 'getSettings', 'updateSettings', 'createProfile', 'resetProfiles', 'updateProfile', 'deleteProfile', 'testConnection', 'isAvailable', 'getParameterPresets', 'getSessionParameterPreset', 'setSessionParameterPreset', 'selectParameterPreset', 'createParameterPreset', 'saveParameterPreset', 'renameParameterPreset', 'deleteParameterPreset', 'previewParameterPresetImport', 'previewLibraryPresetImport', 'saveParameterPresetImport', 'cancelParameterPresetImport']);
  await bridge.models.isAvailable();
  assert.deepEqual(calls.at(-1), ['ataraxia:models:availability']);
  await bridge.models.inspectLlamaCppInstallation();
  assert.deepEqual(calls.at(-1), ['ataraxia:models:llama-cpp-installation']);
  assert.deepEqual(Object.keys(bridge.mcpServers), ['list', 'update', 'setCredential', 'getCredentialStatus', 'deleteCredential',
    'beginOAuth', 'completeOAuth', 'cancelOAuth', 'getOAuthStatus', 'disconnectOAuth', 'discoverTools', 'discoverResources',
    'readResource', 'discoverPrompts', 'getPrompt', 'callTool', 'cancelToolCall']);
  assert.deepEqual(Object.keys(bridge.openApi), ['listServers', 'updateServers', 'discover', 'run', 'setCredential', 'getCredentialStatus', 'deleteCredential']);
  assert.deepEqual(Object.keys(bridge.webResearch), ['getSettings', 'updateSettings', 'search', 'readPage']);
  assert.deepEqual(Object.keys(bridge.media), ['useAttachmentAsReference', 'previewAttachment', 'pickAttachments', 'processAttachment', 'pickWorkspaceFile', 'captionImage', 'transcribeAudio']);
  assert.deepEqual(Object.keys(bridge.sessions), ['goal', 'list', 'getSummary', 'saveSummary', 'generateSummary', 'cancelSummary', 'restorePreviousSummary', 'getBranchNavigation', 'search', 'recent', 'create', 'rename', 'delete', 'branch', 'setTags', 'setStatus', 'setPriority', 'setPinned', 'setArchived', 'setUnread', 'restoreClassification', 'listCheckpoints', 'createCheckpoint', 'restoreCheckpoint', 'deleteCheckpoint', 'getSnapshotStorage', 'cleanupSnapshotOrphans', 'getCommandApprovals', 'updateCommandApprovals']);
  assert.deepEqual(Object.keys(bridge.sessions.goal), ['onResult', 'bindings', 'instructions', 'control', 'get', 'set', 'edit', 'clear', 'mode', 'request']);
  await bridge.sessions.goal.instructions.save('Research', 'session-a', { revision: 1, version: 'v', instructions: ['確認'] });
  assert.deepEqual(calls.at(-1), ['ataraxia:goal-instructions:save', 'Research', 'session-a',
    { revision: 1, version: 'v', instructions: ['確認'] }]);
  const goalResults = [];
  const unsubscribeGoal = bridge.sessions.goal.onResult(result => goalResults.push(result));
  listeners.get('ataraxia:session-goal:result')({}, { project: 'Research', session: 'session-a', status: 'complete' });
  assert.deepEqual(goalResults, [{ project: 'Research', session: 'session-a', status: 'complete' }]);
  unsubscribeGoal();
  assert.equal(listeners.has('ataraxia:session-goal:result'), false);
  assert.deepEqual(Object.keys(bridge.sessions.goal.control), ['get', 'configure', 'stop', 'resume']);
  await bridge.sessions.goal.control.configure('Research', 'session-a', { restart_auto_resume: true },
    { goalRevision: 1, controlRevision: 2 });
  assert.deepEqual(calls.at(-1), ['ataraxia:session-goal:control-configure', 'Research', 'session-a',
    { restart_auto_resume: true }, { goalRevision: 1, controlRevision: 2 }]);
  await bridge.sessions.goal.request('Research', 'session-a', { action: 'enable', revision: 1, original: '目標達成モードを有効にして' });
  assert.deepEqual(calls.at(-1), ['ataraxia:session-goal:request', 'Research', 'session-a',
    { action: 'enable', revision: 1, original: '目標達成モードを有効にして' }]);
  assert.deepEqual(Object.keys(bridge.conversation), ['onWorkflowProgress', 'get', 'countBodyTokens', 'searchRelated', 'cancelRelatedSearch', 'canContinueReporter', 'getRecoveryAvailability', 'exportToClipboard', 'copyCodeBlocks', 'saveToFile', 'importIntoProject', 'completeImport', 'cancelImport', 'addRequest', 'setCandidateFavorite', 'setEntryVisibility', 'setUserQuery', 'changeEntry', 'selectCandidate', 'listWorkspaceArtifacts', 'accessWorkspaceArtifact', 'readWorkspaceArtifact', 'compareModels', 'cancelModelComparison', 'translateMessage', 'cancelTranslation', 'runWorkflow', 'respondToClarification', 'stopWorkflow', 'cancelMediaJob', 'previewRefinement', 'acceptRefinement', 'cancelRefinement']);
  await bridge.conversation.getRecoveryAvailability('Research', 'session-a', 'request', 2);
  assert.deepEqual(calls.at(-1), ['ataraxia:conversation:recovery-availability', 'Research', 'session-a', 'request', 2]);
  await bridge.conversation.respondToClarification('Research', 'session-a', '依頼', { request_id: 'q-1', cancelled: true });
  assert.deepEqual(calls.at(-1), ['ataraxia:conversation:run-workflow', 'Research', 'session-a', '依頼',
    undefined, undefined, false, false, undefined, undefined, undefined, undefined, { request_id: 'q-1', cancelled: true }]);
  assert.deepEqual(Object.keys(bridge.workspaceReferences), ['pick']);
  assert.deepEqual(Object.keys(bridge.temporarySession), ['open', 'turn', 'stop', 'details', 'close']);
  await bridge.temporarySession.open({ branch: false });
  assert.deepEqual(calls.at(-1), ['ataraxia:temporary-session:open', { branch: false }]);
  assert.deepEqual(Object.keys(bridge.temporaryChat), ['turn', 'cancel']);
  assert.deepEqual(Object.keys(bridge.commands), ['getPolicy', 'updatePolicy']);
  assert.deepEqual(Object.keys(bridge.projects), [
    'list', 'create', 'rename', 'delete', 'getSettings',
  ]);
  assert.deepEqual(Object.keys(bridge.guiTheme), ['get', 'set', 'getDisplaySettings', 'setDisplaySettings', 'onSystemChanged']);
  assert.deepEqual(Object.keys(bridge.roleplay), ['list', 'save', 'remove', 'icon', 'iconSource', 'chooseIcon', 'getSession', 'setSession']);
  await bridge.roleplay.getSession('Research', 'session-a');
  assert.deepEqual(calls.at(-1), ['ataraxia:roleplay:getSession', 'Research', 'session-a']);
  assert.deepEqual(Object.keys(bridge.guiBackground), ['get', 'getThumbnail', 'getMedia', 'importImages', 'addFolder', 'removeFolder', 'selectImage', 'getScoped', 'setScoped',
    'getTags', 'saveTags', 'setAutoTag', 'proposeTags', 'cancelTags', 'chooseTagged']);
  await bridge.guiBackground.selectImage('image-id');
  assert.deepEqual(calls.at(-1), ['ataraxia:gui-background:selectImage', 'image-id']);
  assert.deepEqual(Object.keys(bridge.ui), ['getLocale', 'copyStatus', 'exportLibraryJson', 'getCoreWorkflowEnabled', 'setCoreWorkflowEnabled', 'onMenuKeyboardShortcuts']);
  assert.deepEqual(Object.keys(bridge.quickRequests), ['get', 'set', 'previewImport', 'getVariables', 'expand']);
  assert.deepEqual(Object.keys(bridge.promptComponents), ['prepareEdit', 'previewImport', 'saveImport']);
  assert.deepEqual(Object.keys(bridge.promptVersions), ['getCommon', 'setCommon', 'list', 'save', 'importVersion', 'restore']);
  assert.deepEqual(Object.keys(bridge.mstyPrompts), ['previewImport', 'saveImport']);
  assert.deepEqual(Object.keys(bridge.knowledgeNotes), ['prepareEdit', 'previewImport', 'saveImport']);
  assert.deepEqual(Object.keys(bridge.personalMemories), ['preview', 'save', 'search', 'formatInsertion']);
});
