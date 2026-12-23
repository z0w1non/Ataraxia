import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Session lock smoke repeats process-abandonment recovery in the platform CI matrix', async () => {
  const [manifest, wrapper, workflow, runner, worker] = await Promise.all([
    readFile(new URL('../../package.json', import.meta.url), 'utf8').then(JSON.parse),
    readFile(new URL('../run-smoke-and-prune.js', import.meta.url), 'utf8'),
    readFile(new URL('../../.github/workflows/node-platform-tests.yml', import.meta.url), 'utf8'),
    readFile(new URL('../run-session-execution-lock-smoke.js', import.meta.url), 'utf8'),
    readFile(new URL('../session-execution-lock-worker.js', import.meta.url), 'utf8'),
  ]);

  assert.equal(manifest.scripts['smoke:session-lock'],
    'node tests-node/run-smoke-and-prune.js run-session-execution-lock-smoke.js');
  assert.match(wrapper, /'run-session-execution-lock-smoke\.js'/u);
  assert.match(workflow, /npm run smoke:session-lock/u);
  assert.match(runner, /\.kill\('SIGKILL'\)/u);
  assert.match(runner, /stale_lock_recovered_after_lease:\s*true/u);
  assert.match(runner, /stale_recovery_test_lease_ms:\s*staleLease\.stale/u);
  assert.match(runner, /const staleLease = \{ stale: 2_000, update: 1_000 \}/u,
    'the smoke should use the shortest supported real lease');
  assert.match(runner, /mtimeMs[\s\S]{0,220}staleLease\.stale/u,
    'stale recovery must wait relative to the lock owner’s last heartbeat, not the time the child was killed');
  assert.match(runner, /child_processes_exited/u);
  assert.match(runner, /cleanup_complete/u);
  assert.match(worker, /\? \{ stale \}/u);
  assert.match(worker, /\? \{ update \}/u);
});
