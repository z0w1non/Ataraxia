import { spawn } from 'node:child_process';
import process from 'node:process';
import { createNodePathAdapter } from './node-path-adapter.js';
import { createBackgroundProcessOptions } from './background-process-options.js';

export function waitForClose(child, timeoutMs) {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve(true);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (closed) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.removeListener('close', onClose);
      resolve(closed);
    };
    const onClose = () => finish(true);
    const timer = setTimeout(() => finish(false), timeoutMs);
    child.once('close', onClose);
  });
}

export function createProcessTreeTerminator({ platform = process.platform,
  pathApi = createNodePathAdapter({ platform }).pathApi, spawnProcess = spawn,
  killProcess = process.kill.bind(process), readEnvironment = (name) => process.env[name],
  waitForClose: waitForClosePort = waitForClose } = {}) {
  if (!['win32', 'darwin', 'linux'].includes(platform) || typeof pathApi?.join !== 'function'
      || typeof spawnProcess !== 'function' || typeof killProcess !== 'function'
      || typeof readEnvironment !== 'function' || typeof waitForClosePort !== 'function') {
    throw new TypeError(`Process tree termination requires a supported platform, process, environment, and wait ports. (platform: ${platform})`);
  }

  return async function terminateProcessTree(child, { graceMs = 750, forceWaitMs = 1000 } = {}) {
    if (!child || typeof child.kill !== 'function' || !Number.isSafeInteger(graceMs) || graceMs < 1
        || !Number.isSafeInteger(forceWaitMs) || forceWaitMs < 1) {
      throw new TypeError('Process tree termination request is invalid.');
    }
    if (child.exitCode !== null || child.signalCode !== null) return;

    if (platform === 'win32') {
      const systemRoot = readEnvironment('SystemRoot') || readEnvironment('WINDIR');
      if (systemRoot && Number.isSafeInteger(child.pid) && child.pid > 0) {
        try {
          const killer = spawnProcess(pathApi.join(systemRoot, 'System32', 'taskkill.exe'), ['/PID', String(child.pid), '/T', '/F'], {
            ...createBackgroundProcessOptions({ platform, stdio: 'ignore' }),
          });
          await waitForClosePort(killer, 1500);
        } catch { /* Fall back to the process handle when taskkill is unavailable. */ }
      }
      if (child.exitCode === null && child.signalCode === null
          && !await waitForClosePort(child, graceMs)) {
        try { child.kill('SIGTERM'); } catch { /* The process may have exited. */ }
      }
    } else {
      let signalled = false;
      if (Number.isSafeInteger(child.pid) && child.pid > 0) {
        try { killProcess(-child.pid, 'SIGTERM'); signalled = true; } catch { /* Fall back to the child handle. */ }
      }
      if (!signalled) {
        try { child.kill('SIGTERM'); } catch { /* The process may have exited. */ }
      }
    }

    if (!await waitForClosePort(child, graceMs)) {
      if (platform === 'win32' && Number.isSafeInteger(child.pid) && child.pid > 0) {
        const systemRoot = readEnvironment('SystemRoot') || readEnvironment('WINDIR');
        if (systemRoot) {
          try {
            const killer = spawnProcess(pathApi.join(systemRoot, 'System32', 'taskkill.exe'), ['/PID', String(child.pid), '/T', '/F'], {
              ...createBackgroundProcessOptions({ platform, stdio: 'ignore' }),
            });
            await waitForClosePort(killer, 1500);
          } catch { /* Fall through to SIGKILL on the child handle. */ }
        }
        try { child.kill('SIGKILL'); } catch { /* The process may have exited. */ }
      } else if (platform !== 'win32' && Number.isSafeInteger(child.pid) && child.pid > 0) {
        try { killProcess(-child.pid, 'SIGKILL'); } catch { try { child.kill('SIGKILL'); } catch { /* Already exited. */ } }
      } else {
        try { child.kill('SIGKILL'); } catch { /* The process may have exited. */ }
      }
    }
    if (!await waitForClosePort(child, forceWaitMs)) {
      throw Object.assign(new Error('Process tree did not close after termination.'), { code: 'PROCESS_TREE_STOP_TIMEOUT' });
    }
  };
}
