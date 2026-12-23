import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createProjectStore } from '../application/project-store.js';
import { createSessionStore } from '../application/session-store.js';
import { createSessionApplication } from '../application/session-application.js';
import { createConversationStore } from '../application/conversation-store.js';
import { createConversationApplication } from '../application/conversation-application.js';
import { validateModelRequestParameters } from '../application/model-settings-application.js';
import { resolveInterfaceLocaleName } from '../domain/interface-language.js';
import { createNodeFileSystemAdapter } from '../platform/node-file-system-adapter.js';
import { createNodePathAdapter } from '../platform/node-path-adapter.js';
import { createNodeProjectMutationLock } from '../platform/node-project-mutation-lock.js';
import { createNodeSessionExecutionLock } from '../platform/node-session-execution-lock.js';

// 閲覧専用のPortだけを公開し、変更操作とモデル実行は構成しない。
export async function createLocalWebReadRuntime({ userDataRoot, repositoryRoot, platform = process.platform }) {
  if (!path.isAbsolute(userDataRoot) || !path.isAbsolute(repositoryRoot)) throw new TypeError('絶対パスが必要です。');
  const readJson = async (file) => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/u, ''));
  let config;
  try { config = await readJson(path.join(userDataRoot, 'config.json')); }
  catch (error) { if (error?.code !== 'ENOENT') throw error; config = {}; }
  const defaults = await readJson(path.join(repositoryRoot, 'config.json'));
  const language = config.interface_language ?? 'Japanese';
  const locale = await readJson(path.join(repositoryRoot, 'locales', resolveInterfaceLocaleName(language) + '.json'));
  const translations = language === 'English' ? await readJson(path.join(repositoryRoot, 'locales', 'electron-ui-static-en.json')) : {};
  const fileSystem = createNodeFileSystemAdapter({ platform });
  const paths = createNodePathAdapter({ platform });
  const root = path.join(userDataRoot, 'projects');
  const acquireProjectMutationLock = createNodeProjectMutationLock({ root, pathApi: paths.pathApi });
  const acquireSessionExecutionLock = createNodeSessionExecutionLock({ pathApi: paths.pathApi, acquireProjectMutationLock,
    resolveSessionPath: (project, session) => paths.resolveSessionPath(paths.resolveSessionRoot(paths.resolveProjectPath(root, project)), session) });
  const projectStore = createProjectStore({ root, fileSystem, paths, acquireProjectMutationLock });
  const sessionStore = createSessionStore({ root, fileSystem, paths, roleContracts: config.role_contracts ?? defaults.role_contracts,
    locale, now: () => new Date(), createId: randomUUID, validateParameterPreset: validateModelRequestParameters,
    acquireProjectMutationLock, acquireSessionExecutionLock });
  const sessions = createSessionApplication(sessionStore, { createBranchId: randomUUID });
  const conversations = createConversationApplication(createConversationStore({ root, fileSystem, paths, now: () => new Date(), createId: randomUUID }));
  return Object.freeze({ listProjects: () => projectStore.listProjectNames(), listSessions: (project) => sessions.listSessions(project),
    getConversation: (project, session) => conversations.getConversation(project, session),
    getLocale: async () => ({ language, translations }) });
}
