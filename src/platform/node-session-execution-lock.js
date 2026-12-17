import properLockfile from 'proper-lockfile';

const staleAfterMs = 24 * 60 * 60 * 1000;
const updateEveryMs = 8 * 60 * 60 * 1000;

export function createNodeSessionExecutionLock({ pathApi, resolveSessionPath,
  acquireLock = properLockfile.lock, acquireProjectMutationLock, stale = staleAfterMs, update = updateEveryMs } = {}) {
  if (typeof pathApi?.join !== 'function' || typeof pathApi?.isAbsolute !== 'function'
      || typeof resolveSessionPath !== 'function' || typeof acquireLock !== 'function'
      || (acquireProjectMutationLock !== undefined && typeof acquireProjectMutationLock !== 'function')
      || !Number.isSafeInteger(stale) || stale < 2_000
      || !Number.isSafeInteger(update) || update < 1_000 || update > stale / 2) {
    throw new TypeError('Node Session execution lock requires valid path, resolver, lock adapter, and lease timing dependencies.');
  }

  return async function acquireSessionExecutionLock({ projectName, sessionId } = {}) {
    if (typeof projectName !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(projectName)
        || typeof sessionId !== 'string' || !/^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u.test(sessionId)) {
      throw new TypeError('Session execution lock requires a project and Session identity.');
    }
    const sessionPath = resolveSessionPath(projectName, sessionId);
    if (typeof sessionPath !== 'string' || !pathApi.isAbsolute(sessionPath)) {
      throw new TypeError('Session execution lock requires an absolute Session path.');
    }
    const releaseProject = acquireProjectMutationLock ? await acquireProjectMutationLock() : async () => {};
    if (typeof releaseProject !== 'function') throw new TypeError('Project mutation lock must return a release function.');
    let releaseSession;
    let failure;
    try {
      try {
        releaseSession = await acquireLock(sessionPath, {
          lockfilePath: pathApi.join(sessionPath, '.ataraxia-run.lock'),
          stale,
          update,
          retries: 0,
        });
        if (typeof releaseSession !== 'function') throw new TypeError('Session lock must return a release function.');
      } catch (error) {
        if (error?.code === 'ELOCKED') {
          throw Object.assign(new Error('A workflow is already running for this session.'), {
            code: 'WORKFLOW_ALREADY_RUNNING',
          });
        }
        throw error;
      }
    } catch (error) {
      failure = error;
      throw error;
    } finally {
      try { await releaseProject(); }
      catch (error) {
        if (typeof releaseSession === 'function') {
          try { await releaseSession(); }
          catch (sessionError) { throw new AggregateError([error, sessionError], 'Session and project lock release failed.'); }
        }
        if (failure) throw new AggregateError([failure, error], 'Session lock acquisition and project release failed.');
        throw error;
      }
    }
    return releaseSession;
  };
}
