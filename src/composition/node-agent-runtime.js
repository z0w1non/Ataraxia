import { randomBytes, randomUUID } from 'node:crypto';
import * as fsPromises from 'node:fs/promises';
import { createWorkspaceMediaFilePort } from '../platform/workspace-media-file-port.js';
import { createProjectStore } from '../application/project-store.js';
import { createSessionStore } from '../application/session-store.js';
import { createConversationStore } from '../application/conversation-store.js';
import { createConversationReferenceBackground, observeConversationReferenceChanges, observeReferenceIndexLifetime } from '../application/conversation-reference-background.js';
import { createConversationApplication } from '../application/conversation-application.js';
import { createConversationWorkflowApplication } from '../application/conversation-workflow-application.js';
import { createProjectKnowledgeNoteStore } from '../application/project-knowledge-note-store.js';
import { createKnowledgeNoteRetrievalApplication } from '../application/knowledge-note-retrieval-application.js';
import { createSessionApplication } from '../application/session-application.js';
import { createSessionExecutionStore } from '../application/session-execution-store.js';
import { createSessionTaskRoleDefinitions } from '../application/session-task-template.js';
import { createSessionSnapshotStore } from '../application/session-snapshot-store.js';
import { matchesSessionTurnSnapshotReference } from '../domain/session-snapshot.js';
import { createSessionSnapshotManagementApplication } from '../application/session-snapshot-management.js';
import { createSessionRecoveryManagementApplication } from '../application/session-recovery-management.js';
import { createModelSettingsApplication, validateModelRequestParameters } from '../application/model-settings-application.js';
import { resolveModelsDirectory } from '../platform/models-directory.js';
import { migrateKoboldCppConfig } from '../application/koboldcpp-config-migration.js';
import { getRoleContracts } from './role-contract-loader.js';
import { createModelParameterPresetApplication } from '../application/model-parameter-preset-application.js';
import { createSessionModelParameterPresetApplication } from '../application/session-model-parameter-preset-application.js';
import { createAgentProfileApplication } from '../application/agent-profile-application.js';
import { createAgentProfileStore } from '../application/agent-profile-store.js';
import { createConfigurationSettingReferenceApplication } from '../application/configuration-setting-reference.js';
import { createStructuredStateApplication } from '../application/structured-state-application.js';
import { createSessionGoalApplication } from '../application/session-goal-application.js';
import { createSessionGoalControlApplication } from '../application/session-goal-control-application.js';
import { createSessionGoalEvidenceAdapter } from '../application/session-goal-evidence-adapter.js';
import { createSessionGoalWorkspaceCollector } from '../application/session-goal-workspace-collector.js';
import { createSessionGoalEvaluationApplication } from '../application/session-goal-evaluation-application.js';
import { createSessionGoalControlExecutionApplication } from '../application/session-goal-control-execution-application.js';
import { createSessionGoalContinuationApplication } from '../application/session-goal-continuation-application.js';
import { createSessionGoalEvidenceBindingsApplication } from '../application/session-goal-evidence-bindings-application.js';
import { createSessionGoalInstructionsApplication } from '../application/session-goal-instructions-application.js';
import { createSessionGoalModelRouteApplication } from '../application/session-goal-model-route-application.js';
import { createScopedModelParameters } from '../application/scoped-model-parameters.js';
import { validateWorkflowBudgetSettings } from '../domain/workflow-request-budget.js';
import { createStructuredStateStore } from '../application/structured-state-store.js';
import { createAgentPermissionApplication } from '../application/agent-permission-application.js';
import { createAgentPermissionStore } from '../application/agent-permission-store.js';
import { validateCommandPolicy } from '../domain/command-policy.js';
import { resolveInterfaceLocaleName } from '../domain/interface-language.js';
import { createAgentWorkflowRuntime } from './agent-workflow-runtime.js';
import { createCompletionHttpAdapter } from '../platform/completion-http-adapter.js';
import { createLmStudioSdkTokenizerAdapter } from '../platform/lmstudio-sdk-tokenizer-adapter.js';
import { createLocalModelTokenCountAdapter } from '../platform/local-model-token-count-adapter.js';
import { createModelCompletionConfig } from '../platform/model-completion-config.js';
import { createConfiguredRolePromptResolver } from '../platform/role-prompt-resolver.js';
import { createRoleExecutionApplication, resolveConfiguredCoreGeneration } from '../application/role-execution-application.js';
import { createSessionWorkspaceResolver } from '../platform/session-workspace-resolver.js';
import { createWorkspaceChangeAdapter } from '../platform/workspace-change-adapter.js';
import { createWorkspaceExecutionApplication } from '../application/workspace-execution-application.js';
import { createNodeProcessRunner } from '../platform/node-process-runner.js';
import { createPdfTextExtractor } from '../platform/pdf-text-extractor.js';
import { createEpubTextExtractor } from '../platform/epub-text-extractor.js';
import { createWorkspaceEmbeddingPort } from '../platform/workspace-embedding-port.js';
import { createConversationReferenceIndexStore, createWorkspaceReferenceIndexStore } from '../platform/workspace-reference-index-store.js';
import { createWorkspaceReferenceIndexApplication } from '../application/workspace-reference-index-application.js';
import { createWorkspaceIndexManagement } from '../application/workspace-index-management.js';
import { createRagSettingsApplication } from '../application/rag-settings-application.js';
import { hashUtf8Sha256 } from '../platform/node-sha256.js';
import { createNodeBoundedRegexMatcher } from '../platform/node-bounded-regex-matcher.js';
import { createNodeCommandRegexMatcher } from '../platform/node-command-regex-matcher.js';
import { createNodeSessionExecutionLock } from '../platform/node-session-execution-lock.js';
import { createNodeProjectMutationLock } from '../platform/node-project-mutation-lock.js';
import { checkLocalWebModel, createLocalWebExecutionGuard } from '../application/local-web-execution-guard.js';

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
  getMaxWorkflowRoles: getMaxWorkflowRolesAdapter, resolveCoreGenerationConfig = resolveConfiguredCoreGeneration,
  now = () => new Date(), monotonicNow = () => performance.now(), createId = randomUUID, restrictedLocalWeb = false,
  verifyUserIntent, verifyGoalControlIntent } = {}) {
  if (typeof userDataRoot !== 'string' || !userDataRoot || typeof repositoryRoot !== 'string' || !repositoryRoot
      || typeof configurationPath !== 'string' || !configurationPath
      || !applicationConfig || typeof applicationConfig !== 'object' || Array.isArray(applicationConfig)
      || typeof fileSystem?.readJson !== 'function' || typeof fileSystem?.writeJsonAtomically !== 'function'
      || typeof paths?.resolveProjectPath !== 'function' || typeof logger?.write !== 'function'
      || typeof workflowLogger?.write !== 'function'
      || typeof sendCompletion !== 'function' || typeof now !== 'function' || typeof monotonicNow !== 'function' || typeof createId !== 'function') {
    throw new TypeError('Node agent runtime composition inputs are incomplete.');
  }
  const pathApi = paths.pathApi;
  if (typeof pathApi?.join !== 'function' || typeof pathApi?.resolve !== 'function'
      || typeof pathApi?.dirname !== 'function' || typeof pathApi?.isAbsolute !== 'function') {
    throw new TypeError('Node agent runtime requires the injected Node path API.');
  }
  const configurationRoot = pathApi.dirname(configurationPath);
  const defaults = await fileSystem.readJson(pathApi.join(repositoryRoot, 'config.json'));
  const roleContracts = getRoleContracts({ role_contracts: applicationConfig.role_contracts ?? defaults.role_contracts });
  const projectRoot = pathApi.join(userDataRoot, 'projects');
  let conversationReferenceBackground;
  const localeName = resolveInterfaceLocaleName(applicationConfig.interface_language ?? 'Japanese');
  const locale = await fileSystem.readJson(pathApi.join(repositoryRoot, 'locales', `${localeName}.json`));
  const settingReferenceLocales = await fileSystem.readJson(pathApi.join(repositoryRoot, 'locales', 'configuration-setting-reference.json'));
  const configurationSettingReferenceApplication = createConfigurationSettingReferenceApplication({
    getCatalog: () => settingReferenceLocales[applicationConfig.interface_language ?? 'Japanese'],
    getCurrent: () => applicationConfig,
    getDefaults: () => defaults,
  });
  const snapshotStore = createSessionSnapshotStore({ fileSystem, paths, now, createId, hashText: hashUtf8Sha256 });
  const acquireProjectMutationLock = createNodeProjectMutationLock({ root: projectRoot, pathApi });
  const projectStore = observeReferenceIndexLifetime(createProjectStore({ root: projectRoot, fileSystem, paths,
    acquireProjectMutationLock }), () => conversationReferenceBackground, () => workspaceIndexManagement);
  const activeSessionRegistry = new Set();
  const conversationWorkflowRegistry = new Set();
  const sessionActivityKey = (projectName, sessionId) => `${projectName.toLowerCase()}\0${sessionId}`;
  const isSessionBusy = ({ projectName, sessionId }) => activeSessionRegistry.has(sessionActivityKey(projectName, sessionId))
    || conversationWorkflowRegistry.has(sessionActivityKey(projectName, sessionId));
  const resolveSessionPath = (projectName, sessionId) => paths.resolveSessionPath(
    paths.resolveSessionRoot(paths.resolveProjectPath(projectRoot, projectName)), sessionId);
  const acquireSessionExecutionLock = createNodeSessionExecutionLock({
    pathApi,
    resolveSessionPath,
    acquireProjectMutationLock,
  });
  const sessionStore = createSessionStore({ root: projectRoot, fileSystem, paths, roleContracts, snapshotStore,
    validateParameterPreset: validateModelRequestParameters, activeSessionRegistry, acquireSessionExecutionLock,
    acquireProjectMutationLock, locale, now, createId });
  const snapshotManagementApplication = createSessionSnapshotManagementApplication({
    resolveSessionPath: (projectName, sessionId) => paths.resolveSessionPath(
      paths.resolveSessionRoot(paths.resolveProjectPath(projectRoot, projectName)), sessionId),
    snapshotStore,
    isSessionBusy,
    acquireSessionExecutionLock,
  });
  const sessionApplication = createSessionApplication(observeReferenceIndexLifetime(sessionStore, () => conversationReferenceBackground, () => workspaceIndexManagement),
    { createBranchId: randomUUID });
  const sessionExecutionStore = createSessionExecutionStore({ root: projectRoot, fileSystem, paths });
  const conversationStore = createConversationStore({ root: projectRoot, fileSystem, paths, now, createId, hashText: hashUtf8Sha256 });
  const observedConversationStore = observeConversationReferenceChanges(conversationStore, () => conversationReferenceBackground);
  const conversationApplication = createConversationApplication(observedConversationStore, {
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

  const initialModelsDirectory = resolveModelsDirectory({ pathApi, defaultDirectory: pathApi.join(userDataRoot, 'models') });
  if (initialModelsDirectory) {
    for (const key of ['model_directories', 'transcription_model_directories', 'embedding_model_directories']) {
      defaults.koboldcpp.paths[key] = [initialModelsDirectory];
    }
  }
  const legacyModelSettingsPath = resolveConfiguredPath(pathApi, configurationRoot,
    applicationConfig.koboldcpp_settings_path, 'koboldcpp-settings.json');
  let legacyModelSettings;
  if (!Object.hasOwn(applicationConfig, 'koboldcpp')) {
    try { legacyModelSettings = await fileSystem.readJson(legacyModelSettingsPath); }
    catch (error) { if (error?.code !== 'ENOENT') throw error; }
  }
  const oldModelPaths = applicationConfig.koboldcpp?.paths;
  const missingModelDirectories = oldModelPaths && ['model_directories', 'transcription_model_directories', 'embedding_model_directories'].some((key) => !Object.hasOwn(oldModelPaths, key));
  const configMigration = migrateKoboldCppConfig({ defaults, savedConfiguration: applicationConfig,
    legacySettings: legacyModelSettings });
  for (const key of Object.keys(applicationConfig)) delete applicationConfig[key];
  Object.assign(applicationConfig, configMigration.configuration);
  const persistConfigurationMigration = async () => {
    if (restrictedLocalWeb) return;
    if (!configMigration.needsPersist && !missingModelDirectories) return;
    await fileSystem.ensureDirectory(configurationRoot);
    await fileSystem.writeJsonAtomically(configurationPath, applicationConfig);
    if (configMigration.importedLegacySettings || configMigration.removedLegacyPath) {
      const defaultLegacySettingsPath = pathApi.resolve(userDataRoot, 'koboldcpp-settings.json');
      if (pathApi.resolve(legacyModelSettingsPath) === defaultLegacySettingsPath) {
        const legacyFile = await fileSystem.inspectPath(legacyModelSettingsPath);
        if (legacyFile?.isFile && !legacyFile.isSymbolicLink) await fileSystem.deleteFile(legacyModelSettingsPath);
      }
    }
  };
  if (configMigration.legacyModelParameterPresetData === null) await persistConfigurationMigration();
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
  const parameterPresetCatalog = applicationConfig.model_parameter_presets;
  const userPresetPath = pathApi.join(userDataRoot, 'model-parameter-presets.json');
  let userPresetData;
  try { userPresetData = await fileSystem.readJson(userPresetPath); }
  catch (error) { if (error?.code !== 'ENOENT') throw error; userPresetData = { schema_version: 1, active_preset_id: '', presets: [], overrides: [] }; }
  const modelParameterPresetApplication = createModelParameterPresetApplication({
    settings: modelSettings, builtIns: parameterPresetCatalog.presets, userData: userPresetData,
    legacyPresetData: configMigration.legacyModelParameterPresetData ?? undefined,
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
  await modelParameterPresetApplication.ready();
  if (configMigration.legacyModelParameterPresetData !== null) await persistConfigurationMigration();
  const sessionModelParameterPresetApplication = createSessionModelParameterPresetApplication({
    sessionStore, modelParameterPresetApplication, validateParameters: validateModelRequestParameters,
  });
  const scopedModelParameters = createScopedModelParameters({
    readProject: project => projectStore.getPromptVersionMetadata(project),
    readSession: (project, session) => sessionStore.getPromptVersionMetadata(project, session),
    mutateProject: (project, mutate) => projectStore.mutatePromptVersionMetadata(project, mutate),
    mutateSession: (project, session, mutate) => sessionStore.mutatePromptVersionMetadata(project, session, mutate),
  });
  const profileStore = createAgentProfileStore({ filePath: pathApi.join(userDataRoot, 'agent-profiles.json'), fileSystem });
  const structuredStore = createStructuredStateStore({ filePath: pathApi.join(userDataRoot, 'structured-states.json'), fileSystem });
  const structuredStateApplication = createStructuredStateApplication({
    loadCatalog: () => structuredStore.load(), saveCatalog: (value) => structuredStore.save(value),
    getSession: (...args) => sessionStore.getSessionStructuredState(...args),
    mutateSession: (...args) => sessionStore.mutateSessionStructuredState(...args),
  });
  const agentProfileApplication = createAgentProfileApplication({
    loadCatalog: () => profileStore.load(), saveCatalog: (catalog) => profileStore.save(catalog),
    getSessionSelection: (...args) => sessionStore.getAgentProfileSelection(...args),
    setSessionSelection: (...args) => sessionStore.setAgentProfileSelection(...args),
    getProjectSettings: (...args) => projectStore.getProjectSettings(...args),
    setProjectSelection: (...args) => projectStore.setDefaultAgentProfile(...args),
    hashText: hashUtf8Sha256,
  });

  const resolveSystemPrompt = createConfiguredRolePromptResolver({ getConfiguration: () => applicationConfig,
    repositoryRoot, userDataRoot, pathApi, fileSystem, paths });
  const ownsSdkTokenizer = !tokenizeWithSdk;
  const sdkTokenizer = tokenizeWithSdk ?? createLmStudioSdkTokenizerAdapter({ pathApi });
  const countTokensPort = countTokensAdapter ?? createLocalModelTokenCountAdapter({ tokenizeWithSdk: sdkTokenizer });
  const countTokens = restrictedLocalWeb ? (config, ...args) => {
    checkLocalWebModel(config);
    return countTokensPort(config, ...args);
  } : countTokensPort;
  if (typeof countTokens !== 'function') throw new TypeError('Node agent runtime token counter must be a function.');
  const executeRole = createRoleExecutionApplication({ resolveSystemPrompt, sendCompletion: restrictedLocalWeb
    ? (config, ...args) => { checkLocalWebModel(config); return sendCompletion(config, ...args); } : sendCompletion, countTokens, monotonicNow,
    resolveCoreGenerationConfig,
    onCoreParameterResolution: (details) => {
      try { Promise.resolve(workflowLogger.write('core-parameter-resolution', details)).catch(() => {}); } catch {}
    } });
  const harnessSettings = applicationConfig.agent_harness;
  const commandSettings = validateCommandPolicy(harnessSettings);
  const workspaceResolver = createSessionWorkspaceResolver({ root: projectRoot, fileSystem, paths });
  const workspaceChanges = createWorkspaceChangeAdapter({ fileSystem, paths,
    extractPdfText: createPdfTextExtractor(), extractEpubText: createEpubTextExtractor() });
  const ragSettingsApplication = createRagSettingsApplication({ defaults: harnessSettings.workspace,
    getProject: async (name) => (await projectStore.getProjectSettings(name)).rag_settings,
    getSession: sessionStore.getSessionRagSettings,
    saveProject: async (name, value) => {
      await projectStore.setProjectRagSettings(name, value);
      await workspaceIndexManagement.stopProject(name);
      await conversationReferenceBackground.stopProject(name);
    },
    saveSession: async (name, id, value) => {
      await sessionStore.setSessionRagSettings(name, id, value);
      await workspaceIndexManagement.stop({ projectName: name, sessionId: id });
      await conversationReferenceBackground.stop({ projectName: name, sessionId: id });
    } });
  const getEmbeddingProfile = async () => {
    if (restrictedLocalWeb) return null;
    const settings = modelSettingsApplication.getSettings();
    const profile = settings.connection_profiles.find((item) => item.id === settings.active_connection_profile_id);
    return profile?.embedding_model_id ? profile : null;
  };
  const embedWorkspaceTexts = createWorkspaceEmbeddingPort();
  conversationReferenceBackground = createConversationReferenceBackground({
    getConversation: conversationStore.getConversation,
    getSettings: async (name, id) => (await ragSettingsApplication.get(name, id)).effective,
    store: createConversationReferenceIndexStore({ root: projectRoot, paths, fileSystem }),
    hashText: hashUtf8Sha256, getEmbeddingProfile,
    embed: (texts, profile, options) => embedWorkspaceTexts(profile, texts, options),
    onStatus: (event) => logger.write('conversation-reference-index', event),
  });
  const referenceIndex = createWorkspaceReferenceIndexApplication({ hashText: hashUtf8Sha256,
    store: createWorkspaceReferenceIndexStore({ root: projectRoot, paths, fileSystem }) });
  const workspaceIndexManagement = createWorkspaceIndexManagement({ hashText: hashUtf8Sha256, index: referenceIndex,
    getTask: async (name, id) => (await sessionExecutionStore.getExecutionData(name, id)).task,
    resolveWorkspace: workspaceResolver, readFiles: workspaceChanges.readWorkspaceReferenceFiles,
    getSettings: async (name, id) => ({ ...harnessSettings.workspace, ...(await ragSettingsApplication.get(name, id)).effective }) });
  const permissionPath = pathApi.join(userDataRoot, 'agent-permissions.json');
  let agentPermissions;
  const agentPermissionStore = createAgentPermissionStore({
    read: () => fileSystem.readJson(permissionPath),
    write: (value) => fileSystem.writeJsonAtomically(permissionPath, value),
    onChange: () => agentPermissions.invalidate(),
    auditChange: (phase, before, after) => workflowLogger.write('agent-permission-settings', {
      phase, before: hashUtf8Sha256(JSON.stringify(before)), after: hashUtf8Sha256(JSON.stringify(after)),
    }),
  });
  agentPermissions = createAgentPermissionApplication({
    loadPolicies: (context) => agentPermissionStore.layers(context),
    now: () => now().getTime(), createId, hashText: hashUtf8Sha256,
    audit: (event) => workflowLogger.write('agent-permission', event),
  });
  let sessionGoalContinuation;
  const unavailableGoalPort = async () => {
    throw Object.assign(new Error('Trusted goal execution resources are unavailable.'), { code: 'GOAL_RESOURCE_UNAVAILABLE' });
  };
  const goalModelRoute = createSessionGoalModelRouteApplication({
    monotonicNow, hashText: hashUtf8Sha256,
    getWorkflowBudgetSettings: () => applicationConfig.workflow_budget,
    async getCompletionConfig({ project, session, signal }) {
      signal?.throwIfAborted();
      if (restrictedLocalWeb) return unavailableGoalPort();
      const config = { ...modelSettingsApplication.getCompletionConfig(),
        core_workflow_enabled: applicationConfig.core_workflow_enabled !== false };
      const selection = await sessionModelParameterPresetApplication.getSnapshot(project, session);
      signal?.throwIfAborted();
      const resolved = await scopedModelParameters.resolve({ project, session, config, sessionPreset: selection });
      signal?.throwIfAborted();
      return resolved.config;
    },
  });
  const sessionGoalControlApplication = createSessionGoalControlApplication({
    getSession: (...args) => sessionStore.getSessionGoalControl(...args),
    mutateSession: (...args) => sessionStore.mutateSessionGoalControl(...args),
    agentPermissions, now: () => now().getTime(), hashText: hashUtf8Sha256,
    checkRequestBudget: goalModelRoute.checkRequestBudget, verifyUserIntent: verifyGoalControlIntent,
    onCancel: (project, session) => sessionGoalContinuation?.cancel(project, session),
  });
  const sessionGoalApplication = createSessionGoalApplication({
    getSession: (...args) => sessionStore.getSessionGoal(...args),
    mutateSession: (...args) => sessionStore.mutateSessionGoal(...args),
    agentPermissions, verifyUserIntent, hashText: hashUtf8Sha256,
    onGoalChanged: (...args) => sessionGoalControlApplication.cancel(...args),
  });
  async function beforeGoalEvidenceChange(project, session) {
      if (restrictedLocalWeb) return unavailableGoalPort();
      await sessionGoalContinuation?.cancelAndWait(project, session);
      const current = await sessionGoalControlApplication.get(project, session);
      if (current && ['ready', 'running'].includes(current.status)) {
        await sessionGoalControlApplication.stop(project, session,
          { goalRevision: current.goal_revision, controlRevision: current.revision });
      }
  }
  const goalEvidenceBindings = createSessionGoalEvidenceBindingsApplication({
    getGoal: (...args) => sessionStore.getSessionGoal(...args),
    mutateSessionGoal: (...args) => sessionStore.mutateSessionGoal(...args), hashText: hashUtf8Sha256,
    beforeChange: beforeGoalEvidenceChange,
  });
  const goalInstructions = createSessionGoalInstructionsApplication({
    getGoal: (...args) => sessionStore.getSessionGoal(...args),
    mutateSessionGoal: (...args) => sessionStore.mutateSessionGoal(...args), hashText: hashUtf8Sha256,
    beforeChange: beforeGoalEvidenceChange,
  });
  const workspaceExecution = createWorkspaceExecutionApplication({
    agentPermissions,
    monotonicNow,
    getReferenceSettings: async (name, id) => (await ragSettingsApplication.get(name, id)).effective,
    referenceIndex,
    workspaceMediaFilePort: createWorkspaceMediaFilePort({ paths,
      showOpenDialog: async () => { throw new Error('File selection is unavailable in the CLI.'); },
      fileSystem: { realpath: (path) => fsPromises.realpath(path), lstat: (path) => fsPromises.lstat(path),
        readFile: (path) => fsPromises.readFile(path), listEntries: (path) => fileSystem.listEntries(path) },
    }),
    resolveWorkspace: workspaceResolver,
    paths,
    workspaceChanges,
    workspaceSettings: harnessSettings.workspace, commandSettings,
    processRunner: createNodeProcessRunner(), testCommandRegex: createNodeCommandRegexMatcher(), hashText: hashUtf8Sha256,
    getEmbeddingProfile,
    embedWorkspaceTexts,
    getConversationEvidence: conversationReferenceBackground.getEvidence,
    getKnowledgeEvidence: knowledgeNoteRetrievalApplication.getEvidenceForRole,
    onUnsupportedReferenceExtensions: (event) => logger.write('workspace-reference-unsupported-formats', event),
    onReferenceExtractionFailures: (event) => logger.write('workspace-reference-extraction-failed', event),
    onReferenceEmbeddingFallback: (event) => logger.write('workspace-reference-embedding-fallback', event),
  });
  const goalCollector = createSessionGoalWorkspaceCollector({
    getGoal: (...args) => sessionStore.getSessionGoal(...args),
    getExecutionData: (...args) => sessionExecutionStore.getExecutionData(...args),
    loadBindings: restrictedLocalWeb ? unavailableGoalPort : goalEvidenceBindings.loadBindings,
    resolveWorkspace: workspaceResolver, workspaceChanges, agentPermissions, hashText: hashUtf8Sha256, createRequestId: createId,
  });
  const goalEvidence = createSessionGoalEvidenceAdapter({
    getGoal: (...args) => sessionStore.getSessionGoal(...args),
    mutateSessionGoal: (...args) => sessionStore.mutateSessionGoal(...args),
    hashText: hashUtf8Sha256, collectVerifiedEvidence: goalCollector.collect, verifyCollectedEvidence: goalCollector.verifyCurrent,
  });
  const goalEvaluation = createSessionGoalEvaluationApplication({
    getGoal: (...args) => sessionStore.getSessionGoal(...args), loadEvidence: goalEvidence.loadEvidence,
    commitAssessment: goalEvidence.commitAssessment, agentPermissions,
  });
  const goalRoleExecution = createSessionGoalControlExecutionApplication({
    executeRole, agentPermissions, hashText: hashUtf8Sha256,
    async loadSnapshot(project, session, signal) {
      const goalState = await sessionStore.getSessionGoal(project, session);
      if (!goalState?.goal) throw new Error('Session goal is required.');
      const evidence = await goalEvidence.loadEvidence(project, session, goalState.revision, signal);
      return { ...evidence, goalState };
    },
    resolveModel: goalModelRoute.resolveModel,
  });
  const webGuard = restrictedLocalWeb ? createLocalWebExecutionGuard(workspaceExecution) : null;
  const workflowSettings = applicationConfig.workflow_settings;
  const getMaxWorkflowRoles = getMaxWorkflowRolesAdapter ?? (async () => applicationConfig.workflow_settings.max_workflow_roles);
  const workflowApplication = createAgentWorkflowRuntime({
    resolveSystemPrompt,
    sessionTaskRoleDefinitions: createSessionTaskRoleDefinitions({ roleContracts, locale }),
    sessionExecutionStore, sessionStore, projectStore, conversationApplication, sessionModelParameterPresetApplication, agentProfileApplication,
    structuredStateApplication,
    configurationSettingReferenceApplication,
    activeSessionRegistry, acquireSessionExecutionLock,
    validateModelParameters: validateModelRequestParameters, executeRole, maxWorkflowRoles: workflowSettings.max_workflow_roles,
    getMaxWorkflowRoles,
    createRequestId: () => randomBytes(16).toString('hex'), createWorkflowRunId: () => randomBytes(16).toString('hex'),
    hashText: hashUtf8Sha256,
    now, monotonicNow, countTokens, commandSettings, workspaceExecution: webGuard ? { ...workspaceExecution,
      validateStageResult: webGuard.validateStageResult, commitStageResult: webGuard.commitStageResult,
      getAllowedCommands: () => [] } : workspaceExecution, logger, workflowLogger,
  });
  const sessionRecoveryApplication = createSessionRecoveryManagementApplication({
    recoverRequestTransaction: (...args) => conversationStore.recoverRequestTransaction(...args),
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
    applyStructuredState: (...args) => structuredStateApplication.applyWorkflow(...args),
    now: monotonicNow,
    conversationApplication,
    takeGoalBudget: goalModelRoute.takeWorkflowBudgetUsage,
    onUserRequest: ({ projectName, sessionId }) => sessionGoalContinuation?.cancelAndWait(projectName, sessionId),
    authorizeGoalDispatch: ({ projectName: project, sessionId: session, requestId, goalRevision, controlRevision, signal }) =>
      sessionGoalControlApplication.authorizeDispatch({ project, session, requestId, goalRevision, controlRevision, signal }),
    acquireSessionExecutionLock,
    executeWorkflow: async (input, lockHeld, handoff) => {
      if (handoff) {
        if (!lockHeld) throw new Error('Goal workflow requires the session execution lock.');
        return workflowApplication.withGoalBudgetWithExecutionLockHeld({ ...input, config: handoff.config }, handoff);
      }
      const sessionPreset = await sessionModelParameterPresetApplication.getSnapshot(input.projectName, input.sessionId);
      const { config } = await scopedModelParameters.resolve({ project: input.projectName, session: input.sessionId,
        config: getCompletionConfig(), sessionPreset, request: input.requestParameters, seedOffset: input.generationSeedOffset });
      return (lockHeld ? workflowApplication.withExecutionLockHeld : workflowApplication)({
        ...input, config: { ...config,
          core_workflow_enabled: input.answerOnly ? false : applicationConfig.core_workflow_enabled !== false },
      });
    },
    canContinueReporter: workflowApplication.canContinueReporter,
    captureBaseSnapshot: restrictedLocalWeb ? undefined : ({ projectName, sessionId, request, requestIndex }) => snapshotStore.saveTurnSnapshot({
      sessionPath: resolveSessionPath(projectName, sessionId), stage: 'base', queryBody: request, queryEntryIndex: requestIndex,
    }),
    hasBaseSnapshot: async ({ projectName, sessionId, requestIndex }) => Boolean(await snapshotStore.getTurnSnapshot({
      sessionPath: resolveSessionPath(projectName, sessionId), queryEntryIndex: requestIndex, stage: 'base',
    })),
    isAtBaseSnapshot: ({ projectName, sessionId, requestIndex }) => snapshotStore.isAtBaseSnapshot({
      sessionPath: resolveSessionPath(projectName, sessionId), queryEntryIndex: requestIndex,
    }),
    captureCompletedSnapshot: restrictedLocalWeb ? undefined : ({ projectName, sessionId, requestIndex, responseCandidateId }) => snapshotStore.saveTurnSnapshot({
      sessionPath: resolveSessionPath(projectName, sessionId), stage: 'completed', queryEntryIndex: requestIndex,
      responseCandidateId,
    }),
    hasRegeneratedCandidateSnapshot: async ({ projectName, sessionId, requestIndex, candidateId, manifestName, snapshotRevision }) => {
      const snapshot = await snapshotStore.getTurnSnapshot({ sessionPath: resolveSessionPath(projectName, sessionId),
        stage: 'completed', queryEntryIndex: requestIndex, candidateId });
      return matchesSessionTurnSnapshotReference(snapshot, manifestName, snapshotRevision);
    },
    restoreFailedExecution: ({ projectName, sessionId, requestIndex }) => snapshotStore.restoreTurnSnapshot({
      sessionPath: resolveSessionPath(projectName, sessionId), stage: 'base', queryEntryIndex: requestIndex,
      sessionExecutionLockHeld: true,
    }),
    restoreRegeneratedExecution: async ({ projectName, sessionId, requestIndex, previousConversation,
      previousCandidateId, baseSnapshotCaptured }) => {
      const sessionPath = resolveSessionPath(projectName, sessionId);
      if (baseSnapshotCaptured) {
        await snapshotStore.restoreTurnSnapshot({ sessionPath, stage: 'base', queryEntryIndex: requestIndex,
          sessionExecutionLockHeld: true });
      }
      await conversationApplication.restoreConversation(projectName, sessionId, previousConversation);
      await snapshotStore.restoreTurnSnapshot({ sessionPath, stage: 'completed', queryEntryIndex: requestIndex,
        candidateId: previousCandidateId, sessionExecutionLockHeld: true });
    },
    activeSessionRegistry: conversationWorkflowRegistry,
  });
  sessionGoalContinuation = createSessionGoalContinuationApplication({
    getGoal: (...args) => sessionStore.getSessionGoal(...args),
    getHead: (...args) => conversationApplication.getConversationHead(...args),
    refreshEvidence: goalEvidence.refreshEvidence, loadEvidence: goalEvidence.loadEvidence,
    verifyEvidence: goalEvidence.verifyEvidence, recordAssessment: goalEvaluation.record,
    proposeRole: goalRoleExecution.propose, runConversation: conversationWorkflowApplication.runGoalRequest,
    createId, control: sessionGoalControlApplication, closeRequest: goalModelRoute.closeRequest,
  });
  const runningGoals = new Map();
  const goalLocation = (project, session) => JSON.stringify([project, session]);
  function runGoal(project, session) {
    const location = goalLocation(project, session);
    if (runningGoals.has(location)) return runningGoals.get(location);
    const execution = sessionGoalContinuation.run({ project, session }).finally(() => {
      if (runningGoals.get(location) === execution) runningGoals.delete(location);
    });
    runningGoals.set(location, execution);
    return execution;
  }
  function hasGoalBudgetSettings() {
    try { validateWorkflowBudgetSettings(applicationConfig.workflow_budget); return true; }
    catch { return false; }
  }
  async function resumeGoal(project, session, expected) {
    if (restrictedLocalWeb || !hasGoalBudgetSettings()) return unavailableGoalPort();
    await sessionGoalControlApplication.resume(project, session, expected);
    return runGoal(project, session);
  }
  // Restart only explicitly configured goal runtimes. Hold the session lock
  // while updating persisted state so another process cannot be interrupted.
  if (!restrictedLocalWeb && hasGoalBudgetSettings()) {
    for (const project of await projectStore.listProjectNames()) {
      for (const { id: session } of await sessionStore.listSessions(project)) {
        const goal = await sessionStore.getSessionGoal(project, session);
        if (!goal?.goal || !goal.progress?.goal_control) continue;
        let release;
        try {
          release = await acquireSessionExecutionLock({ projectName: project, sessionId: session });
          const current = await sessionGoalControlApplication.get(project, session);
          const restarted = await sessionGoalControlApplication.onRestart(project, session,
            { goalRevision: current.goal_revision, controlRevision: current.revision });
          if (restarted.status === 'ready') {
            // The workflow acquires its own lock after this restart check.
            await release(); release = undefined;
            void runGoal(project, session).catch(error => {
              try { Promise.resolve(logger.write('session-goal-restart-failed', { code: error?.code ?? 'FAILED' })).catch(() => {}); } catch {}
            });
          }
        } catch (error) {
          if (error?.code !== 'WORKFLOW_ALREADY_RUNNING') {
            try { await logger.write('session-goal-restart-failed', { code: error?.code ?? 'FAILED' }); } catch {}
          }
        } finally { if (release) await release(); }
      }
    }
  }
  return Object.freeze({ projectStore, sessionStore, sessionApplication, conversationApplication, sessionExecutionStore,
    snapshotManagementApplication, sessionRecoveryApplication, workflowApplication, conversationWorkflowApplication,
    conversationReferenceBackground, workspaceIndexManagement, agentPermissions, agentPermissionStore, sessionGoalApplication,
    sessionGoalControlApplication, goalEvidenceBindings, goalInstructions, resumeGoal,
    getCompletionConfig, dispose: async () => {
      const goals = [...runningGoals.entries()];
      await Promise.all(goals.map(([location]) => sessionGoalContinuation.cancelAndWait(...JSON.parse(location))));
      await Promise.allSettled(goals.map(([, execution]) => execution));
      await sessionGoalControlApplication.dispose();
      goalModelRoute.dispose();
      agentPermissions.invalidate();
      await workspaceIndexManagement.dispose();
      await conversationReferenceBackground.dispose();
      if (ownsSdkTokenizer) await sdkTokenizer.dispose?.();
    } });
}
