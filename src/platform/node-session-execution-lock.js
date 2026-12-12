import properLockfile from 'proper-lockfile';

const staleAfterMs = 24 * 60 * 60 * 1000;
const updateEveryMs = 8 * 60 * 60 * 1000;

export function createNodeSessionExecutionLock({ pathApi, resolveSessionPath,
  acquireLock = properLockfile.lock, stale = staleAfterMs, update = updateEveryMs } = {}) {
  if (typeof pathApi?.join !== 'function' || typeof pathApi?.isAbsolute !== 'function'
      || typeof resolveSessionPath !== 'function' || typeof acquireLock !== 'function'
      || !Number.isSafeInteger(stale) || stale < 2_000
      || !Number.isSafeInteger(update) || update < 1_000 || update > stale / 2) {
    throw new TypeError('Node Session execution lock requires valid path, resolver, lock adapter, and lease timing dependencies.');
  }

  return async function acquireSessionExecutionLock({ projectName, sessionId } = {}) {
    if (typeof projectName !== 'string' || !projectName.trim()
        || typeof sessionId !== 'string' || !sessionId.trim()) {
      throw new TypeError('Session execution lock requires a project and Session identity.');
    }
    const sessionPath = resolveSessionPath(projectName, sessionId);
    if (typeof sessionPath !== 'string' || !pathApi.isAbsolute(sessionPath)) {
      throw new TypeError('Session execution lock requires an absolute Session path.');
    }
    try {
      return await acquireLock(sessionPath, {
        lockfilePath: pathApi.join(sessionPath, '.ataraxia-run.lock'),
        stale,
        update,
        retries: 0,
      });
    } catch (error) {
      if (error?.code === 'ELOCKED') {
        throw Object.assign(new Error('A workflow is already running for this session.'), {
          code: 'WORKFLOW_ALREADY_RUNNING',
        });
      }
      throw error;
    }
  };
}
