import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const wrapperPath = new URL('../run-smoke-and-prune.js', import.meta.url);
const smokePath = new URL('../run-legacy-project-migration-smoke.js', import.meta.url);

test('legacy project migration smoke deadlines match measured process and lane costs', async () => {
  const [wrapper, smoke] = await Promise.all([
    readFile(wrapperPath, 'utf8'), readFile(smokePath, 'utf8'),
  ]);
  assert.match(wrapper, /LEGACY_PROJECT_MIGRATION_SMOKE_TIMEOUT_MS\s*=\s*10_000/u);
  assert.match(wrapper, /scriptName\s*===\s*'run-legacy-project-migration-smoke\.js'\s*\?\s*LEGACY_PROJECT_MIGRATION_SMOKE_TIMEOUT_MS/u);
  assert.match(smoke, /const timeoutMs\s*=\s*3_000/u);
});
