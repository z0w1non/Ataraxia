import { spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import process from 'node:process';
import { createNodePathAdapter } from './node-path-adapter.js';
import { createProcessTreeTerminator } from './process-tree-termination.js';
import { createBackgroundProcessOptions } from './background-process-options.js';

const collectedBytesPerStream = 262_144;
const edgeBytesPerStream = collectedBytesPerStream / 2;
const outputCharacterLimit = 20_000;
const outputTruncationMarker = '\n...[middle output omitted]...\n';
const ansiPattern = /\u001B(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007]*(?:\u0007|\u001B\\))/g;
const unsafeControlPattern = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

function sanitizeOutput(chunks) {
  const output = Buffer.concat(chunks).toString('utf8').replace(ansiPattern, '').replace(unsafeControlPattern, '');
  if (output.length <= outputCharacterLimit) return output;
  const available = outputCharacterLimit - outputTruncationMarker.length;
  const headLength = Math.ceil(available / 2);
  const tailLength = available - headLength;
  return `${output.slice(0, headLength)}${outputTruncationMarker}${output.slice(-tailLength)}`;
}

function collectBoundedOutput(stream) {
  const head = [];
  const tail = [];
  let headBytes = 0;
  let tailBytes = 0;
  let totalBytes = 0;
  stream?.on?.('data', (value) => {
    const bytes = Buffer.from(value);
    totalBytes += bytes.byteLength;
    let offset = 0;
    if (headBytes < edgeBytesPerStream) {
      const headChunk = bytes.subarray(0, Math.min(bytes.byteLength, edgeBytesPerStream - headBytes));
      head.push(headChunk);
      headBytes += headChunk.byteLength;
      offset = headChunk.byteLength;
    }
    if (offset < bytes.byteLength) {
      const tailChunk = bytes.subarray(offset);
      tail.push(tailChunk);
      tailBytes += tailChunk.byteLength;
      while (tailBytes > edgeBytesPerStream) {
        const excess = tailBytes - edgeBytesPerStream;
        if (tail[0].byteLength <= excess) tailBytes -= tail.shift().byteLength;
        else { tail[0] = tail[0].subarray(excess); tailBytes -= excess; }
      }
    }
  });
  stream?.on?.('error', () => {});
  return () => totalBytes <= collectedBytesPerStream ? [...head, ...tail]
    : [...head, Buffer.from(outputTruncationMarker), ...tail];
}

export function createNodeProcessRunner({ spawnProcess = spawn, now = () => performance.now(), platform = process.platform,
  pathApi = createNodePathAdapter({ platform }).pathApi,
  terminateProcessTree = createProcessTreeTerminator({ platform, pathApi, spawnProcess }) } = {}) {
  if (!['win32', 'darwin', 'linux'].includes(platform) || typeof pathApi?.isAbsolute !== 'function'
      || typeof spawnProcess !== 'function'
      || typeof now !== 'function' || typeof terminateProcessTree !== 'function') {
    throw new TypeError(`Process runner requires a supported platform, spawn, clock, and process termination ports. (platform: ${platform})`);
  }

  async function run(command, workspaceDirectory, { signal } = {}) {
    if (signal !== undefined && !(signal instanceof AbortSignal)) throw new TypeError('Process signal must be an AbortSignal.');
    signal?.throwIfAborted();
    if (!command || typeof command.executable !== 'string' || !Array.isArray(command.arguments)
        || !Number.isSafeInteger(command.timeout_seconds) || command.timeout_seconds < 1 || command.timeout_seconds > 3600
        || typeof workspaceDirectory !== 'string' || !pathApi.isAbsolute(workspaceDirectory)) {
      throw new TypeError('Process runner received an invalid approved command or workspace.');
    }
    let child;
    try {
      child = spawnProcess(command.executable, [...command.arguments], createBackgroundProcessOptions({
        platform, cwd: workspaceDirectory, stdio: ['ignore', 'pipe', 'pipe'],
      }));
    } catch {
      throw Object.assign(new Error('Approved command could not be started.'), { code: 'PROCESS_START_FAILED' });
    }
    const stdout = collectBoundedOutput(child.stdout);
    const stderr = collectBoundedOutput(child.stderr);
    const startedAt = now();
    let timedOut = false;
    let timeoutTimer;

    return new Promise((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        clearTimeout(timeoutTimer);
        signal?.removeEventListener('abort', onAbort);
      };
      const fail = (error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(error);
      };
      let terminating = false;
      let termination;
      const terminate = () => {
        if (terminating) return;
        terminating = true;
        termination = Promise.resolve().then(() => terminateProcessTree(child)).catch((cause) => fail(Object.assign(
          new Error('Approved command termination could not be confirmed.', { cause }),
          { code: 'PROCESS_TERMINATION_UNCONFIRMED' },
        )));
      };
      const onAbort = () => terminate();
      timeoutTimer = setTimeout(() => {
        timedOut = true;
        terminate();
      }, command.timeout_seconds * 1000);
      signal?.addEventListener('abort', onAbort, { once: true });
      if (signal?.aborted) onAbort();
      child.once('error', () => fail(Object.assign(new Error('Approved command could not be started.'), { code: 'PROCESS_START_FAILED' })));
      child.once('close', async (exitCode) => {
        if (termination) await termination;
        if (settled) return;
        settled = true;
        cleanup();
        if (signal?.aborted) { reject(signal.reason); return; }
        resolve({
          command_id: command.id,
          command: [command.executable, ...command.arguments].join(' '),
          exit_code: Number.isInteger(exitCode) ? exitCode : null,
          timed_out: timedOut,
          duration_ms: Math.max(0, Math.round(now() - startedAt)),
          stdout: sanitizeOutput(stdout()),
          stderr: sanitizeOutput(stderr()),
        });
      });
    });
  }

  return Object.freeze({ run });
}
