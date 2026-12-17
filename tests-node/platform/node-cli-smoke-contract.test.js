import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const packagePath = new URL('../../package.json', import.meta.url);
const runnerPath = new URL('../run-smoke-and-prune.js', import.meta.url);
const evidencePath = new URL('../../src/domain/evidence-retention.js', import.meta.url);
const workflowPath = new URL('../../.github/workflows/node-platform-tests.yml', import.meta.url);
const smokePath = new URL('../run-node-cli-smoke.js', import.meta.url);

test('Node CLI process smoke is bounded, retained as known evidence, and repeated on every platform', async () => {
  const [manifest, runner, retention, workflow, smoke] = await Promise.all([
    readFile(packagePath, 'utf8').then(JSON.parse), readFile(runnerPath, 'utf8'),
    readFile(evidencePath, 'utf8'), readFile(workflowPath, 'utf8'), readFile(smokePath, 'utf8'),
  ]);
  assert.equal(manifest.scripts['smoke:node-cli'], 'node tests-node/run-smoke-and-prune.js run-node-cli-smoke.js');
  assert.match(runner, /'run-node-cli-smoke\.js'/u);
  assert.match(retention, /\^node-cli-smoke-\.\+\\\.json\$/u);
  assert.match(workflow, /- name: Run Node CLI process integration\s+if: \$\{\{ !cancelled\(\) && steps\.install\.outcome == 'success' \}\}\s+run: npm run smoke:node-cli\s+timeout-minutes:\s*1/u);
  assert.match(smoke, /scripts',\s*'ataraxia-cli\.js'/u);
  assert.match(smoke, /'new'/u);
  assert.match(smoke, /'history'/u);
  assert.match(smoke, /ownerMarkerPath/u);
  assert.match(smoke, /result\.timedOut/u);
  assert.match(smoke, /timeoutMs:\s*10_000/u);
});
