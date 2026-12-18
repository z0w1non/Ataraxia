import { spawn } from 'node:child_process';
import process from 'node:process';
import { TextDecoder } from 'node:util';
import { createNodePathAdapter } from './node-path-adapter.js';
import { createProcessTreeTerminator } from './process-tree-termination.js';
import { createBackgroundProcessOptions } from './background-process-options.js';

const maximumLineBytes = 1_048_576;
const windowsEnvironmentNames = ['PATH', 'PATHEXT', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'USERPROFILE',
  'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA'];
const posixEnvironmentNames = ['PATH', 'HOME', 'TMPDIR', 'LANG', 'LC_ALL', 'LC_CTYPE'];

function abortError() { return Object.assign(new Error('MCP stdio operation was cancelled.'), { name: 'AbortError' }); }

function makeLineFailure(message) { return Object.assign(new Error(message), { code: 'MCP_STDIO_PROCESS_INVALID' }); }

function buildEnvironment(readEnvironment, additionalEnvironment, platform) {
  if (!additionalEnvironment || typeof additionalEnvironment !== 'object' || Array.isArray(additionalEnvironment)
      || Object.keys(additionalEnvironment).length > 16) throw makeLineFailure('MCP stdio additional environment is invalid.');
  const environment = {};
  const keys = new Set();
  for (const name of platform === 'win32' ? windowsEnvironmentNames : posixEnvironmentNames) {
    const value = readEnvironment(name);
    if (typeof value === 'string' && value.length && !value.includes('\0')) {
      environment[name] = value;
      keys.add(name.toUpperCase());
    }
  }
  let totalBytes = 0;
  for (const [name, value] of Object.entries(additionalEnvironment)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,127}$/u.test(name) || keys.has(name.toUpperCase())
        || typeof value !== 'string' || !value || value.includes('\0')) {
      throw makeLineFailure('MCP stdio additional environment contains an invalid or reserved entry.');
    }
    const bytes = Buffer.byteLength(value, 'utf8');
    if (bytes > 4096 || (totalBytes += bytes) > 16_384) throw makeLineFailure('MCP stdio additional environment exceeds its byte limits.');
    environment[name] = value;
    keys.add(name.toUpperCase());
  }
  return environment;
}

function waitForClose(child, timeoutMs) {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve(true);
  return new Promise((resolve) => {
    let done = false;
    const finish = (closed) => { if (done) return; done = true; clearTimeout(timer); child.removeListener('close', onClose); resolve(closed); };
    const onClose = () => finish(true);
    const timer = setTimeout(() => finish(false), timeoutMs);
    child.once('close', onClose);
  });
}

export function createMcpStdioProcessPort({ spawnProcess = spawn, readEnvironment = (name) => process.env[name],
  platform = process.platform, pathApi = createNodePathAdapter({ platform }).pathApi, killProcessTree } = {}) {
  if (typeof spawnProcess !== 'function' || typeof readEnvironment !== 'function'
      || !['win32', 'darwin', 'linux'].includes(platform) || typeof pathApi?.isAbsolute !== 'function'
      || (killProcessTree !== undefined && typeof killProcessTree !== 'function')) {
    throw new TypeError(`MCP stdio process adapter requires a supported platform, spawn, environment, and termination ports. (platform: ${platform})`);
  }
  const terminate = killProcessTree ?? createProcessTreeTerminator({ platform, spawnProcess, readEnvironment });

  async function start(command, workingDirectory, additionalEnvironment, signal) {
    if (!command || typeof command.executable !== 'string' || !Array.isArray(command.arguments)
        || !Number.isSafeInteger(command.timeout_seconds) || command.timeout_seconds < 1 || command.timeout_seconds > 3600
        || typeof workingDirectory !== 'string' || !pathApi.isAbsolute(workingDirectory)) {
      throw makeLineFailure('MCP stdio process start information is invalid.');
    }
    if (signal?.aborted) throw abortError();
    const env = buildEnvironment(readEnvironment, additionalEnvironment, platform);
    let child;
    try {
      child = spawnProcess(command.executable, [...command.arguments], createBackgroundProcessOptions({
        platform, cwd: workingDirectory, env, stdio: ['pipe', 'pipe', 'pipe'],
      }));
    } catch { throw Object.assign(new Error('MCP stdio server process could not be started.'), { code: 'PROCESS_START_FAILED' }); }
    await new Promise((resolve, reject) => {
      const onSpawn = () => { cleanup(); resolve(); };
      const onError = () => { cleanup(); reject(Object.assign(new Error('MCP stdio server process could not be started.'), { code: 'PROCESS_START_FAILED' })); };
      const onAbort = () => {
        cleanup();
        child.once('error', () => {});
        child.once('spawn', () => {
          void terminate(child).catch(() => {}).finally(() => {
            child.stdin?.destroy();
            child.stdout?.destroy();
            child.stderr?.destroy();
          });
        });
        reject(abortError());
      };
      const cleanup = () => {
        child.removeListener('spawn', onSpawn);
        child.removeListener('error', onError);
        signal?.removeEventListener('abort', onAbort);
      };
      child.once('spawn', onSpawn);
      child.once('error', onError);
      signal?.addEventListener('abort', onAbort, { once: true });
      if (child.pid) onSpawn();
      else if (signal?.aborted) onAbort();
    });

    const session = { child, lines: [], waiters: [], pending: Buffer.alloc(0), failure: null, closed: false, disposed: false };
    function deliverLine(line) {
      const waiter = session.waiters.shift();
      if (waiter) waiter.finish(null, line);
      else {
        if (session.lines.length >= 64) { session.failure = makeLineFailure('MCP stdio server emitted too many queued lines.'); return; }
        session.lines.push(line);
      }
    }
    child.stdout.on('data', (chunk) => {
      if (session.failure) return;
      const bytes = Buffer.from(chunk);
      session.pending = Buffer.concat([session.pending, bytes]);
      let newline;
      while ((newline = session.pending.indexOf(0x0a)) >= 0) {
        let line = session.pending.subarray(0, newline);
        session.pending = session.pending.subarray(newline + 1);
        if (line.length && line.at(-1) === 0x0d) line = line.subarray(0, line.length - 1);
        if (line.length > maximumLineBytes) { session.failure = makeLineFailure('MCP stdio server response exceeds 1 MiB.'); break; }
        try { deliverLine(new TextDecoder('utf-8', { fatal: true }).decode(line)); }
        catch { session.failure = makeLineFailure('MCP stdio server emitted invalid UTF-8.'); break; }
      }
      if (session.pending.length > maximumLineBytes) session.failure = makeLineFailure('MCP stdio server response exceeds 1 MiB.');
      if (session.failure) for (const waiter of session.waiters.splice(0)) waiter.finish(session.failure);
    });
    child.stderr.on('data', () => {});
    child.once('error', () => {
      session.failure = Object.assign(new Error('MCP stdio server process failed.'), { code: 'PROCESS_IO_FAILED' });
      for (const waiter of session.waiters.splice(0)) waiter.finish(session.failure);
    });
    child.once('close', () => {
      session.closed = true;
      for (const waiter of session.waiters.splice(0)) waiter.finish(session.failure, null);
    });
    if (signal) {
      const onAbort = () => { void stop(session).catch(() => {}); };
      session.abortSignal = signal;
      session.onAbort = onAbort;
      signal.addEventListener('abort', onAbort, { once: true });
      if (signal.aborted) {
        await stop(session);
        throw abortError();
      }
    }
    return session;
  }

  async function writeLine(session, line, signal) {
    if (!session || session.disposed || session.closed || !session.child.stdin.writable) throw makeLineFailure('MCP stdio server process is not running.');
    if (signal?.aborted) throw abortError();
    if (typeof line !== 'string' || line.includes('\n') || line.includes('\r') || Buffer.byteLength(line, 'utf8') > maximumLineBytes) {
      throw makeLineFailure('MCP stdio request line is invalid or exceeds 1 MiB.');
    }
    await new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error) => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener('abort', onAbort);
        if (error) reject(error); else resolve();
      };
      const onAbort = () => finish(abortError());
      signal?.addEventListener('abort', onAbort, { once: true });
      try {
        session.child.stdin.write(`${line}\n`, 'utf8', (error) =>
          finish(error ? makeLineFailure('MCP stdio request could not be written.') : null));
      } catch { finish(makeLineFailure('MCP stdio request could not be written.')); }
    });
  }

  async function readLine(session, requestedMaximumBytes, timeoutSeconds, signal) {
    if (!session || session.disposed || !Number.isSafeInteger(requestedMaximumBytes) || requestedMaximumBytes < 1
        || requestedMaximumBytes > maximumLineBytes || !Number.isSafeInteger(timeoutSeconds) || timeoutSeconds < 1 || timeoutSeconds > 300) {
      throw makeLineFailure('MCP stdio response limits are invalid.');
    }
    if (session.failure) throw session.failure;
    if (session.lines.length) {
      const line = session.lines.shift();
      if (Buffer.byteLength(line, 'utf8') > requestedMaximumBytes) throw makeLineFailure('MCP stdio server response exceeds its byte limit.');
      return line;
    }
    if (session.closed) return null;
    if (signal?.aborted) throw abortError();
    const line = await new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        const index = session.waiters.indexOf(waiter);
        if (index >= 0) session.waiters.splice(index, 1);
        if (error) reject(error); else resolve(value);
      };
      const onAbort = () => finish(abortError());
      const timer = setTimeout(() => finish(Object.assign(new Error('MCP stdio server response timed out.'), { code: 'MCP_STDIO_TIMEOUT' })), timeoutSeconds * 1000);
      const waiter = { finish };
      session.waiters.push(waiter);
      signal?.addEventListener('abort', onAbort, { once: true });
    });
    if (line === null) return null;
    if (Buffer.byteLength(line, 'utf8') > requestedMaximumBytes) throw makeLineFailure('MCP stdio server response exceeds its byte limit.');
    return line;
  }

  async function stop(session) {
    if (!session || session.stopComplete) return;
    if (session.stopping) return session.stopping;
    session.disposed = true;
    session.abortSignal?.removeEventListener('abort', session.onAbort);
    for (const waiter of session.waiters.splice(0)) waiter.finish(abortError());
    session.stopping = (async () => {
      try {
        if (!session.closed) {
          await terminate(session.child);
          if (!await waitForClose(session.child, 2_000)) {
            throw Object.assign(new Error('MCP stdio server did not close after termination.'), { code: 'PROCESS_TREE_STOP_TIMEOUT' });
          }
        }
        session.stopComplete = true;
      } finally {
        try { session.child.stdin.destroy(); } catch { /* Streams can close before teardown. */ }
        try { session.child.stdout.destroy(); } catch { /* Streams can close before teardown. */ }
        try { session.child.stderr.destroy(); } catch { /* Streams can close before teardown. */ }
      }
    })();
    try { await session.stopping; }
    finally { session.stopping = null; }
  }

  return Object.freeze({ start, writeLine, readLine, stop });
}
