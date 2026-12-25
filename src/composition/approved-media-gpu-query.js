import { basename, isAbsolute } from 'node:path';
import { getTaskApprovedCommandIds, resolveAllowedCommand } from '../domain/command-policy.js';
import { createApprovedNvidiaCapacityQuery } from '../platform/electron-media-gpu-inventory.js';
import { createMediaCapacityObservation } from './media-capacity-runtime.js';

// Context and policy must come from the trusted task application, never model output.
export function createPolicyApprovedMediaGpuQuery({ executable, workingDirectory, commandId, getContext,
  getCommandSettings, testCommandRegex, hashText, agentPermissions, processRunner } = {}) {
  if (typeof executable !== 'string' || !/^nvidia-smi(?:\.exe)?$/iu.test(basename(executable))
      || typeof commandId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(commandId)
      || ![getContext, getCommandSettings, testCommandRegex, hashText, agentPermissions?.runAll, processRunner?.run]
        .every(port => typeof port === 'function')) throw new TypeError('Approved GPU query ports are required.');
  return createApprovedNvidiaCapacityQuery({ executable, workingDirectory,
    async runApproved(command, directory, { signal } = {}) {
      signal?.throwIfAborted();
      const context = await getContext();
      if (!context?.project || !context.session || !context.requestId || !context.task) {
        throw Object.assign(new Error('GPU query task approval is required.'), { code: 'COMMAND_NOT_APPROVED' });
      }
      const resolved = await resolveAllowedCommand(await getCommandSettings(), context.task,
        { command_id: commandId, arguments: command.arguments }, testCommandRegex, hashText);
      if (resolved.executable !== executable) {
        throw Object.assign(new Error('GPU query executable differs from the approved policy.'), { code: 'COMMAND_NOT_APPROVED' });
      }
      const permission = { project: context.project, session: context.session, requestId: context.requestId };
      return agentPermissions.runAll([
        { ...permission, operation: 'command.run', target: { commandId, arguments: resolved.arguments } },
        { ...permission, operation: 'process.start', target: { id: commandId, owner: 'workspace' } },
      ], async authorizedSignal => {
        authorizedSignal?.throwIfAborted();
        const current = await getContext();
        if (current?.project !== context.project || current.session !== context.session || current.requestId !== context.requestId) {
          throw Object.assign(new Error('GPU query context changed.'), { code: 'COMMAND_APPROVAL_STALE' });
        }
        const taskSnapshot = JSON.stringify(current.task);
        const latest = await resolveAllowedCommand(await getCommandSettings(), current.task,
          { command_id: commandId, arguments: command.arguments }, testCommandRegex, hashText);
        if (JSON.stringify(latest) !== JSON.stringify(resolved)) {
          throw Object.assign(new Error('GPU query policy changed.'), { code: 'COMMAND_APPROVAL_STALE' });
        }
        const finalContext = await getContext();
        if (finalContext?.project !== context.project || finalContext.session !== context.session
            || finalContext.requestId !== context.requestId || JSON.stringify(finalContext.task) !== taskSnapshot) {
          throw Object.assign(new Error('GPU query context changed.'), { code: 'COMMAND_APPROVAL_STALE' });
        }
        authorizedSignal?.throwIfAborted();
        return processRunner.run({ ...latest, timeout_seconds: Math.min(latest.timeout_seconds, command.timeout_seconds) },
          directory, { signal: authorizedSignal });
      }, { signal });
    },
  });
}

// A session-specific request is explicit. The renderer cannot choose a command, path or task.
export function createSessionMediaCapacityObservation({ getGPUInfo, getTask, getCommandSettings,
  resolveWorkspace, testCommandRegex, hashText, agentPermissions, processRunner, createId, now = Date.now } = {}) {
  if (![getGPUInfo, getTask, getCommandSettings, resolveWorkspace, testCommandRegex, hashText,
    createId, now, agentPermissions?.runAll, processRunner?.run].every(port => typeof port === 'function')) {
    throw new TypeError('Session capacity observation ports are required.');
  }
  const pending = new Map();
  const observe = createMediaCapacityObservation({ getGPUInfo });
  return async function observeSession(identity, paths, { signal } = {}) {
    const { projectName, sessionId } = identity ?? {};
    if (typeof projectName !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(projectName)
        || typeof sessionId !== 'string' || !/^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u.test(sessionId)) {
      throw new TypeError('A valid session identity is required.');
    }
    signal?.throwIfAborted();
    const task = await getTask(projectName, sessionId);
    const settings = await getCommandSettings();
    signal?.throwIfAborted();
    let ids;
    try { ids = getTaskApprovedCommandIds(settings, task, hashText); }
    catch { return observe(paths, { signal }); }
    const candidates = settings.allowed_commands.filter(rule => ids.includes(rule.id) && isAbsolute(rule.executable)
      && /^nvidia-smi(?:\.exe)?$/iu.test(basename(rule.executable)));
    if (candidates.length !== 1) return observe(paths, { signal });
    const rule = candidates[0];
    const directory = await resolveWorkspace({ projectName, sessionId, task });
    signal?.throwIfAborted();
    const taskHash = hashText(JSON.stringify(task));
    const key = hashText(JSON.stringify([projectName, sessionId, taskHash, rule]));
    const time = now();
    for (const [id, entry] of pending) if (entry.expires <= time) pending.delete(id);
    let request = pending.get(key);
    if (!request) {
      if (pending.size >= 64) return observe(paths, { signal });
      request = { id: createId(), expires: time + 120_000 };
      pending.set(key, request);
    }
    const queryNvidia = createPolicyApprovedMediaGpuQuery({ executable: rule.executable, workingDirectory: directory,
      commandId: rule.id, getContext: async () => {
        if (now() >= request.expires || pending.get(key) !== request) {
          throw Object.assign(new Error('GPU query request expired.'), { code: 'COMMAND_APPROVAL_STALE' });
        }
        const currentTask = await getTask(projectName, sessionId);
        if (hashText(JSON.stringify(currentTask)) !== taskHash) throw Object.assign(new Error('Task changed.'), { code: 'COMMAND_APPROVAL_STALE' });
        return { project: projectName, session: sessionId, requestId: request.id, task: currentTask };
      }, getCommandSettings, testCommandRegex, hashText,
      agentPermissions, processRunner });
    const capacity = createMediaCapacityObservation({ getGPUInfo, queryNvidia: async (args, options) => {
      // Concurrent diagnostics for the same approved request share its execution.
      if (!request.inFlight) {
        const flight = queryNvidia(args, options).then(result => {
          if (pending.get(key) === request) pending.delete(key);
          return result;
        });
        request.inFlight = flight;
        void flight.finally(() => { if (request.inFlight === flight) delete request.inFlight; }).catch(() => {});
      }
      const callerSignal = options?.signal;
      if (!callerSignal) return request.inFlight;
      callerSignal.throwIfAborted();
      return new Promise((resolve, reject) => {
        const abort = () => reject(callerSignal.reason);
        callerSignal.addEventListener('abort', abort, { once: true });
        request.inFlight.then(resolve, reject).finally(() => callerSignal.removeEventListener('abort', abort));
      });
    } });
    return capacity(paths, { signal });
  };
}
