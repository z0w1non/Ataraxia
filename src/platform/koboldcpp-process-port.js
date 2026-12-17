import { spawn } from 'node:child_process';
import process from 'node:process';
import { StringDecoder } from 'node:string_decoder';
import { createProcessTreeTerminator } from './process-tree-termination.js';
import { isKoboldCppStartupStage } from '../domain/koboldcpp-startup-diagnostics.js';

function latestStartupStage(text, previousLength) {
  const patterns = [
    ['model_loading', /loading (?:the )?model|llama_model_loader|load_model:/giu],
    ['backend_initialization', /ggml_cuda_init|initializing (?:cuda|vulkan|gpu|backend)/giu],
    ['server_starting', /starting (?:the )?(?:api |http )?server|launching (?:the )?(?:api |http )?server/giu],
    ['api_ready', /api server (?:is )?listening|server listening (?:at|on)/giu],
  ];
  let latest = null;
  let end = previousLength;
  for (const [stage, pattern] of patterns) {
    for (const match of text.matchAll(pattern)) {
      const matchEnd = match.index + match[0].length;
      if (matchEnd > end) { latest = stage; end = matchEnd; }
    }
  }
  return latest;
}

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

function classifyStartupOutput(text) {
  if (/out of (?:device |gpu |cuda )?memory|cuda_error_out_of_memory|(?:failed|unable) to allocate (?:gpu |cuda )?memory/iu.test(text)) return 'out_of_memory';
  if (/address already in use|eaddrinuse|only one usage of each socket address/iu.test(text)) return 'address_in_use';
  if (/(?:model|gguf).{0,80}(?:not found|does not exist|failed to (?:load|open)|cannot (?:load|open))|(?:failed|unable) to (?:load|open).{0,40}(?:model|gguf)/iu.test(text)) return 'model_unavailable';
  if (/permission denied|access is denied|eacces|eperm/iu.test(text)) return 'permission_denied';
  return 'unknown';
}

function classifyWindowsStartupExit(platform, exitCode) {
  if (platform !== 'win32' || !Number.isSafeInteger(exitCode)
      || exitCode < -0x80000000 || exitCode > 0xffffffff) return 'unknown';
  // Microsoft MS-ERREF の NTSTATUS。終了状態から根本原因までは断定しない。
  return ({ 0xc0000135: 'dependency_missing', 0xc000007b: 'invalid_image',
    0xc0000005: 'access_violation', 0xc000001d: 'illegal_instruction', 0xc0000017: 'out_of_memory' })[exitCode >>> 0] ?? 'unknown';
}

export function createKoboldCppProcessPort({ spawnImpl = spawn, fetchImpl = globalThis.fetch, delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  stopGraceMs = 5000, platform = process.platform, terminateProcessTree = createProcessTreeTerminator({ platform, spawnProcess: spawnImpl }) } = {}) {
  if (!['win32', 'darwin', 'linux'].includes(platform)) {
    throw new TypeError(`KoboldCpp process adapter requires a supported platform. (platform: ${platform})`);
  }
  return Object.freeze({
    startProcess: async ({ executablePath, args, cwd }) => {
      const child = spawnImpl(executablePath, [...args], { cwd, windowsHide: true, shell: false,
        detached: platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
      let collecting = true;
      let startupReason = 'unknown';
      let lastStage = null;
      const observed = { stdout: false, stderr: false };
      const tails = { stdout: '', stderr: '' };
      const createCollector = (stream) => {
        const decoder = new StringDecoder('utf8');
        return (chunk) => {
          if (collecting && Buffer.byteLength(chunk) > 0) observed[stream] = true;
          if (!collecting || startupReason !== 'unknown') return;
          const text = decoder.write(Buffer.from(chunk));
          for (let offset = 0; offset < text.length; offset += 1024) {
            const sample = tails[stream] + text.slice(offset, offset + 1024);
            const stage = latestStartupStage(sample, tails[stream].length);
            if (isKoboldCppStartupStage(stage)) lastStage = stage;
            const reason = classifyStartupOutput(sample);
            if (reason !== 'unknown') {
              startupReason = reason;
              tails.stdout = ''; tails.stderr = '';
              return;
            }
            tails[stream] = sample.slice(-256);
          }
        };
      };
      child.stdout?.on('data', createCollector('stdout'));
      child.stderr?.on('data', createCollector('stderr'));
      child.stdout?.on('error', () => {});
      child.stderr?.on('error', () => {});
      return new Promise((resolve, reject) => {
        let settled = false;
        child.once('error', (error) => { if (!settled) { settled = true; reject(error); } });
        child.once('spawn', () => {
          if (settled) return;
          settled = true;
          resolve({ pid: child.pid, onExit: (handler) => child.once('exit', handler), raw: child,
            getStartupDiagnostics: () => {
              const reason = collecting && startupReason === 'unknown'
                ? classifyWindowsStartupExit(platform, child.exitCode) : startupReason;
              const signal = collecting && reason === 'unknown'
                && ['SIGSEGV', 'SIGABRT', 'SIGILL', 'SIGBUS', 'SIGFPE', 'SIGKILL', 'SIGTERM', 'SIGINT'].includes(child.signalCode)
                ? child.signalCode : null;
              const observedOutput = observed.stdout && observed.stderr ? 'both'
                : observed.stdout ? 'stdout' : observed.stderr ? 'stderr' : null;
              const exitCode = child.exitCode;
              const windowsStatus = collecting && platform === 'win32' && reason === 'unknown'
                && Number.isSafeInteger(exitCode) && exitCode >= -0x80000000 && exitCode <= 0xffffffff
                && (exitCode >>> 0) >= 0xc0000000 ? exitCode >>> 0 : null;
              return { reason, exitCode: Number.isSafeInteger(child.exitCode) ? child.exitCode : null,
                ...(signal ? { signal } : {}),
                ...(windowsStatus !== null ? { windowsStatus } : {}),
                ...(collecting && reason === 'unknown' && observedOutput ? { observedOutput } : {}),
                ...(collecting && lastStage ? { lastStage } : {}) };
            },
            clearStartupDiagnostics: () => {
              collecting = false; startupReason = 'unknown'; lastStage = null; tails.stdout = ''; tails.stderr = '';
            },
          });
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
          const options = {
            method: 'GET', redirect: 'error', credentials: 'omit', cache: 'no-store',
            signal: requestSignal,
          };
          const versionResponse = await fetchImpl(`http://${host}:${port}/api/extra/version`, options);
          const version = versionResponse.ok ? await versionResponse.json() : null;
          if (typeof version?.version === 'string' && version.version.trim()) {
            const response = await fetchImpl(`http://${host}:${port}/api/v1/model`, options);
            if (response.ok) {
              const body = await response.json();
              ready = body !== null && typeof body === 'object' && !Array.isArray(body)
                && typeof body.result === 'string' && body.result.trim().length > 0
                && body.result.trim() !== 'koboldcpp/protected-model';
            }
          }
        } catch (error) {
          if (signal?.aborted) throw error;
          if (findSocketPermissionDenial(error)) {
            throw Object.assign(new Error('KoboldCpp readiness probe was denied local socket permissions.'),
              { code: 'LOCAL_SOCKET_PERMISSION_DENIED' });
          }
          ready = false;
        }
        if (ready && child.raw.exitCode === null && child.raw.signalCode === null) return;
        if (signal?.aborted) signal.throwIfAborted();
        await delay(250);
      }
      throw Object.assign(new Error('KoboldCpp readiness timed out.'), { code: 'KOBOLDCPP_READINESS_TIMEOUT' });
    },
    stopProcess: async (child) => {
      const processRef = child.raw;
      if (processRef.exitCode !== null || processRef.signalCode !== null) return;
      await terminateProcessTree(processRef, { graceMs: stopGraceMs, forceWaitMs: stopGraceMs });
    },
  });
}
