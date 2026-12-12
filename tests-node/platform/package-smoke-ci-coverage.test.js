import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const packagePath = new URL('../../package.json', import.meta.url);
const workflowPath = new URL('../../.github/workflows/node-platform-tests.yml', import.meta.url);

test('every packaged smoke command is exercised by the cross-platform CI workflow', async () => {
  const [manifest, workflow] = await Promise.all([
    readFile(packagePath, 'utf8').then(JSON.parse),
    readFile(workflowPath, 'utf8'),
  ]);
  const packageSmokeCommands = Object.keys(manifest.scripts)
    .filter((name) => name.startsWith('smoke:'))
    .sort();
  const workflowSmokeCommands = [...workflow.matchAll(/npm run (smoke:[A-Za-z0-9:-]+)/gu)]
    .map((match) => match[1]);

  assert.ok(packageSmokeCommands.length > 0, 'package manifest must define smoke commands');
  assert.deepEqual([...new Set(workflowSmokeCommands)].sort(), packageSmokeCommands,
    'CI and package manifest must cover exactly the same smoke commands');
});
