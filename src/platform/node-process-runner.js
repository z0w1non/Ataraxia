import { spawn } from 'node:child_process';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import process from 'node:process';
import { createProcessTreeTerminator } from './process-tree-termination.js';

const collectedBytesPerStream = 262_144;
const outputCharacterLimit = 20_000;
const ansiPattern = /\u001B(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007]*(?:\u0007|\u001B\\))/g;
const unsafeControlPattern = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

function sanitizeOutput(chunks) {
  return Buffer.concat(chunks).toString('utf8').replace(ansiPattern, '').replace(unsafeControlPattern, '').slice(0, outputCharacterLimit);
}

export function createNodeProcessRunner({ spawnProcess = spawn, now = () => performance.now(), platform = process.platform,
  terminateProcessTree = createProcessTreeTerminator({ platform, spawnProcess }) } = {}) {
  if (typeof spawnProcess !== 'function' || typeof now !== 'function' || typeof terminateProcessTree !== 'function') {
    throw new TypeError('Process runner requires spawn, clock, and process termination ports.');
  }

  async function run(command, workspaceDirectory) {
    if (!command || typeof command.executable !== 'string' || !Array.isArray(command.arguments)
        || !Number.isSafeInteger(command.timeout_seconds) || command.timeout_seconds < 1 || command.timeout_seconds > 3600
        || typeof workspaceDirectory !== 'string' || !path.isAbsolute(workspaceDirectory)) {
      throw new TypeError('Process runner received an invalid approved command or workspace.');
    }
    let child;
    try {
      child = spawnProcess(command.executable, [...command.arguments], {
        cwd: workspaceDirectory,
        shell: false,
        windowsHide: true,
        detached: platform !== 'win32',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch {
      throw Object.assign(new Error('Approved command could not be started.'), { code: 'PROCESS_START_FAILED' });
    }
    const stdout = [];
    const stderr = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;
    const startedAt = now();
    let timedOut = false;
    let timeoutTimer;

    function collect(target, stream, kind) {
      if (!stream || typeof stream.on !== 'function') return;
      stream.on('data', (value) => {
        const bytes = Buffer.from(value);
        if (kind === 'stdout') {
          const remaining = collectedBytesPerStream - stdoutBytes;
          if (remaining > 0) stdout.push(bytes.subarray(0, remaining));
          stdoutBytes += Math.min(bytes.byteLength, Math.max(remaining, 0));
        } else {
          const remaining = collectedBytesPerStream - stderrBytes;
          if (remaining > 0) stderr.push(bytes.subarray(0, remaining));
          stderrBytes += Math.min(bytes.byteLength, Math.max(remaining, 0));
        }
      });
      stream.on('error', () => {});
    }
    collect(stdout, child.stdout, 'stdout');
    collect(stderr, child.stderr, 'stderr');

    return new Promise((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        clearTimeout(timeoutTimer);
      };
      const fail = (error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(error);
      };
      timeoutTimer = setTimeout(() => {
        timedOut = true;
        terminateProcessTree(child).catch((error) => fail(error));
      }, command.timeout_seconds * 1000);
      child.once('error', () => fail(Object.assign(new Error('Approved command could not be started.'), { code: 'PROCESS_START_FAILED' })));
      child.once('close', (exitCode) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve({
          command_id: command.id,
          command: [command.executable, ...command.arguments].join(' '),
          exit_code: Number.isInteger(exitCode) ? exitCode : null,
          timed_out: timedOut,
          duration_ms: Math.max(0, Math.round(now() - startedAt)),
          stdout: sanitizeOutput(stdout),
          stderr: sanitizeOutput(stderr),
        });
      });
    });
  }

  return Object.freeze({ run });
}
