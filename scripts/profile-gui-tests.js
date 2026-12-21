import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import os from 'node:os';
import { buildNodeTestArguments, discoverNodeTestFiles, selectNodeTestFiles } from '../tests-node/node-test-suite-selection.js';
import { selectNodeTestsForExecutionPartition, createNodeTestExecutionEnvironment, resolveNodeTestSuiteTimeout } from '../tests-node/node-test-execution-partitions.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(await readFile(path.join(root, 'tests-node/test-suites.json'), 'utf8'));
const args = process.argv.slice(2);
const suiteId = args.length === 1 ? args[0] : args.length === 2 && args[0] === '--suite' ? args[1] : null;
if (args.length && (!suiteId || !suiteId.startsWith('gui-'))) {
  throw new TypeError('GUI suiteは gui-crosscutting の形式で指定してください。');
}
const suites = catalog.suites.filter(({ id }) => id.startsWith('gui-') && (!suiteId || id === suiteId));
if (!suites.length) throw new TypeError('指定されたGUI suiteがありません。');
const inventory = await discoverNodeTestFiles(path.join(root, 'tests-node'));
const files = [...new Set(suites.flatMap(({ id }) => selectNodeTestFiles({ catalog, testFiles: inventory, suiteId: id })))].sort();
const selection = selectNodeTestsForExecutionPartition({ partition: 'regular', testFiles: files });
const nodeArgs = buildNodeTestArguments(selection.files, selection.namePattern);
process.stdout.write(`TEST_PROFILE_CONTEXT:${JSON.stringify({ node: process.version, platform: process.platform,
  arch: process.arch, suite: suiteId ?? 'gui-all', cpu: os.cpus()[0]?.model ?? null,
  memory_bytes: os.totalmem() })}\n`);
nodeArgs[1] = `--test-reporter=${pathToFileURL(path.join(root, 'tests-node/test-infrastructure/node-test-timing-reporter.js')).href}`;
const sandboxGuest = process.env.ATARAXIA_GUI_SANDBOX_GUEST === '1';
const timeout = resolveNodeTestSuiteTimeout({ suiteIds: ['gui-combined'], sandboxGuest, fileCount: selection.files.length });
const child = spawnSync(process.execPath, nodeArgs, { cwd: root, stdio: 'inherit', windowsHide: true,
  timeout: sandboxGuest ? timeout : 120000,
  env: createNodeTestExecutionEnvironment(process.env, 'regular') });
if (child.error) throw child.error;
process.exitCode = child.status ?? 1;
