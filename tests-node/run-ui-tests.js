import { spawnSync } from 'node:child_process';
import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { discoverNodeTestFiles, selectNodeTestFiles } from './node-test-suite-selection.js';
import { runGuiTestCommands, selectGuiSmokeFeatures, selectGuiChangeImpact, orderGuiSuitesForFeedback, parseGuiTestArguments } from './test-infrastructure/gui-test-runner.js';
import { discoverModuleSources } from './test-infrastructure/changed-module-dependencies.js';
import { performanceContext, readPerformanceRecords } from './test-infrastructure/test-performance-store.js';
import { createTestUserDataEnvironment } from './test-infrastructure/test-user-data-environment.js';
import { UNCONFIRMED_PROCESS_EXIT_CODE } from './owned-smoke-environment.js';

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
const args = parseGuiTestArguments(process.argv.slice(2));
let features = null;
let changedPaths = [];
let impact = 'unknown';
if (args.changed) {
  try {
    const changed = args.paths.length ? args.paths.map((file) => path.relative(root, path.resolve(root, file)).split(path.sep).join('/')) : [
      ...execFileSync('git', ['diff', '--name-only', 'HEAD'], { cwd: root, encoding: 'utf8' }).split(/\r?\n/u),
      ...execFileSync('git', ['ls-files', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split(/\r?\n/u),
    ].filter(Boolean);
    const deletedPaths = args.paths.length ? changed.filter((file) => !existsSync(path.join(root, file)))
      : execFileSync('git', ['diff', '--name-only', '--diff-filter=D', 'HEAD'],
        { cwd: root, encoding: 'utf8' }).split(/\r?\n/u).filter(Boolean);
    const sources = !deletedPaths.length && changed.some((file) => /^(?:scripts|src\/domain|tests-node\/domain)\/.+\.js$/u.test(file))
      ? await discoverModuleSources(root) : null;
    impact = selectGuiChangeImpact(changed, { deletedPaths, sources }).kind;
    features = selectGuiSmokeFeatures(changed, { deletedPaths });
    if (features) changedPaths = changed;
  } catch { /* 変更を取得できない場合は全GUIを実行する。 */ }
  process.stdout.write(`GUI_SMOKE_SELECTION:${JSON.stringify({ features: impact === 'none' ? 'none' : features ?? 'all' })}\n`);
}
let suiteIds = suites.map(({ id }) => id);
if (args.prioritize) {
  try {
    const { suite, ...environment } = performanceContext('', 'explicit');
    const history = await readPerformanceRecords(path.join(root, 'runtime', 'test-performance'));
    suiteIds = orderGuiSuitesForFeedback(suiteIds, history.records, environment);
  } catch {
    process.stderr.write('比較可能なGUI実行履歴を取得できないため既定順で実行します。\n');
  }
  process.stdout.write(`GUI_SUITE_ORDER:${JSON.stringify(suiteIds)}\n`);
}
selections.set('gui-combined', [...new Set(suiteIds.flatMap((id) => selections.get(id)))]);
// Windowsの入れ子GUI検証は長いリポジトリパスで移動に失敗し得るため、所有一時領域を短い親に置く。
const isolated = createTestUserDataEnvironment(root, process.env, { compact: true,
  ...(process.platform === 'win32' ? { temporaryParent: realpathSync(tmpdir()) } : {}) });
try {
  process.exitCode = runGuiTestCommands(suiteIds,
  (args) => spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit',
    env: args[0] === 'tests-node/run-test-and-prune.js' && args[1] === '--suite' ? { ...isolated.env,
      ATARAXIA_GUI_SUITE_SELECTION: JSON.stringify({ suiteId: args[2], files: selections.get(args[2]) }),
      ATARAXIA_GUI_REUSE_PURE: features ? '1' : '0' } : { ...isolated.env },
    ...(args[0] === 'tests-node/prune-evidence.js' ? { timeout: 2500, windowsHide: true } : {}) }),
    { features, changedPaths, impact, combined: true, onMeasurement: (entry) => process.stdout.write(`GUI_TEST_TIMING:${JSON.stringify(entry)}\n`) });
} catch {
  process.exitCode = 1;
  process.stderr.write('GUI検証の起動または整理に失敗しました。\n');
} finally {
  if (process.exitCode === UNCONFIRMED_PROCESS_EXIT_CODE) {
    process.stderr.write(`GUI子プロセスの終了が未確認です。テスト領域を保持します ${isolated.root}\n`);
  } else {
    try { isolated.cleanup(); }
    catch (error) {
      process.exitCode = 1;
      process.stderr.write(`テスト領域を清掃できませんでした ${isolated.root}: ${error.message}\n`);
    }
  }
}
process.stdout.write(`GUI_TEST_RESULT:${JSON.stringify({ exit_code: process.exitCode, selection: impact === 'none' ? 'skipped-non-gui' : features ? 'focused' : 'all' })}\n`);
