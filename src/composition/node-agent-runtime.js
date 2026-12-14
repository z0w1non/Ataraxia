import { randomBytes, randomUUID } from 'node:crypto';
import { createProjectStore } from '../application/project-store.js';
import { createSessionStore } from '../application/session-store.js';
import { createConversationStore } from '../application/conversation-store.js';
import { createConversationApplication } from '../application/conversation-application.js';
import { createConversationWorkflowApplication } from '../application/conversation-workflow-application.js';
import { createProjectKnowledgeNoteStore } from '../application/project-knowledge-note-store.js';
import { createKnowledgeNoteRetrievalApplication } from '../application/knowledge-note-retrieval-application.js';
import { createSessionApplication } from '../application/session-application.js';
import { createSessionExecutionStore } from '../application/session-execution-store.js';
import { createSessionSnapshotStore } from '../application/session-snapshot-store.js';
import { createSessionSnapshotManagementApplication } from '../application/session-snapshot-management.js';
import { createSessionRecoveryManagementApplication } from '../application/session-recovery-management.js';
import { createModelSettingsApplication, validateModelRequestParameters } from '../application/model-settings-application.js';
import { migrateKoboldCppConfig } from '../application/koboldcpp-config-migration.js';
import { createModelParameterPresetApplication } from '../application/model-parameter-preset-application.js';
import { createSessionModelParameterPresetApplication } from '../application/session-model-parameter-preset-application.js';
import { createAgentProfileApplication } from '../application/agent-profile-application.js';
import { createAgentProfileStore } from '../application/agent-profile-store.js';
import { validateCommandPolicy } from '../domain/command-policy.js';
import { resolveInterfaceLocaleName } from '../domain/interface-language.js';
import { createAgentWorkflowRuntime } from './agent-workflow-runtime.js';
import { createCompletionHttpAdapter } from '../platform/completion-http-adapter.js';
import { createLmStudioSdkTokenizerAdapter } from '../platform/lmstudio-sdk-tokenizer-adapter.js';
import { createLocalModelTokenCountAdapter } from '../platform/local-model-token-count-adapter.js';
import { createModelCompletionConfig } from '../platform/model-completion-config.js';
import { createRolePromptResolver } from '../platform/role-prompt-resolver.js';
import { createRoleExecutionApplication } from '../application/role-execution-application.js';
import { createSessionWorkspaceResolver } from '../platform/session-workspace-resolver.js';
import { createWorkspaceChangeAdapter } from '../platform/workspace-change-adapter.js';
import { createWorkspaceExecutionApplication } from '../application/workspace-execution-application.js';
import { createNodeProcessRunner } from '../platform/node-process-runner.js';
import { createPdfTextExtractor } from '../platform/pdf-text-extractor.js';
import { createEpubTextExtractor } from '../platform/epub-text-extractor.js';
import { createWorkspaceEmbeddingPort } from '../platform/workspace-embedding-port.js';
import { hashUtf8Sha256 } from '../platform/node-sha256.js';
import { createNodeBoundedRegexMatcher } from '../platform/node-bounded-regex-matcher.js';
import { createNodeCommandRegexMatcher } from '../platform/node-command-regex-matcher.js';
import { createNodeSessionExecutionLock } from '../platform/node-session-execution-lock.js';

async function readOrFallback(fileSystem, selectedPath, fallbackPath) {
  try { return await fileSystem.readJson(selectedPath); }
  catch (error) { if (error?.code !== 'ENOENT') throw error; return fileSystem.readJson(fallbackPath); }
}

function resolveConfiguredPath(pathApi, configurationRoot, configured, fallbackName) {
  if (typeof configured !== 'string' || !configured.trim()) return pathApi.join(configurationRoot, fallbackName);
  return pathApi.isAbsolute(configured) ? pathApi.resolve(configured) : pathApi.resolve(configurationRoot, configured);
}

export async function createNodeAgentRuntime({ userDataRoot, repositoryRoot, configurationPath,
  applicationConfig, fileSystem, paths, logger, workflowLogger = logger, platform = process.platform,
  sendCompletion = createCompletionHttpAdapter(), tokenizeWithSdk, countTokens: countTokensAdapter,
  getMaxWorkflowRoles: getMaxWorkflowRolesAdapter,
  now = () => new Date(), createId = randomUUID } = {}) {
  if (typeof userDataRoot !== 'string' || !userDataRoot || typeof repositoryRoot !== 'string' || !repositoryRoot
      || typeof configurationPath !== 'string' || !configurationPath
      || !applicationConfig || typeof applicationConfig !== 'object' || Array.isArray(applicationConfig)
      || typeof fileSystem?.readJson !== 'function' || typeof fileSystem?.writeJsonAtomically !== 'function'
      || typeof paths?.resolveProjectPath !== 'function' || typeof logger?.write !== 'function'
      || typeof workflowLogger?.write !== 'function'
      || typeof sendCompletion !== 'function' || typeof now !== 'function' || typeof createId !== 'function') {
    throw new TypeError('Node agent runtime composition inputs are incomplete.');
  }
  const pathApi = paths.pathApi;
  if (typeof pathApi?.join !== 'function' || typeof pathApi?.resolve !== 'function'
      || typeof pathApi?.dirname !== 'function' || typeof pathApi?.isAbsolute !== 'function') {
    throw new TypeError('Node agent runtime requires the injected Node path API.');
  }
  const configurationRoot = pathApi.dirname(configurationPath);
  const projectRoot = pathApi.join(userDataRoot, 'projects');
  const roleContracts = await fileSystem.readJson(pathApi.join(repositoryRoot, 'configs', 'role-contracts.json'));
  const localeName = resolveInterfaceLocaleName(applicationConfig.interface_language ?? 'Japanese');
  const locale = await fileSystem.readJson(pathApi.join(repositoryRoot, 'locales', `${localeName}.json`));
  const snapshotStore = createSessionSnapshotStore({ fileSystem, paths, createId, hashText: hashUtf8Sha256 });
  const projectStore = createProjectStore({ root: projectRoot, fileSystem, paths });
  const activeSessionRegistry = new Set();
  const conversationWorkflowRegistry = new Set();
  const sessionActivityKey = (projectName, sessionId) => `${projectName.toLowerCase()}\0${sessionId}`;
  const isSessionBusy = ({ projectName, sessionId }) => activeSessionRegistry.has(sessionActivityKey(projectName, sessionId))
    || conversationWorkflowRegistry.has(sessionActivityKey(projectName, sessionId));
  const sessionStore = createSessionStore({ root: projectRoot, fileSystem, paths, roleContracts, snapshotStore,
    validateParameterPreset: validateModelRequestParameters, activeSessionRegistry, locale, createId });
  const resolveSessionPath = (projectName, sessionId) => paths.resolveSessionPath(
    paths.resolveSessionRoot(paths.resolveProjectPath(projectRoot, projectName)), sessionId);
  const acquireSessionExecutionLock = createNodeSessionExecutionLock({
    pathApi,
    resolveSessionPath,
  });
  const snapshotManagementApplication = createSessionSnapshotManagementApplication({
    resolveSessionPath: (projectName, sessionId) => paths.resolveSessionPath(
      paths.resolveSessionRoot(paths.resolveProjectPath(projectRoot, projectName)), sessionId),
    snapshotStore,
    isSessionBusy,
  });
  const sessionApplication = createSessionApplication(sessionStore, { createBranchId: randomUUID });
  const sessionExecutionStore = createSessionExecutionStore({ root: projectRoot, fileSystem, paths });
  const conversationStore = createConversationStore({ root: projectRoot, fileSystem, paths, now, createId });
  const conversationApplication = createConversationApplication(conversationStore, {
    activeSessionRegistry, acquireSessionExecutionLock,
  });
  const knowledgeNoteStore = createProjectKnowledgeNoteStore({ root: projectRoot, fileSystem, paths });
  const knowledgeNoteRetrievalApplication = createKnowledgeNoteRetrievalApplication({
    getCatalog: (projectName) => knowledgeNoteStore.getCatalog(projectName),
    getConversation: (...args) => conversationApplication.getConversation(...args),
    getSessionMetadata: (...args) => sessionStore.getPromptVersionMetadata(...args),
    saveEvidence: (...args) => sessionStore.setKnowledgeEvidence(...args),
    hashText: hashUtf8Sha256, testRegex: createNodeBoundedRegexMatcher(),
  });

  const defaults = await fileSystem.readJson(pathApi.join(repositoryRoot, 'configs', 'config.defaults.json'));
  const legacyModelSettingsPath = resolveConfiguredPath(pathApi, configurationRoot,
    applicationConfig.koboldcpp_settings_path, 'koboldcpp-settings.json');
  let legacyModelSettings;
  if (!Object.hasOwn(applicationConfig, 'koboldcpp')) {
    try { legacyModelSettings = await fileSystem.readJson(legacyModelSettingsPath); }
    catch (error) { if (error?.code !== 'ENOENT') throw error; }
  }
  const configMigration = migrateKoboldCppConfig({ defaults, savedConfiguration: applicationConfig,
    legacySettings: legacyModelSettings });
  for (const key of Object.keys(applicationConfig)) delete applicationConfig[key];
  Object.assign(applicationConfig, configMigration.configuration);
  if (configMigration.needsPersist) {
    await fileSystem.ensureDirectory(configurationRoot);
    await fileSystem.writeJsonAtomically(configurationPath, applicationConfig);
    if (configMigration.importedLegacySettings || configMigration.removedLegacyPath) {
      const defaultLegacySettingsPath = pathApi.resolve(userDataRoot, 'koboldcpp-settings.json');
      if (pathApi.resolve(legacyModelSettingsPath) === defaultLegacySettingsPath) {
        const legacyFile = await fileSystem.inspectPath(legacyModelSettingsPath);
        if (legacyFile?.isFile && !legacyFile.isSymbolicLink) await fileSystem.deleteFile(legacyModelSettingsPath);
      }
    }
  }
  const modelSettings = applicationConfig.koboldcpp;
  const modelSettingsApplication = createModelSettingsApplication({
    settings: modelSettings,
    pathApi: paths.pathApi,
    pathsEqual: paths.pathsEqual,
    createId,
    resolveCompletionConfig: (candidate) => createModelCompletionConfig(applicationConfig, candidate),
    saveSettings: async (candidate) => {
      const updatedConfig = { ...applicationConfig, koboldcpp: candidate };
      await fileSystem.writeJsonAtomically(configurationPath, updatedConfig);
      for (const key of Object.keys(applicationConfig)) delete applicationConfig[key];
      Object.assign(applicationConfig, updatedConfig);
    },
  });
  const parameterPresetCatalog = await fileSystem.readJson(pathApi.join(repositoryRoot, 'configs', 'model-parameter-presets.json'));
  const userPresetPath = pathApi.join(userDataRoot, 'model-parameter-presets.json');
  let userPresetData;
  try { userPresetData = await fileSystem.readJson(userPresetPath); }
  catch (error) { if (error?.code !== 'ENOENT') throw error; userPresetData = { schema_version: 1, active_preset_id: '', presets: [], overrides: [] }; }
  const modelParameterPresetApplication = createModelParameterPresetApplication({
    settings: modelSettings, builtIns: parameterPresetCatalog.presets, userData: userPresetData,
    validateParameters: validateModelRequestParameters, createId, hashText: hashUtf8Sha256,
    saveUserData: async (candidate) => {
      await fileSystem.ensureDirectory(userDataRoot);
      await fileSystem.writeJsonAtomically(userPresetPath, candidate);
    },
    saveSettings: async (candidate) => {
      const current = modelSettingsApplication.getSettings();
      await modelSettingsApplication.updateSettings({ active_connection_profile_id: current.active_connection_profile_id,
        thinking_enabled: current.thinking_enabled, request_parameters: candidate.request_parameters });
    },
  });
  const sessionModelParameterPresetApplication = createSessionModelParameterPresetApplication({
    sessionStore, modelParameterPresetApplication, validateParameters: validateModelRequestParameters,
  });
  const profileStore = createAgentProfileStore({ filePath: pathApi.join(userDataRoot, 'agent-profiles.json'), fileSystem });
  const agentProfileApplication = createAgentProfileApplication({
    loadCatalog: () => profileStore.load(), saveCatalog: (catalog) => profileStore.save(catalog),
    getSessionSelection: (...args) => sessionStore.getAgentProfileSelection(...args),
    setSessionSelection: (...args) => sessionStore.setAgentProfileSelection(...args),
    getProjectSettings: (...args) => projectStore.getProjectSettings(...args),
    setProjectSelection: (...args) => projectStore.setDefaultAgentProfile(...args),
    hashText: hashUtf8Sha256,
  });

  const resourceUser = typeof applicationConfig.resources_user === 'string'
    && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(applicationConfig.resources_user)
    ? applicationConfig.resources_user : 'default-user';
  const promptBase = typeof applicationConfig.resources_root === 'string' && applicationConfig.resources_root.trim()
    ? pathApi.resolve(repositoryRoot, applicationConfig.resources_root) : pathApi.join(repositoryRoot, 'data', resourceUser);
  const resolveSystemPrompt = createRolePromptResolver({ defaultRoot: pathApi.join(promptBase, 'sysprompt'),
    userRoot: pathApi.join(userDataRoot, 'data', resourceUser, 'sysprompt'), fileSystem, paths });
  const ownsSdkTokenizer = !tokenizeWithSdk;
  const sdkTokenizer = tokenizeWithSdk ?? createLmStudioSdkTokenizerAdapter({ pathApi });
  const countTokens = countTokensAdapter ?? createLocalModelTokenCountAdapter({ tokenizeWithSdk: sdkTokenizer });
  if (typeof countTokens !== 'function') throw new TypeError('Node agent runtime token counter must be a function.');
  const executeRole = createRoleExecutionApplication({ resolveSystemPrompt, sendCompletion, countTokens });
  const workspaceSettingsPath = resolveConfiguredPath(pathApi, configurationRoot, applicationConfig.agent_harness_path, 'agent-harness.json');
  const harnessSettings = await readOrFallback(fileSystem, workspaceSettingsPath,
    pathApi.join(repositoryRoot, 'configs', 'agent-harness.json'));
  const commandSettings = validateCommandPolicy(harnessSettings);
  const workspaceResolver = createSessionWorkspaceResolver({ root: projectRoot, fileSystem, paths });
  const workspaceChanges = createWorkspaceChangeAdapter({ fileSystem, paths,
    extractPdfText: createPdfTextExtractor(), extractEpubText: createEpubTextExtractor() });
  const workspaceExecution = createWorkspaceExecutionApplication({
    resolveWorkspace: workspaceResolver,
    paths,
    workspaceChanges,
    workspaceSettings: harnessSettings.workspace, commandSettings,
    processRunner: createNodeProcessRunner(), testCommandRegex: createNodeCommandRegexMatcher(), hashText: hashUtf8Sha256,
    getEmbeddingProfile: async () => {
      const settings = modelSettingsApplication.getSettings();
      return settings.connection_profiles.find((profile) => profile.id === settings.active_connection_profile_id)?.embedding_model_id
        ? settings.connection_profiles.find((profile) => profile.id === settings.active_connection_profile_id) : null;
    },
    embedWorkspaceTexts: createWorkspaceEmbeddingPort(),
    getKnowledgeEvidence: knowledgeNoteRetrievalApplication.getEvidenceForRole,
    onUnsupportedReferenceExtensions: (event) => logger.write('workspace-reference-unsupported-formats', event),
    onReferenceExtractionFailures: (event) => logger.write('workspace-reference-extraction-failed', event),
  });
  const defaultWorkflowSettingsPath = pathApi.join(repositoryRoot, 'configs', 'workflow-settings.json');
  const workflowSettingsPath = resolveConfiguredPath(pathApi, configurationRoot,
    applicationConfig.workflow_settings_path, 'workflow-settings.json');
  const workflowSettings = await readOrFallback(fileSystem, workflowSettingsPath, defaultWorkflowSettingsPath);
  const getMaxWorkflowRoles = getMaxWorkflowRolesAdapter ?? (async () =>
    (await readOrFallback(fileSystem, workflowSettingsPath, defaultWorkflowSettingsPath)).max_workflow_roles);
  const workflowApplication = createAgentWorkflowRuntime({
    sessionExecutionStore, sessionStore, projectStore, conversationApplication, sessionModelParameterPresetApplication, agentProfileApplication,
    activeSessionRegistry, acquireSessionExecutionLock,
    validateModelParameters: validateModelRequestParameters, executeRole, maxWorkflowRoles: workflowSettings.max_workflow_roles,
    getMaxWorkflowRoles,
    createRequestId: () => randomBytes(16).toString('hex'), createWorkflowRunId: () => randomBytes(16).toString('hex'),
    hashText: hashUtf8Sha256,
    now, countTokens, commandSettings, workspaceExecution, logger, workflowLogger,
  });
  const sessionRecoveryApplication = createSessionRecoveryManagementApplication({
    getExecutionData: (...args) => sessionExecutionStore.getExecutionData(...args),
    resolveWorkspace: workspaceResolver,
    recoverWorkspaceChanges: (workspaceRoot) => workspaceChanges.recoverChanges(workspaceRoot),
    conversationApplication,
    hasBaseSnapshot: ({ projectName, sessionId, queryEntryIndex }) => snapshotStore.getTurnSnapshot({
      sessionPath: resolveSessionPath(projectName, sessionId), stage: 'base', queryEntryIndex,
    }).then(Boolean),
    restoreBaseSnapshot: ({ projectName, sessionId, queryEntryIndex }) => snapshotStore.restoreTurnSnapshot({
      sessionPath: resolveSessionPath(projectName, sessionId), stage: 'base', queryEntryIndex, sessionExecutionLockHeld: true,
    }),
    activeSessionRegistry,
    acquireSessionExecutionLock,
    isSessionBusy: ({ projectName, sessionId }) => conversationWorkflowRegistry.has(sessionActivityKey(projectName, sessionId)),
  });
  const getCompletionConfig = () => modelSettingsApplication.getCompletionConfig();
  const conversationWorkflowApplication = createConversationWorkflowApplication({
    conversationApplication,
    executeWorkflow: (input) => workflowApplication({ ...input, config: getCompletionConfig() }),
    canContinueReporter: workflowApplication.canContinueReporter,
    captureBaseSnapshot: ({ projectName, sessionId, request, requestIndex }) => snapshotStore.saveTurnSnapshot({
      sessionPath: resolveSessionPath(projectName, sessionId), stage: 'base', queryBody: request, queryEntryIndex: requestIndex,
    }),
    hasBaseSnapshot: async ({ projectName, sessionId, requestIndex }) => Boolean(await snapshotStore.getTurnSnapshot({
      sessionPath: resolveSessionPath(projectName, sessionId), queryEntryIndex: requestIndex, stage: 'base',
    })),
    captureCompletedSnapshot: ({ projectName, sessionId, requestIndex, responseCandidateId }) => snapshotStore.saveTurnSnapshot({
      sessionPath: resolveSessionPath(projectName, sessionId), stage: 'completed', queryEntryIndex: requestIndex,
      responseCandidateId,
    }),
    restoreFailedExecution: ({ projectName, sessionId, requestIndex }) => snapshotStore.restoreTurnSnapshot({
      sessionPath: resolveSessionPath(projectName, sessionId), stage: 'base', queryEntryIndex: requestIndex,
      sessionExecutionLockHeld: true,
    }),
    activeSessionRegistry: conversationWorkflowRegistry,
  });
  return Object.freeze({ projectStore, sessionStore, sessionApplication, conversationApplication, sessionExecutionStore,
    snapshotManagementApplication, sessionRecoveryApplication, workflowApplication, conversationWorkflowApplication,
    getCompletionConfig, dispose: async () => { if (ownsSdkTokenizer) await sdkTokenizer.dispose?.(); } });
}
