import { createNodePathAdapter } from '../src/platform/node-path-adapter.js';
import { createNodeSessionExecutionLock } from '../src/platform/node-session-execution-lock.js';
import { createNodeProjectMutationLock } from '../src/platform/node-project-mutation-lock.js';
import { createNodeFileSystemAdapter } from '../src/platform/node-file-system-adapter.js';
import { createProjectStore } from '../src/application/project-store.js';
import fs from 'node:fs';
import properLockfile from 'proper-lockfile';

const [mode, sessionPath, staleArgument, updateArgument] = process.argv.slice(2);
const stale = Number(staleArgument);
const update = Number(updateArgument);
const acquireSessionExecutionLock = createNodeSessionExecutionLock({
  pathApi: createNodePathAdapter().pathApi,
  resolveSessionPath: () => sessionPath,
  ...(Number.isSafeInteger(stale) && stale > 0 ? { stale } : {}),
  ...(Number.isSafeInteger(update) && update > 0 ? { update } : {}),
});

function observedProjectLock(root, pathApi) {
  let reported = false;
  const observedFs = Object.create(fs);
  observedFs.mkdir = (...args) => {
    const callback = args.pop();
    fs.mkdir(...args, (error, ...result) => {
      if (!reported && error?.code === 'EEXIST') {
        reported = true;
        process.stdout.write('PROJECT_LOCK_CONTENDED\n');
      }
      callback(error, ...result);
    });
  };
  return createNodeProjectMutationLock({ root, pathApi,
    acquireLock: (directory, options) => properLockfile.lock(directory, { ...options, fs: observedFs }) });
}

try {
  if (mode === 'project-session-lock') {
    const paths = createNodePathAdapter();
    const acquire = createNodeSessionExecutionLock({ pathApi: paths.pathApi, resolveSessionPath: () => sessionPath,
      acquireProjectMutationLock: observedProjectLock(staleArgument, paths.pathApi) });
    process.stdout.write('PROJECT_SESSION_STARTED\n');
    const release = await acquire({ projectName: 'Research', sessionId: 'session-a' });
    await release();
    process.stdout.write('PROJECT_SESSION_COMPLETED\n');
  } else if (mode === 'project-write') {
    const paths = createNodePathAdapter();
    const store = createProjectStore({ root: sessionPath, paths, fileSystem: createNodeFileSystemAdapter(),
      acquireProjectMutationLock: observedProjectLock(sessionPath, paths.pathApi) });
    process.stdout.write('PROJECT_WRITE_STARTED\n');
    await store.setProjectQuickRequests('Research', []);
    process.stdout.write('PROJECT_WRITE_COMPLETED\n');
  } else {
  const release = await acquireSessionExecutionLock({ projectName: 'Research', sessionId: 'session-a' });
  if (mode === 'hold') {
    process.stdout.write('LOCK_ACQUIRED\n');
    await new Promise((resolve) => process.stdin.once('data', resolve));
    await release();
    process.stdout.write('LOCK_RELEASED\n');
  } else {
    await release();
    process.stdout.write('LOCK_ACQUIRED_AND_RELEASED\n');
  }
  }
} catch (error) {
  process.stdout.write(error?.code === 'WORKFLOW_ALREADY_RUNNING' ? 'LOCK_BUSY\n' : 'LOCK_FAILED\n');
  process.exitCode = error?.code === 'WORKFLOW_ALREADY_RUNNING' ? 23 : 1;
}
