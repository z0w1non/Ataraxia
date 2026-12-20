import { spawnSync } from 'node:child_process';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { discoverNodeTestFiles, selectNodeTestFiles } from './node-test-suite-selection.js';
import { runGuiTestCommands, selectGuiSmokeFeatures, orderGuiSuitesForFeedback } from './test-infrastructure/gui-test-runner.js';
import { performanceContext, readPerformanceRecords } from './test-infrastructure/test-performance-store.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const selectionStarted = performance.now();
const catalog = JSON.parse(await readFile(path.join(root, 'tests-node/test-suites.json'), 'utf8'));
const suites = catalog.suites.filter(({ id }) => id.startsWith('gui-'));
if (!suites.length) throw new Error('GUI test suites are missing.');
const testFiles = await discoverNodeTestFiles(path.join(root, 'tests-node'));
const selections = new Map(suites.map(({ id }) => [id,
  [...selectNodeTestFiles({ catalog, testFiles, suiteId: id })].sort()]));
process.stdout.write('GUI_CATALOG_TIMING:' + JSON.stringify({
  elapsed_ms: Math.round(performance.now() - selectionStarted), suites: selections.size,
}) + '\n');
const args = process.argv.slice(2);
if (new Set(args).size !== args.length || args.some((arg) => !['--changed', '--prioritize'].includes(arg))) {
  throw new TypeError('GUI変更選択の引数が不正です。');
}
let features = null;
if (args.includes('--changed')) {
  try {
    const changed = [
      ...execFileSync('git', ['diff', '--name-only', 'HEAD'], { cwd: root, encoding: 'utf8' }).split(/\r?\n/u),
      ...execFileSync('git', ['ls-files', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split(/\r?\n/u),
    ].filter(Boolean);
    const deletedPaths = execFileSync('git', ['diff', '--name-only', '--diff-filter=D', 'HEAD'],
      { cwd: root, encoding: 'utf8' }).split(/\r?\n/u).filter(Boolean);
    features = selectGuiSmokeFeatures(changed, { deletedPaths });
  } catch { /* 変更を取得できない場合は全GUIを実行する。 */ }
  process.stdout.write(`GUI_SMOKE_SELECTION:${JSON.stringify({ features: features ?? 'all' })}\n`);
}
let suiteIds = suites.map(({ id }) => id);
if (args.includes('--prioritize')) {
  try {
    const { suite, ...environment } = performanceContext('', 'explicit');
    const history = await readPerformanceRecords(path.join(root, 'runtime', 'test-performance'));
    suiteIds = orderGuiSuitesForFeedback(suiteIds, history.records, environment);
  } catch {
    process.stderr.write('比較可能なGUI実行履歴を取得できないため既定順で実行します。\n');
  }
  process.stdout.write(`GUI_SUITE_ORDER:${JSON.stringify(suiteIds)}\n`);
}
process.exitCode = runGuiTestCommands(suiteIds,
  (args) => spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit',
    env: args[0] === 'tests-node/run-test-and-prune.js' ? { ...process.env,
      ATARAXIA_GUI_SUITE_SELECTION: JSON.stringify({ suiteId: args[2], files: selections.get(args[2]) }) } : process.env,
    ...(args[0] === 'tests-node/prune-evidence.js' ? { timeout: 2500, windowsHide: true } : {}) }),
  { features, onMeasurement: (entry) => process.stdout.write(`GUI_TEST_TIMING:${JSON.stringify(entry)}\n`) });
