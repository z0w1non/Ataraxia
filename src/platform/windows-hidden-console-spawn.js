import { spawn } from 'node:child_process';
import { createNodePathAdapter } from './node-path-adapter.js';

const win32 = createNodePathAdapter({ platform: 'win32' }).pathApi;

export function createWindowsHiddenConsoleSpawn({ launcherPath, spawnProcess = spawn } = {}) {
  if (typeof launcherPath !== 'string' || !win32.isAbsolute(launcherPath) || typeof spawnProcess !== 'function') {
    throw new TypeError('An absolute Windows hidden-console launcher path is required.');
  }
  return (executable, args, options) => {
    if (typeof executable !== 'string' || !win32.isAbsolute(executable) || !Array.isArray(args)) {
      throw new TypeError('An absolute executable path and argument array are required.');
    }
    return spawnProcess(launcherPath, [executable, ...args], { ...options, shell: false, windowsHide: true });
  };
}
