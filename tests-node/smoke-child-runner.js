import { spawn } from 'node:child_process';
import process from 'node:process';
import { performance } from 'node:perf_hooks';
import { createProcessTreeTerminator } from '../src/platform/process-tree-termination.js';

export function createSmokeChildRunner({ spawnProcess = spawn, platform = process.platform,
  terminateProcessTree = createProcessTreeTerminator({ platform, spawnProcess }), setTimer = setTimeout,
  clearTimer = clearTimeout, now = () => performance.now() } = {}) {
  if (typeof spawnProcess !== 'function' || typeof terminateProcessTree !== 'function'
      || typeof setTimer !== 'function' || typeof clearTimer !== 'function' || typeof now !== 'function') {
    throw new TypeError('Smoke child runner requires process, termination, and timer ports.');
  }

    return function runSmokeChild(executable, args, { timeoutMs, label, stdio = 'inherit', cwd, env = process.env, onSpawn,
      expectedTerminationSignal } = {}) {
    const validStdio = ['inherit', 'pipe'].includes(stdio)
      || (Array.isArray(stdio) && stdio.length === 3 && stdio.every((entry) => ['ignore', 'inherit', 'pipe'].includes(entry)));
    if (typeof executable !== 'string' || !Array.isArray(args) || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1
        || typeof label !== 'string' || !label || !validStdio || !env || typeof env !== 'object' || Array.isArray(env)
        || (onSpawn !== undefined && typeof onSpawn !== 'function')
        || (expectedTerminationSignal !== undefined && expectedTerminationSignal !== 'SIGKILL')) {
      throw new TypeError('Smoke child command requires arguments, a finite deadline, and a diagnostic label.');
    }
    return new Promise((resolve, reject) => {
      const startedAt = now();
      const child = spawnProcess(executable, args, { cwd, env, shell: false, windowsHide: true,
        detached: platform !== 'win32', stdio });
      let settled = false;
      let timedOut = false;
      const finish = (callback, value) => {
        if (settled) return;
        settled = true;
        clearTimer(timer);
        callback(value);
      };
      const timer = setTimer(async () => {
        timedOut = true;
        try {
          await terminateProcessTree(child);
          finish(resolve, { code: 124, signal: child.signalCode, timedOut: true, timeoutMs,
            elapsedMs: Math.max(0, Math.round(now() - startedAt)), label, child });
        } catch (error) {
          finish(reject, Object.assign(new AggregateError([error],
            `${label} timed out after ${timeoutMs} ms and process termination was not confirmed.`),
          { code: 'PROCESS_TREE_TERMINATION_UNCONFIRMED' }));
        }
      }, timeoutMs);
      const terminationUnconfirmed = (cause) => Object.assign(new Error(
        `${label} process termination was not confirmed.`, { cause }),
      { code: 'PROCESS_TREE_TERMINATION_UNCONFIRMED' });
      child.once('error', (error) => {
        if (!timedOut) finish(reject, child.pid ? terminationUnconfirmed(error) : error);
      });
      child.once('close', (code, signal) => {
        if (timedOut) return;
        if (expectedTerminationSignal && signal === expectedTerminationSignal) {
          finish(resolve, { code, signal, timedOut: false,
            elapsedMs: Math.max(0, Math.round(now() - startedAt)), label, child });
          return;
        }
        if (signal || !Number.isInteger(code)) {
          finish(reject, terminationUnconfirmed(new Error(`Exit signal: ${signal ?? 'unknown'}`)));
          return;
        }
        finish(resolve, { code, signal, timedOut: false,
          elapsedMs: Math.max(0, Math.round(now() - startedAt)), label, child });
      });
      try { onSpawn?.(child); }
      catch (error) {
        timedOut = true;
        clearTimer(timer);
        Promise.resolve().then(() => terminateProcessTree(child)).then(
          () => finish(reject, error),
          (terminationError) => finish(reject, Object.assign(
            new AggregateError([error, terminationError], `${label} process termination was not confirmed.`),
            { code: 'PROCESS_TREE_TERMINATION_UNCONFIRMED' })),
        );
      }
    });
  };
}
