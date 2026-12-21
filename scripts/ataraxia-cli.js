import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createCliSessionApplication } from '../src/application/cli-session-application.js';
import { createNodeAgentRuntime } from '../src/composition/node-agent-runtime.js';
import { createProjectStore } from '../src/application/project-store.js';
import { createSessionApplication } from '../src/application/session-application.js';
import { createSessionStore } from '../src/application/session-store.js';
import { createConversationStore } from '../src/application/conversation-store.js';
import { createConversationApplication } from '../src/application/conversation-application.js';
import { createConversationExportApplication } from '../src/application/conversation-export-application.js';
import { createConversationImportApplication } from '../src/application/conversation-import-application.js';
import { validateModelRequestParameters } from '../src/application/model-settings-application.js';
import { resolveInterfaceLocaleName } from '../src/domain/interface-language.js';
import { createPromptInspectionCapture, formatPromptInspection } from '../src/domain/prompt-inspection.js';
import { createDiagnosticLogger } from '../src/platform/diagnostic-logger.js';
import { createNodeFileSystemAdapter } from '../src/platform/node-file-system-adapter.js';
import { createNodeSessionExecutionLock } from '../src/platform/node-session-execution-lock.js';
import { createNodeProjectMutationLock } from '../src/platform/node-project-mutation-lock.js';
import { createConversationImportFileReader } from '../src/platform/conversation-import-file-reader.js';
import { createNodePathAdapter } from '../src/platform/node-path-adapter.js';
import { hashUtf8Sha256 } from '../src/platform/node-sha256.js';
import { resolveNodeUserDataRoot } from '../src/platform/node-user-data-path.js';
import { parseCliCommand, runCliCommand } from '../src/cli/commands.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseJson(text, label) {
  try { return JSON.parse(text.replace(/^\uFEFF/u, '')); }
  catch { throw Object.assign(new Error(`${label} is not valid JSON.`), { code: 'CONFIG_JSON_INVALID' }); }
}

export async function runAtaraxiaCli({ args = process.argv.slice(2), env = process.env,
  platform = process.platform, homeDirectory = os.homedir(), stdout = process.stdout, stderr = process.stderr,
  runtimeOptions = {}, signal } = {}) {
  const command = parseCliCommand(args);
  const userDataRoot = resolveNodeUserDataRoot({ platform, env, homeDirectory });
  const configPath = command.configPath
    ? path.resolve(command.configPath)
    : path.join(userDataRoot, 'config.json');
  let appConfig;
  try { appConfig = parseJson(await readFile(configPath, 'utf8'), 'Application config'); }
  catch (error) {
    if (error?.code !== 'ENOENT' || command.configPath) throw error;
    appConfig = {};
  }
  const localeName = resolveInterfaceLocaleName(appConfig.interface_language ?? 'Japanese');
  const [roleContracts, locale] = await Promise.all([
    appConfig.role_contracts ?? readFile(path.join(repositoryRoot, 'config.json'), 'utf8')
      .then((text) => parseJson(text, 'Application defaults').role_contracts),
    readFile(path.join(repositoryRoot, 'locales', `${localeName}.json`), 'utf8').then((text) => parseJson(text, 'Interface locale')),
  ]);
  const fileSystem = createNodeFileSystemAdapter({ platform });
  const paths = createNodePathAdapter({ platform });
  const now = () => new Date();
  const projectRoot = path.join(userDataRoot, 'projects');
  const acquireProjectMutationLock = createNodeProjectMutationLock({ root: projectRoot, pathApi: paths.pathApi });
  const projectStore = createProjectStore({ root: projectRoot, fileSystem, paths,
    acquireProjectMutationLock });
  const acquireSessionExecutionLock = createNodeSessionExecutionLock({ pathApi: paths.pathApi,
    acquireProjectMutationLock,
    resolveSessionPath: (projectName, sessionId) => paths.resolveSessionPath(
      paths.resolveSessionRoot(paths.resolveProjectPath(projectRoot, projectName)), sessionId) });
  const sessionStore = createSessionStore({ root: projectRoot, fileSystem, paths, acquireSessionExecutionLock, acquireProjectMutationLock,
    roleContracts, locale, now, createId: randomUUID, validateParameterPreset: validateModelRequestParameters });
  const conversationStore = createConversationStore({ root: path.join(userDataRoot, 'projects'), fileSystem, paths, now, createId: randomUUID });
  const conversationApplication = createConversationApplication(conversationStore);
  const sessionApplication = createCliSessionApplication({ projectStore,
    sessionApplication: createSessionApplication(sessionStore, { createBranchId: randomUUID }) });
  const logger = createDiagnosticLogger({ logDirectory: path.join(userDataRoot, 'logs') });
  const workflowLogger = logger;
  let runtime;
  try {
    logger.write('node-cli-started', { command: command.command, project: command.projectName ?? appConfig.project_name ?? 'Ataraxia' });
    runtime = ['new', 'history'].includes(command.command) ? null : await createNodeAgentRuntime({ userDataRoot, repositoryRoot,
      configurationPath: configPath, applicationConfig: appConfig, fileSystem, paths, logger, workflowLogger, platform, ...runtimeOptions });
    const conversationExportApplication = runtime ? createConversationExportApplication({
      listSessions: (project) => runtime.sessionApplication.listSessions(project),
      getConversation: (...args) => runtime.conversationApplication.getConversation(...args),
      getExecutionData: (...args) => runtime.sessionExecutionStore.getExecutionData(...args),
    }) : undefined;
    const conversationImportApplication = runtime ? createConversationImportApplication({
      now,
      createImportedSession: (...args) => runtime.sessionApplication.createImportedSession(...args),
      createId: randomUUID,
      hashText: hashUtf8Sha256,
    }) : undefined;
    const conversationImportFileReader = command.command === 'import' ? createConversationImportFileReader({ fileSystem }) : undefined;
    const result = await runCliCommand({ args, signal, defaultProjectName: appConfig.project_name ?? 'Ataraxia',
      sessionApplication, conversationApplication, ...(runtime ? { conversationExportApplication,
        snapshotManagementApplication: runtime.snapshotManagementApplication,
        sessionRecoveryApplication: runtime.sessionRecoveryApplication,
        executionStore: runtime.sessionExecutionStore,
        ...(conversationImportApplication ? { conversationImportApplication } : {}),
        ...(conversationImportFileReader ? { conversationImportFileReader } : {}),
        workflowApplication: async (input) => {
          const { capturePromptInspection = false, ...workflowInput } = input;
          const capture = capturePromptInspection ? createPromptInspectionCapture({ enabled: true }) : null;
          const result = await runtime.conversationWorkflowApplication({ ...workflowInput, config: runtime.getCompletionConfig(),
            ...(capture ? { onPromptInspectionEvent: (event) => capture.record(event) } : {}) });
          if (!capture) return result;
          const events = capture.finish();
          return { ...result, prompt_inspection: { events, text: formatPromptInspection(events) } };
        },
      } : {}), writeOutput: (text) => stdout.write(text) });
    const eventName = command.command === 'new' ? 'node-cli-session-created'
      : command.command === 'history' ? 'node-cli-history-read'
        : command.command === 'rollback' ? 'node-cli-session-rollback'
        : command.command === 'export' ? 'node-cli-conversation-exported'
          : command.command === 'import' ? 'node-cli-conversation-imported'
        : command.command.startsWith('checkpoint') || command.command === 'checkpoints' ? 'node-cli-checkpoint-operation'
          : 'node-cli-workflow-finished';
    logger.write(eventName, {
      project: result.project, session_id: result.session_id, ...(result.complete === undefined ? {} : { complete: result.complete }),
    });
    return result;
  } catch (error) {
    try { logger.writeError('node-cli-failed', error); } catch {}
    stderr.write(`Ataraxia CLI failed${error?.code ? ` (${error.code})` : ''}. Log: ${logger.getLogPath()}\n`);
    throw error;
  } finally {
    try { await runtime?.dispose?.(); }
    catch (error) { try { logger.writeError('node-cli-runtime-dispose-failed', error); } catch {} }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const controller = new AbortController();
  const stop = () => controller.abort(new DOMException('Workflow stopped by user.', 'AbortError'));
  const isWorkflow = ['run', 'resume', 'step'].includes(process.argv[2]);
  if (isWorkflow) process.on('SIGINT', stop);
  try { await runAtaraxiaCli(isWorkflow ? { signal: controller.signal } : {}); }
  catch { process.exitCode = controller.signal.aborted ? 130 : 1; }
  finally { if (isWorkflow) process.off('SIGINT', stop); }
}

