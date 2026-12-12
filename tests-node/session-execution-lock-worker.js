import { createNodePathAdapter } from '../src/platform/node-path-adapter.js';
import { createNodeSessionExecutionLock } from '../src/platform/node-session-execution-lock.js';

const [mode, sessionPath, staleArgument, updateArgument] = process.argv.slice(2);
const stale = Number(staleArgument);
const update = Number(updateArgument);
const acquireSessionExecutionLock = createNodeSessionExecutionLock({
  pathApi: createNodePathAdapter().pathApi,
  resolveSessionPath: () => sessionPath,
  ...(Number.isSafeInteger(stale) && stale > 0 ? { stale } : {}),
  ...(Number.isSafeInteger(update) && update > 0 ? { update } : {}),
});

try {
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
} catch (error) {
  process.stdout.write(error?.code === 'WORKFLOW_ALREADY_RUNNING' ? 'LOCK_BUSY\n' : 'LOCK_FAILED\n');
  process.exitCode = error?.code === 'WORKFLOW_ALREADY_RUNNING' ? 23 : 1;
}
