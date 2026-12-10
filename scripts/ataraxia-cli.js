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
import { validateModelRequestParameters } from '../src/application/model-settings-application.js';
import { resolveInterfaceLocaleName } from '../src/domain/interface-language.js';
import { createDiagnosticLogger } from '../src/platform/diagnostic-logger.js';
import { createNodeFileSystemAdapter } from '../src/platform/node-file-system-adapter.js';
import { createNodePathAdapter } from '../src/platform/node-path-adapter.js';
import { resolveNodeUserDataRoot } from '../src/platform/node-user-data-path.js';
import { parseCliCommand, runCliCommand } from '../src/cli/commands.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseJson(text, label) {
  try { return JSON.parse(text.replace(/^\uFEFF/u, '')); }
  catch { throw Object.assign(new Error(`${label} is not valid JSON.`), { code: 'CONFIG_JSON_INVALID' }); }
}

export async function runAtaraxiaCli({ args = process.argv.slice(2), env = process.env,
  platform = process.platform, homeDirectory = os.homedir(), stdout = process.stdout, stderr = process.stderr,
  runtimeOptions = {} } = {}) {
  const command = parseCliCommand(args);
  const userDataRoot = resolveNodeUserDataRoot({ platform, env, homeDirectory });
  const configPath = command.configPath
    ? path.resolve(command.configPath)
    : path.join(userDataRoot, 'config.json');
  let appConfig;
  try { appConfig = parseJson(await readFile(configPath, 'utf8'), 'Application config'); }
  catch (error) {
    if (error?.code !== 'ENOENT' || command.configPath) throw error;
    appConfig = parseJson(await readFile(path.join(repositoryRoot, 'configs', 'config.example.json'), 'utf8'), 'Example config');
  }
  const localeName = resolveInterfaceLocaleName(appConfig.interface_language ?? 'Japanese');
  const [roleContracts, locale] = await Promise.all([
    readFile(path.join(repositoryRoot, 'configs', 'role-contracts.json'), 'utf8').then((text) => parseJson(text, 'Role contracts')),
    readFile(path.join(repositoryRoot, 'locales', `${localeName}.json`), 'utf8').then((text) => parseJson(text, 'Interface locale')),
  ]);
  const fileSystem = createNodeFileSystemAdapter({ platform });
  const paths = createNodePathAdapter({ platform });
  const projectStore = createProjectStore({ root: path.join(userDataRoot, 'projects'), fileSystem, paths });
  const sessionStore = createSessionStore({ root: path.join(userDataRoot, 'projects'), fileSystem, paths,
    roleContracts, locale, createId: randomUUID, validateParameterPreset: validateModelRequestParameters });
  const sessionApplication = createCliSessionApplication({ projectStore,
    sessionApplication: createSessionApplication(sessionStore) });
  const logger = createDiagnosticLogger({ logDirectory: path.join(userDataRoot, 'logs') });
  try {
    logger.write('node-cli-started', { command: command.command, project: command.projectName ?? appConfig.project_name ?? '' });
    const runtime = command.command === 'new' ? null : await createNodeAgentRuntime({ userDataRoot, repositoryRoot,
      configurationPath: configPath, applicationConfig: appConfig, fileSystem, paths, logger, platform, ...runtimeOptions });
    const result = await runCliCommand({ args, defaultProjectName: appConfig.project_name,
      sessionApplication, ...(runtime ? { executionStore: runtime.sessionExecutionStore,
        workflowApplication: (input) => runtime.workflowApplication({ ...input, config: runtime.getCompletionConfig() }),
      } : {}), writeOutput: (text) => stdout.write(text) });
    logger.write(command.command === 'new' ? 'node-cli-session-created' : 'node-cli-workflow-finished', {
      project: result.project, session_id: result.session_id, ...(result.complete === undefined ? {} : { complete: result.complete }),
    });
    return result;
  } catch (error) {
    try { logger.writeError('node-cli-failed', error); } catch {}
    stderr.write(`Ataraxia CLI failed${error?.code ? ` (${error.code})` : ''}. Log: ${logger.getLogPath()}\n`);
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try { await runAtaraxiaCli(); }
  catch { process.exitCode = 1; }
}
