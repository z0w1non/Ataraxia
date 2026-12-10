import { app, shell } from 'electron';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDiagnosticLogger } from '../platform/diagnostic-logger.js';
import { collectDiagnosticBundle } from '../platform/diagnostic-bundle.js';
import { readFile, writeFile } from 'node:fs/promises';
import { resolveUserDataRoot } from '../platform/user-data-path.js';
import { getWorkflowLogCandidates } from '../platform/workflow-log-path.js';
import { runDiagnosticsMode } from './diagnostics-mode.js';
import { runWorkflowDiagnosisMode } from './workflow-diagnosis-mode.js';
import { bootstrapElectronMain } from './bootstrap-runtime.js';
import { requestElectronSingleInstanceLock } from './single-instance-lock.js';
import { resolveElectronConfigPath } from './config-path.js';

function getBootstrapUserDataRoot() {
  const smokeFlag = process.argv.indexOf('--ataraxia-gui-smoke');
  if (smokeFlag >= 0) {
    const smokeId = process.argv[smokeFlag + 1] ?? '';
    if ((!app.isPackaged || process.env.ATARAXIA_PACKAGED_SMOKE === '1') && /^[0-9a-f]{32}$/u.test(smokeId)) {
      const tempRoot = path.resolve(realpathSync(os.tmpdir()));
      const smokeRoot = path.resolve(tempRoot, `ataraxia-electron-smoke-${smokeId}`);
      const userDataRoot = path.join(smokeRoot, 'user-data');
      try {
        const ownerRoot = lstatSync(smokeRoot);
        const ownerMarker = readFileSync(path.join(smokeRoot, '.ataraxia-test-owner'), 'utf8');
        const userData = lstatSync(userDataRoot);
        if (path.dirname(smokeRoot) === tempRoot && ownerRoot.isDirectory() && !ownerRoot.isSymbolicLink()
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

const userDataRoot = getBootstrapUserDataRoot();
const logger = createDiagnosticLogger({ logDirectory: path.join(userDataRoot, 'logs') });
try { logger.write('application-bootstrap-start'); } catch {}

await bootstrapElectronMain({ logger, app, loadMain: async () => {
  const logDirectory = path.join(userDataRoot, 'logs');
  if (process.argv.includes('--diagnose-workflow')) {
    const workflowLogPaths = getWorkflowLogCandidates({ platform: process.platform, env: process.env,
      homeDirectory: os.homedir(), userDataRoot });
    await runWorkflowDiagnosisMode({
      argv: process.argv,
      logPaths: workflowLogPaths,
      readText: (file) => readFile(file, 'utf8'),
      writeReport: (file, report) => writeFile(file, `${JSON.stringify(report, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' }),
      shell,
      app,
      reveal: process.env.ATARAXIA_SUPPRESS_DIAGNOSTIC_REVEAL !== '1',
    });
    return;
  }
  if (process.argv.includes('--collect-diagnostics')) {
    await runDiagnosticsMode({
      argv: process.argv,
      logDirectory,
      collect: collectDiagnosticBundle,
      shell,
      app,
      reveal: process.env.ATARAXIA_PACKAGED_SMOKE !== '1',
    });
    return;
  }
  const applicationConfigPath = resolveElectronConfigPath({ argv: process.argv, userDataRoot, platform: process.platform });
  const lock = requestElectronSingleInstanceLock({ app, configPath: applicationConfigPath, userDataRoot,
    platform: process.platform });
  if (!lock.acquired) {
    logger.write('application-secondary-instance-exit');
    return;
  }
  await import('./main.js');
} });
