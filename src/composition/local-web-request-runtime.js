import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { createNodeAgentRuntime } from './node-agent-runtime.js';
import { createLocalWebRequestApplication } from '../application/local-web-request-application.js';
import { checkLocalWebModel } from '../application/local-web-execution-guard.js';
import { createNodeFileSystemAdapter } from '../platform/node-file-system-adapter.js';
import { createNodePathAdapter } from '../platform/node-path-adapter.js';
import { createDiagnosticLogger } from '../platform/diagnostic-logger.js';

// 明示的に有効化した起動だけが既存の会話実行経路を構成する。
export async function createLocalWebRequestRuntime({ userDataRoot, repositoryRoot, platform = process.platform,
  createRuntime = createNodeAgentRuntime }) {
  if (!path.isAbsolute(userDataRoot) || !path.isAbsolute(repositoryRoot)) throw new TypeError('絶対パスが必要です。');
  const configurationPath = path.join(userDataRoot, 'config.json');
  let applicationConfig;
  try {
    applicationConfig = JSON.parse((await readFile(configurationPath, 'utf8')).replace(/^\uFEFF/u, ''));
  } catch (error) { if (error?.code !== 'ENOENT') throw error; applicationConfig = {}; }
  const logger = createDiagnosticLogger({ logDirectory: path.join(userDataRoot, 'logs') });
  const runtime = await createRuntime({ userDataRoot, repositoryRoot, configurationPath, applicationConfig,
    fileSystem: createNodeFileSystemAdapter({ platform }), paths: createNodePathAdapter({ platform }),
    logger, workflowLogger: logger, platform, restrictedLocalWeb: true });
  const createApplication = () => createLocalWebRequestApplication({ now: Date.now,
    authorize: async ({ project, session }) => {
      checkLocalWebModel(runtime.getCompletionConfig());
      if (!(await runtime.projectStore.listProjectNames()).includes(project)) return false;
      return (await runtime.sessionApplication.listSessions(project)).some(({ id }) => id === session);
    },
    run: (input) => runtime.conversationWorkflowApplication(input),
  });
  const application = createApplication();
  return { application, createApplication, dispose: async () => { await application.dispose(); await runtime.dispose(); } };
}
