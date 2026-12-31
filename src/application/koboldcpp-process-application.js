import { createKoboldCppLaunchPlan } from '../domain/koboldcpp-launch.js';
import { isKoboldCppStartupStage, sanitizeKoboldCppReadinessProbes } from '../domain/koboldcpp-startup-diagnostics.js';

const startupFailureReasons = new Set(['out_of_memory', 'gpu_initialization', 'address_in_use', 'model_unavailable',
  'permission_denied', 'executable_missing', 'local_socket_denied', 'dependency_missing', 'invalid_image',
  'access_violation', 'illegal_instruction', 'startup_timeout', 'unknown']);
const llamaValidationIssues = new Set(['LLAMA_PROFILE_INVALID', 'LLAMA_CONTEXT_INVALID', 'LLAMA_MODEL_REQUIRED',
  'LLAMA_MODEL_PATH_INVALID', 'LLAMA_MODEL_FORMAT_INVALID', 'LLAMA_BUILD_INVALID', 'LLAMA_PARAMETERS_INVALID']);

function getStartupFailure(child, error, phase) {
  const diagnostics = child?.getStartupDiagnostics?.();
  const codeReason = error?.code === 'MODEL_FILE_MISSING' ? 'model_unavailable'
    : error?.code === 'EADDRINUSE' ? 'address_in_use' : error?.code === 'LLAMA_EXECUTABLE_MISSING' ? 'executable_missing' : phase === 'spawn'
    ? { ENOENT: 'executable_missing', EACCES: 'permission_denied', EPERM: 'permission_denied', ENOEXEC: 'invalid_image' }[error?.code]
    : phase === 'readiness' && error?.code === 'LOCAL_SOCKET_PERMISSION_DENIED' ? 'local_socket_denied' : undefined;
  const reason = codeReason ?? (diagnostics?.reason && diagnostics.reason !== 'unknown' ? diagnostics.reason
    : error?.code === 'KOBOLDCPP_READINESS_TIMEOUT' ? 'startup_timeout' : diagnostics?.reason);
  const signal = reason === 'unknown' && ['SIGSEGV', 'SIGABRT', 'SIGILL', 'SIGBUS', 'SIGFPE', 'SIGKILL', 'SIGTERM', 'SIGINT'].includes(diagnostics?.signal)
    ? diagnostics.signal : null;
  const observedOutput = reason === 'unknown' && ['stdout', 'stderr', 'both'].includes(diagnostics?.observedOutput)
    ? diagnostics.observedOutput : null;
  const windowsStatus = reason === 'unknown' && Number.isSafeInteger(diagnostics?.windowsStatus)
    && diagnostics.windowsStatus >= 0xc0000000 && diagnostics.windowsStatus <= 0xffffffff
    && Number.isSafeInteger(diagnostics.exitCode) && (diagnostics.exitCode >>> 0) === diagnostics.windowsStatus
    ? diagnostics.windowsStatus : null;
  const probes = phase === 'readiness' ? sanitizeKoboldCppReadinessProbes(error?.probes) : [];
  return { reason: startupFailureReasons.has(reason) ? reason : 'unknown',
    exitCode: Number.isSafeInteger(diagnostics?.exitCode) ? diagnostics.exitCode : null,
    ...(llamaValidationIssues.has(error?.code) || error?.code === 'MODEL_FILE_MISSING' ? { validationIssue: error.code } : {}),
    ...(probes.length ? { readinessProbes: probes } : {}),
    ...(signal ? { signal } : {}), ...(observedOutput ? { observedOutput } : {}),
    ...(isKoboldCppStartupStage(diagnostics?.lastStage) ? { lastStage: diagnostics.lastStage } : {}),
    ...(windowsStatus !== null ? { windowsStatus } : {}) };
}

export function createKoboldCppProcessApplication({ getInstallation, ensureInstallation, getSettings, inspectModelFile, startProcess, waitUntilReady, stopProcess, ensurePortAvailable, writeLog, pathApi, onStatusChanged, createLaunchPlan = createKoboldCppLaunchPlan } = {}) {
  for (const [name, port] of Object.entries({ getInstallation, getSettings, startProcess, waitUntilReady, stopProcess, writeLog })) {
    if (typeof port !== 'function') throw new TypeError(`KoboldCpp process application requires ${name}.`);
  }
  if (ensureInstallation !== undefined && typeof ensureInstallation !== 'function') {
    throw new TypeError('KoboldCpp process application requires ensureInstallation to be a function when provided.');
  }
  if (ensurePortAvailable !== undefined && typeof ensurePortAvailable !== 'function') throw new TypeError('Port availability check must be a function.');
  if (inspectModelFile !== undefined && typeof inspectModelFile !== 'function') throw new TypeError('Model inspection must be a function.');
  if (onStatusChanged !== undefined && typeof onStatusChanged !== 'function') throw new TypeError('Status listener must be a function.');
  if (!pathApi || typeof pathApi.isAbsolute !== 'function') throw new TypeError('KoboldCpp process application requires the platform path adapter.');
  let active = null;
  let activeEndpoint = null;
  let startup = null;
  let transition = Promise.resolve();
  const serialize = (operation) => {
    const result = transition.then(operation);
    transition = result.catch(() => undefined);
    return result;
  };
  const stopStartupProcess = (request) => {
    if (!request.child) return Promise.resolve();
    if (!request.stopProcessPromise) {
      request.stopProcessPromise = Promise.resolve().then(() => stopProcess(request.child)).then(() => {
        request.processStopped = true;
        if (active === request.child) active = null;
      }, async (error) => {
        request.stopError = error;
        await writeLog({ event: 'koboldcpp-stop-failed', pid: request.child.pid,
          errorCode: typeof error?.code === 'string' ? error.code : null });
        throw error;
      });
      void request.stopProcessPromise.catch(() => {});
    }
    return request.stopProcessPromise;
  };
  return Object.freeze({
    getStatus: () => startup ? { state: 'starting', pid: startup.child?.pid ?? null }
      : active ? { state: 'running', pid: active.pid } : { state: 'stopped' },
    getOwnedEndpoint: () => !startup && activeEndpoint && active === activeEndpoint.child
      ? Object.freeze({ host: activeEndpoint.host, port: activeEndpoint.port }) : null,
    getOwnedModelIdentity: () => !startup && activeEndpoint && active === activeEndpoint.child && activeEndpoint.modelId
      ? Object.freeze({ host: activeEndpoint.host, port: activeEndpoint.port, model_id: activeEndpoint.modelId }) : null,
    // 再起動や接続先の推測を行わず、所有中の実行物だけを既存の準備確認で検査する。
    inspectRunning: async ({ signal } = {}) => {
      signal?.throwIfAborted();
      const endpoint = activeEndpoint;
      if (startup || !endpoint || active !== endpoint.child) {
        throw Object.assign(new Error('KoboldCpp is not running.'), { code: 'BACKEND_NOT_RUNNING' });
      }
      const readiness = await waitUntilReady({ host: endpoint.host, port: endpoint.port,
        child: endpoint.child, timeoutMs: 5000, signal });
      signal?.throwIfAborted();
      if (activeEndpoint !== endpoint || active !== endpoint.child || startup) {
        throw Object.assign(new Error('KoboldCpp changed during inspection.'), { code: 'BACKEND_CHANGED' });
      }
      return { state: 'running', pid: endpoint.child.pid, port: endpoint.port,
        probes: sanitizeKoboldCppReadinessProbes(readiness?.probes) };
    },
    start: () => {
      if (startup) return startup.operation;
      if (active) return activeEndpoint ? Promise.resolve({ state: 'running', pid: active.pid })
        : Promise.reject(Object.assign(new Error('KoboldCpp requires a successful stop before restarting.'), { code: 'BACKEND_RECOVERY_REQUIRED' }));
      const request = { controller: new AbortController(), child: null, operation: null,
        stopRequested: false, stopProcessPromise: null, processStopped: false, stopError: null };
      startup = request;
      request.operation = serialize(async () => {
        let child;
        let phase = 'preparation';
        const cancelStartup = async () => {
          if (child && !request.stopProcessPromise) stopStartupProcess(request);
          if (request.stopProcessPromise) {
            try { await request.stopProcessPromise; }
            catch (error) { request.stopError = error; }
          }
          await writeLog({ event: 'koboldcpp-start-cancelled', pid: child?.pid ?? null });
          if (child && !request.stopError) await writeLog({ event: 'koboldcpp-stopped', pid: child.pid });
          if (request.stopError) throw new Error('KoboldCpp could not be stopped. See the application log.');
          return { state: 'stopped', cancelled: true };
        };
        try {
          let installation = await getInstallation();
          if (request.controller.signal.aborted) return await cancelStartup();
          if (!installation && ensureInstallation) installation = await ensureInstallation({ signal: request.controller.signal });
          if (request.controller.signal.aborted) return await cancelStartup();
          if (!installation || typeof installation.executablePath !== 'string') throw new Error('KoboldCpp has not been installed.');
          const settings = await getSettings();
          if (request.controller.signal.aborted) return await cancelStartup();
          const plan = createLaunchPlan({ settings, executablePath: installation.executablePath, pathApi });
          if (inspectModelFile && plan.args?.[0] === '--model') {
            for (const file of [plan.args[1], ...(plan.auxiliaryFiles ?? [])]) {
              const model = await inspectModelFile(file);
              if (!model?.isFile || model.isSymbolicLink) {
                throw Object.assign(new Error('The configured model file is missing or unavailable.'), { code: 'MODEL_FILE_MISSING' });
              }
            }
          }
          if (request.controller.signal.aborted) return await cancelStartup();
          await ensurePortAvailable?.({ host: plan.host, port: plan.port, signal: request.controller.signal });
          if (request.controller.signal.aborted) return await cancelStartup();
          phase = 'spawn';
          child = await startProcess(plan);
          request.child = child;
          if (!child || !Number.isSafeInteger(child.pid)) throw new Error('KoboldCpp process did not start.');
          phase = 'readiness';
          active = child;
          child.onExit?.((code, signal) => {
            if (active === child) {
              active = null;
              activeEndpoint = null;
              if (!startup) {
                try { onStatusChanged?.({ state: 'stopped' }); } catch { /* Observers cannot change process state. */ }
              }
            }
            void writeLog({ event: 'koboldcpp-exit', pid: child.pid, exitCode: Number.isSafeInteger(code) ? code : null, signal: typeof signal === 'string' ? signal : null }).catch(() => {});
          });
          if (request.controller.signal.aborted) return await cancelStartup();
          const readiness = await waitUntilReady({ host: plan.host, port: plan.port, child, timeoutMs: 180_000,
            signal: request.controller.signal });
          if (request.controller.signal.aborted) return await cancelStartup();
          if (active !== child) throw new Error('KoboldCpp exited before startup completed.');
          const probes = sanitizeKoboldCppReadinessProbes(readiness?.probes);
          await writeLog({ event: 'koboldcpp-ready', pid: child.pid, port: plan.port,
            ...(probes.length ? { readinessProbes: probes } : {}) });
          child.clearStartupDiagnostics?.();
          if (request.controller.signal.aborted) return await cancelStartup();
          const modelPath = plan.args?.[0] === '--model' ? plan.args[1] : null;
          const modelId = typeof modelPath === 'string' && typeof pathApi.basename === 'function' ? pathApi.basename(modelPath) : null;
          activeEndpoint = { child, host: plan.host, port: plan.port, modelId };
          return { state: 'running', pid: child.pid, port: plan.port };
        } catch (error) {
          if (request.stopRequested || request.controller.signal.aborted) return await cancelStartup();
          if (phase === 'readiness') {
            try { await child?.waitForStartupOutput?.(); } catch { /* 元の起動失敗を維持する。 */ }
            if (request.stopRequested || request.controller.signal.aborted) return await cancelStartup();
          }
          const startupFailure = getStartupFailure(child, error, phase);
          if (child) {
            try {
              await stopProcess(child);
              if (active === child) { active = null; activeEndpoint = null; }
            } catch (stopError) {
              // 停止に失敗した所有ハンドルを保持し、明示的な停止で再試行できるようにする。
              await writeLog({ event: 'koboldcpp-stop-failed', pid: child.pid,
                errorCode: typeof stopError?.code === 'string' ? stopError.code : null });
            }
          }
          child?.clearStartupDiagnostics?.();
          await writeLog({ event: 'koboldcpp-start-failed', phase, pid: child?.pid ?? null,
            errorCode: typeof error?.code === 'string' && /^[A-Z_]{1,64}$/u.test(error.code) ? error.code : null, startupFailure });
          throw Object.assign(new Error('KoboldCpp could not be started or did not become ready. See the application log.'), { startupFailure });
        } finally {
          if (startup === request) startup = null;
        }
      });
      return request.operation;
    },
    stop: () => {
      const request = startup;
      if (request) {
        request.stopRequested = true;
        request.controller.abort();
        if (request.child) stopStartupProcess(request);
        return request.operation.then((result) => {
          if (request.stopError) throw new Error('KoboldCpp could not be stopped. See the application log.');
          return result.state === 'stopped' ? { state: 'stopped' } : serialize(async () => ({ state: 'stopped' }));
        });
      }
      return serialize(async () => {
      if (!active) return { state: 'stopped' };
      const child = active;
      try {
        await stopProcess(child);
        if (active === child) { active = null; activeEndpoint = null; }
        await writeLog({ event: 'koboldcpp-stopped', pid: child.pid });
        return { state: 'stopped' };
      } catch (error) {
        await writeLog({ event: 'koboldcpp-stop-failed', pid: child.pid, errorCode: typeof error?.code === 'string' ? error.code : null });
        throw new Error('KoboldCpp could not be stopped. See the application log.');
      }
      });
    },
  });
}
