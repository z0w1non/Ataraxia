import { spawn } from 'node:child_process';
import { createWindowsHiddenConsoleSpawn } from './windows-hidden-console-spawn.js';

// コンソール継承が必要な実行ファイルにだけ適用する起動境界。
export function createPlatformBackgroundSpawn({ platform, resolveWindowsLauncher, spawnProcess = spawn, reportChildPid = false } = {}) {
  if (!['win32', 'darwin', 'linux'].includes(platform) || typeof spawnProcess !== 'function'
      || (platform === 'win32' && typeof resolveWindowsLauncher !== 'function')) {
    throw new TypeError('Background spawn requires a supported platform and its launch ports.');
  }
  if (platform !== 'win32') return spawnProcess;
  return (executable, args, options) => createWindowsHiddenConsoleSpawn({
    launcherPath: resolveWindowsLauncher(), spawnProcess, reportChildPid,
  })(executable, args, options);
}
