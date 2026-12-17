import properLockfile from 'proper-lockfile';
import { lstat } from 'node:fs/promises';

export function createNodeProjectMutationLock({ root, pathApi, acquireLock = properLockfile.lock, inspectDirectory = lstat } = {}) {
  if (typeof root !== 'string' || typeof pathApi?.isAbsolute !== 'function' || !pathApi.isAbsolute(root)
      || typeof pathApi.join !== 'function' || typeof acquireLock !== 'function' || typeof inspectDirectory !== 'function') {
    throw new TypeError('Project mutation lock requires an absolute root and path and lock adapters.');
  }
  return async function acquireProjectMutationLock() {
    const info = await inspectDirectory(root);
    if (!info.isDirectory() || info.isSymbolicLink()) {
      throw Object.assign(new Error('Project mutation lock refuses a linked or invalid root.'), { code: 'UNSAFE_DIRECTORY' });
    }
    try {
      return await acquireLock(root, {
        lockfilePath: pathApi.join(root, '.ataraxia-project-mutation.lock'),
        stale: 120_000,
        update: 30_000,
        retries: { retries: 30, minTimeout: 50, maxTimeout: 150, factor: 1.2 },
      });
    } catch (error) {
      if (error?.code === 'ELOCKED') {
        throw Object.assign(new Error('Project data is being changed by another process.'), { code: 'PROJECT_MUTATION_BUSY' });
      }
      throw error;
    }
  };
}
