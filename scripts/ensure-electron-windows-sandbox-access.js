import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { ensureElectronWindowsSandboxAccess } from '../src/platform/electron-windows-sandbox-access.js';

if (process.platform === 'win32') {
  const require = createRequire(import.meta.url);
  const electronPackage = require.resolve('electron/package.json');
  const electronDistPath = path.join(path.dirname(electronPackage), 'dist');
  ensureElectronWindowsSandboxAccess({
    platform: process.platform,
    electronDistPath,
    run: (command, args) => spawnSync(command, args, { encoding: 'utf8', windowsHide: true }),
  });
}
