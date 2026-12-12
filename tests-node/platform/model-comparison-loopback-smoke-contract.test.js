import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Model comparisonのHTTP統合smokeをlocalhost限定でCI反復する', async () => {
  const [manifest, workflow, smoke, wrapper, retention] = await Promise.all([
    readFile(new URL('../../package.json', import.meta.url), 'utf8').then(JSON.parse),
    readFile(new URL('../../.github/workflows/node-platform-tests.yml', import.meta.url), 'utf8'),
    readFile(new URL('../run-model-comparison-loopback-smoke.js', import.meta.url), 'utf8').catch(() => ''),
    readFile(new URL('../run-smoke-and-prune.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/domain/evidence-retention.js', import.meta.url), 'utf8'),
  ]);
  assert.equal(manifest.scripts['smoke:model-comparison-loopback'],
    'node tests-node/run-smoke-and-prune.js run-model-comparison-loopback-smoke.js');
  assert.match(workflow, /npm run smoke:model-comparison-loopback/u);
  assert.match(smoke, /createModelComparisonApplication/u);
  assert.match(smoke, /createCompletionHttpAdapter/u);
  assert.match(smoke, /listen\(0,\s*['"]127\.0\.0\.1['"]/u);
  assert.match(smoke, /parallel/u);
  assert.match(smoke, /partial_failures/u);
  assert.match(smoke, /listener_closed/u);
  assert.match(wrapper, /run-model-comparison-loopback-smoke\.js/u);
  assert.match(wrapper, /MODEL_COMPARISON_LOOPBACK_SMOKE_TIMEOUT_MS\s*=\s*10_000/u);
  assert.match(retention, /model-comparison-loopback-smoke/u);
});
