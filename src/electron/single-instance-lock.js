import { mkdirSync } from 'node:fs';
import { resolveElectronInstanceLockPath } from './config-path.js';

export function requestElectronSingleInstanceLock({ app, configPath, userDataRoot, platform = process.platform,
  diagnosticMode = false, createDirectory = mkdirSync } = {}) {
  if (diagnosticMode) return { acquired: false, skipped: true };
  if (typeof app?.requestSingleInstanceLock !== 'function' || typeof app?.quit !== 'function'
      || typeof app?.getPath !== 'function' || typeof app?.setPath !== 'function'
      || typeof createDirectory !== 'function') {
    throw new TypeError('Electron single-instance startup requires lock and quit APIs.');
  }
  const actualUserDataRoot = userDataRoot ?? app.getPath('userData');
  const lockUserDataRoot = resolveElectronInstanceLockPath({ configPath, userDataRoot: actualUserDataRoot, platform });
  createDirectory(lockUserDataRoot, { recursive: true });
  app.setPath('userData', lockUserDataRoot);
  const acquired = app.requestSingleInstanceLock();
  if (!acquired) app.quit();
  return { acquired, skipped: false, lockUserDataRoot };
}
