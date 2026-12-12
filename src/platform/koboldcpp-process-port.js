import { spawn } from 'node:child_process';
import process from 'node:process';
import { createProcessTreeTerminator } from './process-tree-termination.js';

function findSocketPermissionDenial(error) {
  const pending = [error];
  const visited = new Set();
  while (pending.length > 0) {
    const candidate = pending.pop();
    if (!candidate || (typeof candidate !== 'object' && typeof candidate !== 'function') || visited.has(candidate)) continue;
    visited.add(candidate);
    if (['EACCES', 'EPERM', 'WSAEACCES'].includes(candidate.code)) return candidate.code;
    if (candidate.cause) pending.push(candidate.cause);
    if (Array.isArray(candidate.errors)) pending.push(...candidate.errors);
  }
  return '';
}

export function createKoboldCppProcessPort({ spawnImpl = spawn, fetchImpl = globalThis.fetch, delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  stopGraceMs = 5000, platform = process.platform, terminateProcessTree = createProcessTreeTerminator({ platform, spawnProcess: spawnImpl }) } = {}) {
  if (!['win32', 'darwin', 'linux'].includes(platform)) {
    throw new TypeError(`KoboldCpp process adapter requires a supported platform. (platform: ${platform})`);
  }
  return Object.freeze({
    startProcess: async ({ executablePath, args, cwd }) => {
      const child = spawnImpl(executablePath, [...args], { cwd, windowsHide: true, shell: false,
        detached: platform !== 'win32', stdio: 'ignore' });
      return new Promise((resolve, reject) => {
        let settled = false;
        child.once('error', (error) => { if (!settled) { settled = true; reject(error); } });
        child.once('spawn', () => {
          if (settled) return;
          settled = true;
          resolve({ pid: child.pid, onExit: (handler) => child.once('exit', handler), raw: child });
        });
      });
    },
    waitUntilReady: async ({ host, port, child, timeoutMs, signal }) => {
      const end = Date.now() + timeoutMs;
      while (Date.now() < end) {
        if (signal?.aborted) signal.throwIfAborted();
        if (child.raw.exitCode !== null || child.raw.signalCode !== null) throw new Error('KoboldCpp exited before the local port became ready.');
        let ready = false;
        try {
          const requestSignal = signal ? AbortSignal.any([signal, AbortSignal.timeout(1500)]) : AbortSignal.timeout(1500);
          const response = await fetchImpl(`http://${host}:${port}/api/v1/model`, {
            method: 'GET', redirect: 'error', credentials: 'omit', cache: 'no-store',
            signal: requestSignal,
          });
          if (response.ok) {
            const body = await response.json();
            ready = body !== null && typeof body === 'object' && !Array.isArray(body)
              && typeof body.result === 'string' && body.result.trim().length > 0;
          }
        } catch (error) {
          if (signal?.aborted) throw error;
          if (findSocketPermissionDenial(error)) {
            throw Object.assign(new Error('KoboldCpp readiness probe was denied local socket permissions.'),
              { code: 'LOCAL_SOCKET_PERMISSION_DENIED' });
          }
          ready = false;
        }
        if (ready) return;
        if (signal?.aborted) signal.throwIfAborted();
        await delay(250);
      }
      throw new Error('KoboldCpp readiness timed out.');
    },
    stopProcess: async (child) => {
      const processRef = child.raw;
      if (processRef.exitCode !== null || processRef.signalCode !== null) return;
      await terminateProcessTree(processRef, { graceMs: stopGraceMs, forceWaitMs: stopGraceMs });
    },
  });
}
