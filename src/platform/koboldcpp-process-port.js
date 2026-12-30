import { spawn } from 'node:child_process';
import process from 'node:process';
import { performance } from 'node:perf_hooks';
import { StringDecoder } from 'node:string_decoder';
import { createProcessTreeTerminator } from './process-tree-termination.js';
import { createBackgroundProcessOptions } from './background-process-options.js';
import { isKoboldCppStartupStage } from '../domain/koboldcpp-startup-diagnostics.js';
import { createKoboldCppPortOwnershipInspector } from './koboldcpp-port-ownership.js';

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

function classifyStartupOutput(text, platform) {
  if (platform === 'win32') {
    // 起動アダプターが返す数値だけを分類し、パスや出力本文は保存しない。
    const launchError = /(?:^|[\r\n])Hidden console launch failed \(Win32 (\d{1,5})\)\./u.exec(text);
    if (launchError) {
      const reason = { 2: 'executable_missing', 3: 'executable_missing', 5: 'permission_denied',
        126: 'dependency_missing', 1157: 'dependency_missing', 193: 'invalid_image', 216: 'invalid_image' }[launchError[1]];
      if (reason) return reason;
    }
  }
  if (/out of (?:device |gpu |cuda )?memory|cuda_error_out_of_memory|(?:failed|unable) to allocate (?:gpu |cuda )?memory/iu.test(text)) return 'out_of_memory';
  if (/(?:vk_error_(?:incompatible_driver|initialization_failed)|cuda_error_(?:no_device|initialization_error|insufficient_driver)|(?:failed|unable) to initialize (?:vulkan|cuda))/iu.test(text)) return 'gpu_initialization';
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

export function createKoboldCppProcessPort({ spawnImpl = spawn, fetchImpl = globalThis.fetch, now = () => performance.now(), delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  stopGraceMs = 5000, platform = process.platform, backend = 'koboldcpp', terminateProcessTree = createProcessTreeTerminator({ platform, spawnProcess: spawnImpl }),
  inspectPortOwnership = createKoboldCppPortOwnershipInspector({ platform }) } = {}) {
  if (!['win32', 'darwin', 'linux'].includes(platform)) {
    throw new TypeError(`KoboldCpp process adapter requires a supported platform. (platform: ${platform})`);
  }
  if (typeof inspectPortOwnership !== 'function') throw new TypeError('Port ownership inspection is required.');
  const ownershipError = (code) => Object.assign(new Error('KoboldCpp port ownership could not be established.'), { code });
  async function inspect(port, pid, signal, ownsPid) {
    const owner = await inspectPortOwnership({ port, pid, signal, ...(ownsPid ? { ownsPid } : {}) });
    signal?.throwIfAborted();
    if (owner === 'foreign') throw ownershipError('EADDRINUSE');
    if (!['owned', 'unbound'].includes(owner)) throw ownershipError('KOBOLDCPP_PORT_OWNERSHIP_UNKNOWN');
    return owner;
  }
  return Object.freeze({
    ensurePortAvailable: async ({ host, port, signal }) => {
      if (host !== '127.0.0.1' || !Number.isSafeInteger(port) || port < 1 || port > 65535) throw new TypeError('Invalid KoboldCpp endpoint.');
      if (await inspect(port, undefined, signal) !== 'unbound') throw ownershipError('EADDRINUSE');
    },
    startProcess: async ({ executablePath, args, cwd }) => {
      const child = spawnImpl(executablePath, [...args], createBackgroundProcessOptions({
        platform, cwd, stdio: ['ignore', 'pipe', 'pipe'],
      }));
      // exit は標準出力の終了より先に発生することがある。
      const outputClosed = new Promise((resolve) => child.once('close', resolve));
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
            const reason = classifyStartupOutput(sample, platform);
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
          resolve({ pid: child.pid, listenerPid: child.ataraxiaListenerPid, ownsPid: child.ataraxiaOwnsPid, onExit: (handler) => child.once('exit', handler), raw: child,
            waitForStartupOutput: async () => {
              if (child.exitCode == null && child.signalCode == null) return;
              // 子孫がパイプを保持していても起動失敗の通知を無期限に待たせない。
              let timer;
              try {
                await Promise.race([outputClosed, new Promise((done) => { timer = setTimeout(done, 500); })]);
              } finally {
                clearTimeout(timer);
              }
            },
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
      // 起動契約が指定するループバック以外へ準備確認を送らない。
      if (host !== '127.0.0.1' || !Number.isSafeInteger(port) || port < 1 || port > 65535) {
        throw new TypeError('KoboldCpp readiness endpoint must use the configured loopback host and a valid port.');
      }
      const end = now() + timeoutMs;
      let listenerPid = child.pid ?? child.raw.pid;
      if (child.listenerPid) {
        let timer, onAbort;
        try {
          listenerPid = await Promise.race([child.listenerPid, new Promise((resolve) => {
            timer = setTimeout(() => resolve(null), Math.min(5000, Math.max(1, timeoutMs)));
            onAbort = () => resolve(null);
            signal?.addEventListener('abort', onAbort, { once: true });
            if (signal?.aborted) onAbort();
          })]);
        } finally { clearTimeout(timer); if (onAbort) signal?.removeEventListener('abort', onAbort); }
        signal?.throwIfAborted();
        if (!Number.isSafeInteger(listenerPid) || listenerPid < 1) throw ownershipError('KOBOLDCPP_PORT_OWNERSHIP_UNKNOWN');
      }
      let probes = [];
      let firstAttempt = Number.isFinite(timeoutMs) && timeoutMs > 0;
      async function probe(route, options, isValid) {
        // 各応答の直前に待受 PID を確認し、切替後の別プロセスへ照会しない。
        if (child.raw.exitCode !== null || child.raw.signalCode !== null
            || await inspect(port, listenerPid, signal, child.ownsPid) !== 'owned'
            || child.raw.exitCode !== null || child.raw.signalCode !== null) return false;
        const started = now();
        let statusCode = null;
        let outcome = 'connection_error';
        try {
          const response = await fetchImpl(`http://${host}:${port}${route}`, options);
          if (Number.isSafeInteger(response.status) && response.status >= 100 && response.status <= 599) statusCode = response.status;
          if (!response.ok) { outcome = 'http_error'; return false; }
          outcome = 'invalid_response';
          const body = await response.json();
          if (!isValid(body)) return false;
          outcome = 'ready';
          return true;
        } catch (error) {
          if (findSocketPermissionDenial(error)) outcome = 'permission_denied';
          else if (error?.name === 'TimeoutError' || error?.name === 'AbortError') outcome = 'timeout';
          throw error;
        } finally {
          probes.push({ route, elapsedMs: Math.max(0, Math.min(180_000, Math.round(now() - started))), statusCode, outcome });
        }
      }
      while (firstAttempt || now() < end) {
        firstAttempt = false;
        if (signal?.aborted) signal.throwIfAborted();
        if (child.raw.exitCode !== null || child.raw.signalCode !== null) {
          throw Object.assign(new Error('KoboldCpp exited before the local port became ready.'), { probes });
        }
        probes = [];
        let ready = false;
        try {
          const deadline = AbortSignal.timeout(Math.max(1, Math.min(1500, Math.ceil(end - now()))));
          const requestSignal = signal ? AbortSignal.any([signal, deadline]) : deadline;
          const options = {
            method: 'GET', redirect: 'error', credentials: 'omit', cache: 'no-store',
            signal: requestSignal,
          };
          if (backend === 'llama-cpp') {
            if (await probe('/health', options, body => body?.status === 'ok')) {
              ready = await probe('/v1/models', options, body => Array.isArray(body?.data)
                && body.data.some(item => typeof item?.id === 'string' && item.id.trim()));
            }
          } else if (await probe('/api/extra/version', options, (body) => typeof body?.version === 'string' && Boolean(body.version.trim()))) {
            ready = await probe('/api/v1/model', options, (body) => body !== null && typeof body === 'object' && !Array.isArray(body)
              && typeof body.result === 'string' && body.result.trim().length > 0 && body.result.trim() !== 'koboldcpp/protected-model');
          }
        } catch (error) {
          if (signal?.aborted) throw error;
          if (['EADDRINUSE', 'KOBOLDCPP_PORT_OWNERSHIP_UNKNOWN'].includes(error?.code)) throw error;
          if (findSocketPermissionDenial(error)) {
            throw Object.assign(new Error('KoboldCpp readiness probe was denied local socket permissions.'),
              { code: 'LOCAL_SOCKET_PERMISSION_DENIED', probes });
          }
          ready = false;
        }
        if (ready && child.raw.exitCode === null && child.raw.signalCode === null
            && await inspect(port, listenerPid, signal, child.ownsPid) === 'owned'
            && child.raw.exitCode === null && child.raw.signalCode === null) return { probes: backend === 'llama-cpp' ? [] : probes };
        if (signal?.aborted) signal.throwIfAborted();
        const remaining = end - now();
        if (remaining > 0) await delay(Math.min(250, remaining));
      }
      throw Object.assign(new Error('KoboldCpp readiness timed out.'), { code: 'KOBOLDCPP_READINESS_TIMEOUT', probes });
    },
    stopProcess: async (child) => {
      const processRef = child.raw;
      if (processRef.exitCode !== null || processRef.signalCode !== null) return;
      await terminateProcessTree(processRef, { graceMs: stopGraceMs, forceWaitMs: stopGraceMs });
    },
  });
}
