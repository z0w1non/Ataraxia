import { app, shell } from 'electron';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import { writeEarlyStartupFailure } from '../platform/early-startup-failure-log.js';
let paths;
let pathApi;

function getBootstrapUserDataRoot(resolveUserDataRoot) {
  const smokeFlag = process.argv.indexOf('--ataraxia-gui-smoke');
  if (smokeFlag >= 0) {
    const smokeId = process.argv[smokeFlag + 1] ?? '';
    if ((!app.isPackaged || process.env.ATARAXIA_PACKAGED_SMOKE === '1') && /^[0-9a-f]{32}$/u.test(smokeId)) {
      const tempRoot = pathApi.resolve(realpathSync(os.tmpdir()));
      const smokeRoot = pathApi.resolve(tempRoot, `ataraxia-electron-smoke-${smokeId}`);
      const userDataRoot = pathApi.join(smokeRoot, 'user-data');
      try {
        const ownerRoot = lstatSync(smokeRoot);
        const ownerMarker = readFileSync(pathApi.join(smokeRoot, '.ataraxia-test-owner'), 'utf8');
        const userData = lstatSync(userDataRoot);
        if (pathApi.dirname(smokeRoot) === tempRoot && ownerRoot.isDirectory() && !ownerRoot.isSymbolicLink()
            && ownerMarker === smokeId && userData.isDirectory() && !userData.isSymbolicLink()) return userDataRoot;
      } catch {}
    }
  }
  return resolveUserDataRoot({
    platform: process.platform,
    localAppData: process.env.LOCALAPPDATA,
    fallbackUserData: app.getPath('userData'),
  });
}

let userDataRoot;
let logger;
try {
  const [{ createDiagnosticLogger }, { resolveUserDataRoot }, { createNodePathAdapter }] = await Promise.all([
    import('../platform/diagnostic-logger.js'),
    import('../platform/user-data-path.js'),
    import('../platform/node-path-adapter.js'),
  ]);
  paths = createNodePathAdapter();
  pathApi = paths.pathApi;
  userDataRoot = getBootstrapUserDataRoot(resolveUserDataRoot);
  logger = createDiagnosticLogger({ logDirectory: pathApi.join(userDataRoot, 'logs'), pathApi });
  try { logger.write('application-bootstrap-start'); } catch {}

  const { bootstrapElectronMain } = await import('./bootstrap-runtime.js');
  await bootstrapElectronMain({ logger, app, loadMain: async () => {
    const logDirectory = pathApi.join(userDataRoot, 'logs');
    if (process.argv.includes('--diagnose-workflow')) {
      const [{ getWorkflowLogCandidates }, { runWorkflowDiagnosisMode }] = await Promise.all([
        import('../platform/workflow-log-path.js'),
        import('./workflow-diagnosis-mode.js'),
      ]);
      const workflowLogPaths = getWorkflowLogCandidates({ platform: process.platform, env: process.env,
        homeDirectory: os.homedir(), userDataRoot });
      await runWorkflowDiagnosisMode({
        argv: process.argv,
        logPaths: workflowLogPaths,
        readText: (file) => readFile(file, 'utf8'),
        writeReport: (file, report) => writeFile(file, `${JSON.stringify(report, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' }),
        shell,
        app,
        paths,
        reveal: process.env.ATARAXIA_SUPPRESS_DIAGNOSTIC_REVEAL !== '1',
      });
      return;
    }
    if (process.argv.includes('--collect-diagnostics')) {
      const [{ collectDiagnosticBundle }, { runDiagnosticsMode }] = await Promise.all([
        import('../platform/diagnostic-bundle.js'),
        import('./diagnostics-mode.js'),
      ]);
      await runDiagnosticsMode({
        argv: process.argv,
        logDirectory,
        collect: (options) => collectDiagnosticBundle({ ...options,
          pathApi }),
        shell,
        app,
        reveal: process.env.ATARAXIA_PACKAGED_SMOKE !== '1',
      });
      return;
    }
    const [{ requestElectronSingleInstanceLock }, { resolveElectronConfigPath }] = await Promise.all([
      import('./single-instance-lock.js'),
      import('./config-path.js'),
    ]);
    const applicationConfigPath = resolveElectronConfigPath({ argv: process.argv, userDataRoot, platform: process.platform });
    const isolatedGuiSmoke = process.argv.includes('--ataraxia-gui-smoke');
    if (isolatedGuiSmoke) app.setPath('userData', userDataRoot);
    const lock = requestElectronSingleInstanceLock({ app, configPath: applicationConfigPath, userDataRoot,
      platform: process.platform });
    let lockPathIsDirectory = false;
    let lockPathMatchesUserData = false;
    if (!lock.skipped) {
      try {
        const lockPathMetadata = lstatSync(lock.lockUserDataRoot);
        lockPathIsDirectory = lockPathMetadata.isDirectory() && !lockPathMetadata.isSymbolicLink();
      } catch {}
      try { lockPathMatchesUserData = app.getPath('userData') === lock.lockUserDataRoot; } catch {}
    }
    logger.write('application-single-instance-lock-result', {
      acquired: lock.acquired,
      skipped: lock.skipped,
      lock_path_is_directory: lockPathIsDirectory,
      lock_path_matches_user_data: lockPathMatchesUserData,
    });
    if (!lock.acquired && !lock.skipped) {
      logger.write('application-secondary-instance-exit');
      return;
    }
    await import('./main.js');
  } });
} catch (error) {
  let logged = false;
  try {
    if (logger) {
      logger.writeError('application-bootstrap-failed', error);
      logged = true;
    }
  } catch {}
  if (!logged) {
    let electronUserDataPath;
    try { electronUserDataPath = app.getPath('userData'); } catch {}
    writeEarlyStartupFailure({ platform: process.platform, localAppData: process.env.LOCALAPPDATA,
      electronUserDataPath, userDataRoot, error });
  }
  app.exit(1);
}
