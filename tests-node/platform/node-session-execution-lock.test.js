import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { createNodeSessionExecutionLock } from '../../src/platform/node-session-execution-lock.js';

test('acquires the shared Session lock path with a long lease and no retry wait', async () => {
  const calls = [];
  const acquireLock = async (...args) => { calls.push(args); return async () => { calls.push(['released']); }; };
  const acquireSessionExecutionLock = createNodeSessionExecutionLock({
    pathApi: createNodePathAdapter({ platform: 'win32' }).pathApi,
    resolveSessionPath: (projectName, sessionId) => `C:\\data\\projects\\${projectName}\\sessions\\${sessionId}`,
    acquireLock,
  });

  const release = await acquireSessionExecutionLock({ projectName: 'Research', sessionId: 'session-a' });
  await release();

  assert.equal(calls[0][0], 'C:\\data\\projects\\Research\\sessions\\session-a');
  assert.equal(calls[0][1].lockfilePath, 'C:\\data\\projects\\Research\\sessions\\session-a\\.ataraxia-run.lock');
  assert.equal(calls[0][1].retries, 0);
  assert.equal(calls[0][1].stale >= 24 * 60 * 60 * 1000, true);
  assert.equal(calls[0][1].update <= calls[0][1].stale / 2, true);
  assert.deepEqual(calls[1], ['released']);
});

test('allows lock lease timing to be shortened for isolated stale recovery tests', async () => {
  const calls = [];
  const acquireSessionExecutionLock = createNodeSessionExecutionLock({
    pathApi: path.posix,
    resolveSessionPath: () => '/data/projects/Research/sessions/session-a',
    stale: 2_500,
    update: 1_000,
    acquireLock: async (...args) => { calls.push(args); return async () => {}; },
  });

  await acquireSessionExecutionLock({ projectName: 'Research', sessionId: 'session-a' });

  assert.equal(calls[0][1].stale, 2_500);
  assert.equal(calls[0][1].update, 1_000);
});

test('rejects lease values that proper-lockfile would clamp or cannot safely refresh', () => {
  const create = (values) => createNodeSessionExecutionLock({
    pathApi: path.posix,
    resolveSessionPath: () => '/data/projects/Research/sessions/session-a',
    ...values,
    acquireLock: async () => async () => {},
  });

  assert.throws(() => create({ stale: 1_999, update: 1_000 }), /lease timing/u);
  assert.throws(() => create({ stale: 2_500, update: 999 }), /lease timing/u);
  assert.throws(() => create({ stale: 2_500, update: 1_251 }), /lease timing/u);
});

test('rejects a held Session lock using the workflow busy error contract', async () => {
  const acquireSessionExecutionLock = createNodeSessionExecutionLock({
    pathApi: path.posix,
    resolveSessionPath: () => '/data/projects/Research/sessions/session-a',
    acquireLock: async () => { throw Object.assign(new Error('private lock path'), { code: 'ELOCKED' }); },
  });

  await assert.rejects(acquireSessionExecutionLock({ projectName: 'Research', sessionId: 'session-a' }), {
    code: 'WORKFLOW_ALREADY_RUNNING',
    message: 'A workflow is already running for this session.',
  });
});

test('rejects a non-absolute Session path before creating a lock', async () => {
  let calls = 0;
  const acquireSessionExecutionLock = createNodeSessionExecutionLock({
    pathApi: path.posix,
    resolveSessionPath: () => 'projects/Research/sessions/session-a',
    acquireLock: async () => { calls += 1; return async () => {}; },
  });

  await assert.rejects(acquireSessionExecutionLock({ projectName: 'Research', sessionId: 'session-a' }), /absolute Session path/u);
  assert.equal(calls, 0);
});
