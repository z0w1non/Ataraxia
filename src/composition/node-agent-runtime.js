import path from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { createProjectStore } from '../application/project-store.js';
import { createSessionStore } from '../application/session-store.js';
import { createConversationStore } from '../application/conversation-store.js';
import { createConversationApplication } from '../application/conversation-application.js';
import { createProjectKnowledgeNoteStore } from '../application/project-knowledge-note-store.js';
import { createKnowledgeNoteRetrievalApplication } from '../application/knowledge-note-retrieval-application.js';
import { createSessionApplication } from '../application/session-application.js';
import { createSessionExecutionStore } from '../application/session-execution-store.js';
import { createSessionSnapshotStore } from '../application/session-snapshot-store.js';
import { createModelSettingsApplication, validateModelRequestParameters } from '../application/model-settings-application.js';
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

async function readOrFallback(fileSystem, selectedPath, fallbackPath) {
  try { return await fileSystem.readJson(selectedPath); }
  catch (error) { if (error?.code !== 'ENOENT') throw error; return fileSystem.readJson(fallbackPath); }
}

function resolveConfiguredPath(configurationRoot, configured, fallbackName) {
  if (typeof configured !== 'string' || !configured.trim()) return path.join(configurationRoot, fallbackName);
  return path.isAbsolute(configured) ? path.resolve(configured) : path.resolve(configurationRoot, configured);
}

export async function createNodeAgentRuntime({ userDataRoot, repositoryRoot, configurationPath,
  applicationConfig, fileSystem, paths, logger, platform = process.platform,
  sendCompletion = createCompletionHttpAdapter(), tokenizeWithSdk, countTokens: countTokensAdapter,
  now = () => new Date(), createId = randomUUID } = {}) {
  if (typeof userDataRoot !== 'string' || !userDataRoot || typeof repositoryRoot !== 'string' || !repositoryRoot
      || typeof configurationPath !== 'string' || !configurationPath
      || !applicationConfig || typeof applicationConfig !== 'object' || Array.isArray(applicationConfig)
      || typeof fileSystem?.readJson !== 'function' || typeof fileSystem?.writeJsonAtomically !== 'function'
      || typeof paths?.resolveProjectPath !== 'function' || typeof logger?.write !== 'function'
      || typeof sendCompletion !== 'function' || typeof now !== 'function' || typeof createId !== 'function') {
    throw new TypeError('Node agent runtime composition inputs are incomplete.');
  }
  const configurationRoot = path.dirname(configurationPath);
  const projectRoot = path.join(userDataRoot, 'projects');
  const roleContracts = await fileSystem.readJson(path.join(repositoryRoot, 'configs', 'role-contracts.json'));
  const localeName = resolveInterfaceLocaleName(applicationConfig.interface_language ?? 'Japanese');
  const locale = await fileSystem.readJson(path.join(repositoryRoot, 'locales', `${localeName}.json`));
  const snapshotStore = createSessionSnapshotStore({ fileSystem, paths, createId });
  const projectStore = createProjectStore({ root: projectRoot, fileSystem, paths });
  const activeSessionRegistry = new Set();
  const sessionStore = createSessionStore({ root: projectRoot, fileSystem, paths, roleContracts, snapshotStore,
    validateParameterPreset: validateModelRequestParameters, activeSessionRegistry, locale });
  const sessionApplication = createSessionApplication(sessionStore);
  const sessionExecutionStore = createSessionExecutionStore({ root: projectRoot, fileSystem, paths });
  const conversationStore = createConversationStore({ root: projectRoot, fileSystem, paths, now, createId });
  const conversationApplication = createConversationApplication(conversationStore);
  const knowledgeNoteStore = createProjectKnowledgeNoteStore({ root: projectRoot, fileSystem, paths });
  const knowledgeNoteRetrievalApplication = createKnowledgeNoteRetrievalApplication({
    getCatalog: (projectName) => knowledgeNoteStore.getCatalog(projectName),
    getConversation: (...args) => conversationApplication.getConversation(...args),
    getSessionMetadata: (...args) => sessionStore.getPromptVersionMetadata(...args),
    saveEvidence: (...args) => sessionStore.setKnowledgeEvidence(...args),
    hashText: hashUtf8Sha256, testRegex: createNodeBoundedRegexMatcher(),
  });

  const modelSettingsPath = resolveConfiguredPath(configurationRoot, applicationConfig.koboldcpp_settings_path, 'koboldcpp-settings.json');
  const modelSettings = await readOrFallback(fileSystem, modelSettingsPath,
    path.join(repositoryRoot, 'configs', 'koboldcpp-settings.json'));
  const modelSettingsApplication = createModelSettingsApplication({
    settings: modelSettings,
    pathsEqual: paths.pathsEqual,
    createId,
    resolveCompletionConfig: (candidate) => createModelCompletionConfig(applicationConfig, candidate),
    saveSettings: async (candidate) => {
      await fileSystem.ensureDirectory(path.dirname(modelSettingsPath));
      await fileSystem.writeJsonAtomically(modelSettingsPath, candidate);
    },
  });
  const parameterPresetCatalog = await fileSystem.readJson(path.join(repositoryRoot, 'configs', 'model-parameter-presets.json'));
  const userPresetPath = path.join(userDataRoot, 'model-parameter-presets.json');
  let userPresetData;
  try { userPresetData = await fileSystem.readJson(userPresetPath); }
  catch (error) { if (error?.code !== 'ENOENT') throw error; userPresetData = { schema_version: 1, active_preset_id: '', presets: [], overrides: [] }; }
  const modelParameterPresetApplication = createModelParameterPresetApplication({
    settings: modelSettings, builtIns: parameterPresetCatalog.presets, userData: userPresetData,
    validateParameters: validateModelRequestParameters, createId,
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
  const profileStore = createAgentProfileStore({ filePath: path.join(userDataRoot, 'agent-profiles.json'), fileSystem });
  const agentProfileApplication = createAgentProfileApplication({
    loadCatalog: () => profileStore.load(), saveCatalog: (catalog) => profileStore.save(catalog),
    getSessionSelection: (...args) => sessionStore.getAgentProfileSelection(...args),
    setSessionSelection: (...args) => sessionStore.setAgentProfileSelection(...args),
    getProjectSettings: (...args) => projectStore.getProjectSettings(...args),
    setProjectSelection: (...args) => projectStore.setDefaultAgentProfile(...args),
  });

  const resourceUser = typeof applicationConfig.resources_user === 'string'
    && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(applicationConfig.resources_user)
    ? applicationConfig.resources_user : 'default-user';
  const promptBase = typeof applicationConfig.resources_root === 'string' && applicationConfig.resources_root.trim()
    ? path.resolve(repositoryRoot, applicationConfig.resources_root) : path.join(repositoryRoot, 'data', resourceUser);
  const resolveSystemPrompt = createRolePromptResolver({ defaultRoot: path.join(promptBase, 'sysprompt'),
    userRoot: path.join(userDataRoot, 'data', resourceUser, 'sysprompt'), fileSystem, paths });
  const sdkTokenizer = tokenizeWithSdk ?? createLmStudioSdkTokenizerAdapter();
  const countTokens = countTokensAdapter ?? createLocalModelTokenCountAdapter({ tokenizeWithSdk: sdkTokenizer });
  if (typeof countTokens !== 'function') throw new TypeError('Node agent runtime token counter must be a function.');
  const executeRole = createRoleExecutionApplication({ resolveSystemPrompt, sendCompletion, countTokens });
  const workspaceSettingsPath = resolveConfiguredPath(configurationRoot, applicationConfig.agent_harness_path, 'agent-harness.json');
  const harnessSettings = await readOrFallback(fileSystem, workspaceSettingsPath,
    path.join(repositoryRoot, 'configs', 'agent-harness.json'));
  const commandSettings = validateCommandPolicy(harnessSettings);
  const workspaceResolver = createSessionWorkspaceResolver({ root: projectRoot, fileSystem, paths });
  const workspaceExecution = createWorkspaceExecutionApplication({
    resolveWorkspace: workspaceResolver,
    workspaceChanges: createWorkspaceChangeAdapter({ fileSystem, paths,
      extractPdfText: createPdfTextExtractor(), extractEpubText: createEpubTextExtractor() }),
    workspaceSettings: harnessSettings.workspace, commandSettings,
    processRunner: createNodeProcessRunner(), hashText: hashUtf8Sha256,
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
  const workflowSettings = await fileSystem.readJson(path.join(repositoryRoot, 'configs', 'workflow-settings.json'));
  const workflowApplication = createAgentWorkflowRuntime({
    sessionExecutionStore, sessionStore, projectStore, sessionModelParameterPresetApplication, agentProfileApplication,
    validateModelParameters: validateModelRequestParameters, executeRole, maxWorkflowRoles: workflowSettings.max_workflow_roles,
    createRequestId: () => randomBytes(16).toString('hex'), createWorkflowRunId: () => randomBytes(16).toString('hex'),
    now, countTokens, commandSettings, workspaceExecution, logger,
  });
  return Object.freeze({ projectStore, sessionStore, sessionApplication, sessionExecutionStore,
    workflowApplication, getCompletionConfig: () => modelSettingsApplication.getCompletionConfig() });
}
