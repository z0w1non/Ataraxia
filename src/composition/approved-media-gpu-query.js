import { basename } from 'node:path';
import { resolveAllowedCommand } from '../domain/command-policy.js';
import { createApprovedNvidiaCapacityQuery } from '../platform/electron-media-gpu-inventory.js';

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
        return processRunner.run({ ...resolved, timeout_seconds: Math.min(resolved.timeout_seconds, command.timeout_seconds) },
          directory, { signal: authorizedSignal });
      }, { signal });
    },
  });
}
