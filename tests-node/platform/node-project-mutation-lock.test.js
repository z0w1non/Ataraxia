import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createNodeProjectMutationLock } from '../../src/platform/node-project-mutation-lock.js';

test('Project更新ロックは全入口で同じ絶対パスと期限を使用する', async () => {
  const calls = [];
  const acquire = createNodeProjectMutationLock({ root: '/data/projects', pathApi: path.posix,
    inspectDirectory: async () => ({ isDirectory: () => true, isSymbolicLink: () => false }),
    acquireLock: async (...args) => { calls.push(args); return async () => { calls.push(['released']); }; } });
  const release = await acquire();
  await release();
  assert.equal(calls[0][0], '/data/projects');
  assert.equal(calls[0][1].lockfilePath, '/data/projects/.ataraxia-project-mutation.lock');
  assert.ok(calls[0][1].update <= calls[0][1].stale / 2);
  assert.ok(calls[0][1].retries.retries > 0);
  assert.deepEqual(calls[1], ['released']);
});

test('Project更新ロックは競合を分類し他のI/O失敗を保持する', async () => {
  for (const code of ['ELOCKED', 'EACCES']) {
    const acquire = createNodeProjectMutationLock({ root: '/data/projects', pathApi: path.posix,
      inspectDirectory: async () => ({ isDirectory: () => true, isSymbolicLink: () => false }),
      acquireLock: async () => { throw Object.assign(new Error('failure'), { code }); } });
    await assert.rejects(acquire(), { code: code === 'ELOCKED' ? 'PROJECT_MUTATION_BUSY' : code });
  }
  assert.throws(() => createNodeProjectMutationLock({ root: 'relative', pathApi: path.posix }), /absolute root/u);
});

test('リンクまたは通常ファイルのProjectルートにはロックを作成しない', async () => {
  for (const info of [
    { isDirectory: () => true, isSymbolicLink: () => true },
    { isDirectory: () => false, isSymbolicLink: () => false },
  ]) {
    let acquired = false;
    const acquire = createNodeProjectMutationLock({ root: '/data/projects', pathApi: path.posix,
      inspectDirectory: async () => info, acquireLock: async () => { acquired = true; } });
    await assert.rejects(acquire(), { code: 'UNSAFE_DIRECTORY' });
    assert.equal(acquired, false);
  }
});
