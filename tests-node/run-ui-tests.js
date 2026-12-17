import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(await readFile(path.join(root, 'tests-node/test-suites.json'), 'utf8'));
const suites = catalog.suites.filter(({ id }) => id.startsWith('gui-'));
if (!suites.length) throw new Error('GUI test suites are missing.');
const commands = [
  ...suites.map(({ id }) => ['tests-node/run-test-and-prune.js', '--suite', id, '--partition', 'regular']),
  ['tests-node/run-electron-hidden-ui-smoke.js'],
];
for (const args of commands) {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    process.exitCode = result.status ?? 1;
    break;
  }
}
