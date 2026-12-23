import { access, lstat, statfs } from 'node:fs/promises';
import { constants } from 'node:fs';
import { isAbsolute } from 'node:path';
import { createWorkflowPreflight } from '../application/workflow-preflight-application.js';

// 容量以外の観測は呼出し元が明示した読み取り専用ポートに限定する。
export function createNodeWorkflowPreflight({ workspacePath, requiredBytes, inspectFileSystem = statfs,
  toolPath, inspectToolFile = lstat, accessToolFile = (path) => access(path, constants.X_OK),
  observeConnection, observeTool, observePermission } = {}) {
  if (typeof workspacePath !== 'string' || !isAbsolute(workspacePath)
      || !Number.isSafeInteger(requiredBytes) || requiredBytes < 0 || typeof inspectFileSystem !== 'function'
      || (toolPath !== undefined && (typeof toolPath !== 'string' || !isAbsolute(toolPath)))
      || typeof inspectToolFile !== 'function' || typeof accessToolFile !== 'function') {
    throw new TypeError('An absolute workspace and a nonnegative byte requirement are required.');
  }
  const observers = { connection: observeConnection, tool: observeTool, permission: observePermission };
  return createWorkflowPreflight({ observe: async (check, options) => {
    if (check.kind === 'capacity' && check.id === 'workspace_capacity') {
      const { bavail, bsize } = await inspectFileSystem(workspacePath, { bigint: true });
      if (typeof bavail !== 'bigint' || typeof bsize !== 'bigint' || bavail < 0n || bsize <= 0n) return 'unknown';
      return bavail * bsize >= BigInt(requiredBytes) ? 'available' : 'unavailable';
    }
    if (check.kind === 'tool' && check.id === 'tool_file' && toolPath !== undefined && !observeTool) {
      try {
        const info = await inspectToolFile(toolPath);
        if (!info.isFile() || info.isSymbolicLink()) return 'unavailable';
        await accessToolFile(toolPath);
        return 'available';
      } catch (error) {
        if (['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'].includes(error?.code)) return 'unavailable';
        throw error;
      }
    }
    const observer = observers[check.kind];
    return typeof observer === 'function' ? observer(check, options) : 'unknown';
  } });
}
