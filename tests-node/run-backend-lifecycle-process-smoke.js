// Explicit integration smoke. Owns only the children it starts and uses no network.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createBackendLifecycleApplication } from '../src/application/backend-lifecycle-application.js';

const children = new Set();
const fixture = `process.on('message', (message) => {
  if (message === 'stop') process.exit(0);
  if (message === 'fail') process.exit(2);
}); process.send('ready');`;
function deadline(promise, label) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(label + ' timed out')), 5000);
  })]).finally(() => clearTimeout(timer));
}
const port = {
  inspect: async () => ({ condition: 'available' }),
  reserveEndpoint: async () => ({}),
  releaseEndpoint: async () => {},
  launch: async () => {
    const child = spawn(process.execPath, ['-e', fixture], {
      stdio: ['ignore', 'ignore', 'pipe', 'ipc'], shell: false, windowsHide: true
    });
    children.add(child);
    child.once('close', () => children.delete(child));
    const ready = once(child, 'message').then(([message]) => message === 'ready');
    const closed = once(child, 'close');
    return { child, ready, closed };
  },
  waitReady: async (handle) => deadline(Promise.race([
    handle.ready, handle.closed.then(() => { throw new Error('Child exited before readiness'); })
  ]), 'readiness'),
  stop: async ({ child, closed }) => {
    if (child.exitCode === null && child.signalCode === null && child.connected) child.send('stop');
    await deadline(closed, 'stop');
  },
  onExit: ({ child }, callback) => {
    child.on('exit', callback);
    return () => child.off('exit', callback);
  }
};
const app = createBackendLifecycleApplication({ timeoutMs: 6000, authorize: () => true, entries: [{
  descriptor: { id: 'fixture', mode: 'managed', capabilities: ['image'], version: '1', storageRef: null }, port
}] });
try {
  const [first, duplicate] = await Promise.all([app.start('fixture'), app.start('fixture')]);
  assert.equal(first.state, 'waiting');
  assert.equal(duplicate.owned, true);
  assert.equal(children.size, 1);
  const release = app.beginGeneration('fixture');
  assert.equal(app.status('fixture').state, 'generating');
  release();
  const [child] = children;
  const exited = once(child, 'exit');
  child.send('fail');
  await deadline(exited, 'failure');
  assert.equal(app.status('fixture').state, 'failed');
  assert.equal((await app.recover('fixture')).state, 'waiting');
  assert.equal((await app.restart('fixture')).state, 'waiting');
  assert.equal((await app.stop('fixture')).owned, false);
  process.stdout.write('Backend process lifecycle smoke passed.\n');
} finally {
  // On failure, terminate only the exact child handles created by this smoke.
  for (const child of children) {
    const closed = once(child, 'close');
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await deadline(closed, 'fixture cleanup');
  }
}
