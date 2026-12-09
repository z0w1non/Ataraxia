import { spawn } from 'node:child_process';
import process from 'node:process';
import { createProcessTreeTerminator } from './process-tree-termination.js';

export function createKoboldCppProcessPort({ spawnImpl = spawn, fetchImpl = globalThis.fetch, delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  stopGraceMs = 5000, platform = process.platform, terminateProcessTree = createProcessTreeTerminator({ platform, spawnProcess: spawnImpl }) } = {}) {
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
    waitUntilReady: async ({ host, port, child, timeoutMs }) => {
      const end = Date.now() + timeoutMs;
      while (Date.now() < end) {
        if (child.raw.exitCode !== null || child.raw.signalCode !== null) throw new Error('KoboldCpp exited before the local port became ready.');
        let ready = false;
        try {
          const response = await fetchImpl(`http://${host}:${port}/api/v1/model`, {
            method: 'GET', redirect: 'error', credentials: 'omit', cache: 'no-store',
            signal: AbortSignal.timeout(1500),
          });
          if (response.ok) {
            const body = await response.json();
            ready = body !== null && typeof body === 'object' && !Array.isArray(body)
              && typeof body.result === 'string' && body.result.trim().length > 0;
          }
        } catch { ready = false; }
        if (ready) return;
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
