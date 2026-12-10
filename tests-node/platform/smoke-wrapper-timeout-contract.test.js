import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('the local smoke wrapper has finite per-lane deadlines and terminates child process trees', async () => {
  const [wrapper, runner] = await Promise.all([
    readFile(new URL('../run-smoke-and-prune.js', import.meta.url), 'utf8'),
    readFile(new URL('../smoke-child-runner.js', import.meta.url), 'utf8'),
  ]);
  assert.match(wrapper, /DEFAULT_SMOKE_TIMEOUT_MS\s*=\s*120_000/u);
  assert.match(wrapper, /PACKAGED_SMOKE_TIMEOUT_MS\s*=\s*300_000/u);
  assert.match(wrapper, /GUI_SMOKE_TIMEOUT_MS\s*=\s*150_000/u);
  assert.match(wrapper, /PRUNE_TIMEOUT_MS\s*=\s*30_000/u);
  assert.match(wrapper, /timeoutMs/u);
  assert.match(runner, /createProcessTreeTerminator/u);
  assert.match(runner, /detached:\s*platform\s*!==\s*'win32'/u);
  assert.match(wrapper, /timed out after/u);
});
