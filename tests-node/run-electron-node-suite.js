import { lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
import { execFileSync } from 'node:child_process';
import { selectNodeTestsForChanges } from './node-test-suite-selection.js';
import { discoverModuleSources, createDependencySelectionCache } from './test-infrastructure/changed-module-dependencies.js';
import { createDependencyGraphStore, findDependentTestsWithPersistentGraph } from './test-infrastructure/dependency-graph-cache.js';
import { selectElectronNodeTests, parseElectronNodeSelectionArguments } from './test-infrastructure/electron-node-test-selection.js';
import { createSmokeChildRunner } from './smoke-child-runner.js';
import { summarizeTapFailures } from './tap-failure-summary.js';
import { createNodeTestExecutionEnvironment } from './node-test-execution-partitions.js';
import { createTestUserDataEnvironment } from './test-infrastructure/test-user-data-environment.js';
import { UNCONFIRMED_PROCESS_EXIT_CODE, runEvidencePrune } from './owned-smoke-environment.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const testsRoot = path.join(repositoryRoot, 'tests-node');
const evidenceDirectory = path.join(testsRoot, 'evidence');
const electronPath = createRequire(import.meta.url)('electron');
const electronPackage = createRequire(import.meta.url)('electron/package.json');
const SUITE_TIMEOUT_MS = 120_000;
const BATCH_TIMEOUT_MS = 20_000;
const PRUNE_TIMEOUT_MS = 2_500;
const BATCH_SIZE = 40;
const runChild = createSmokeChildRunner();
const batchResults = [];
const testUserData = createTestUserDataEnvironment(repositoryRoot);
let unconfirmedProcess = false;
process.once('exit', () => {
  if (unconfirmedProcess) {
    process.stderr.write(`子プロセスの終了が未確認のためテスト領域を保持します ${testUserData.root}\n`);
    return;
  }
  try { testUserData.cleanup(); }
  catch (error) { process.exitCode = 1; process.stderr.write(`テスト領域を清掃できませんでした ${testUserData.root}: ${error.message}\n`); }
});
const electronTestEnvironment = { ...createNodeTestExecutionEnvironment(testUserData.env, 'regular'), ELECTRON_RUN_AS_NODE: '1' };

async function runCaptured(executable, args, options) {
  const stdout = [];
  const stderr = [];
  let bytes = 0;
  let truncated = false;
  const outputLimit = 8 * 1024 * 1024;
  const capture = (stream, chunks) => stream.on('data', (chunk) => {
    const remaining = outputLimit - bytes;
    if (remaining > 0) {
      const accepted = chunk.subarray(0, remaining);
      chunks.push(accepted);
      bytes += accepted.length;
    }
    if (chunk.length > remaining) truncated = true;
  });
  const result = await runChild(executable, args, {
    ...options, stdio: 'pipe', onSpawn(child) {
      capture(child.stdout, stdout);
      capture(child.stderr, stderr);
    },
  });
  return { ...result, stdout: Buffer.concat(stdout).toString('utf8'),
    stderr: Buffer.concat(stderr).toString('utf8'), output_truncated: truncated };
}

async function discoverTests(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new TypeError(`Electron test discovery refuses a linked entry: ${entryPath}`);
    if (entry.isDirectory()) return discoverTests(entryPath);
    return entry.isFile() && entry.name.endsWith('.test.js') ? [path.relative(repositoryRoot, entryPath)] : [];
  }));
  return nested.flat();
}

function parseTapSummary(output) {
  const read = (key) => Number(output.match(new RegExp(`^# ${key} (\\d+)$`, 'mu'))?.[1] ?? NaN);
  const summary = { tests: read('tests'), passed: read('pass'), failed: read('fail'), skipped: read('skipped') };
  if (!Object.values(summary).every(Number.isSafeInteger)
      || summary.failed !== 0 || summary.passed + summary.skipped !== summary.tests) {
    throw new Error(`Electron test batch returned an invalid TAP summary: ${JSON.stringify(summary)}`);
  }
  return summary;
}

const selectionArgs = parseElectronNodeSelectionArguments(process.argv.slice(2));
const selectionStarted = performance.now();
const allTests = (await discoverTests(testsRoot)).sort();
let tests = allTests;
if (selectionArgs.mode !== 'all') {
  try {
    const changedPaths = selectionArgs.mode === 'paths' ? selectionArgs.paths : [
      ...execFileSync('git', ['diff', '--name-only', 'HEAD'], { cwd: repositoryRoot, encoding: 'utf8' }).split(/\r?\n/u),
      ...execFileSync('git', ['ls-files', '--others', '--exclude-standard'], { cwd: repositoryRoot, encoding: 'utf8' }).split(/\r?\n/u),
    ].filter(Boolean);
    const inventory = allTests.map((file) => path.relative(testsRoot, path.resolve(repositoryRoot, file)).split(path.sep).join('/'));
    const catalog = JSON.parse(await readFile(path.join(testsRoot, 'test-suites.json'), 'utf8'));
    const selection = selectNodeTestsForChanges({ catalog, repositoryRoot, changedPaths, testFiles: inventory });
    const sources = selection.fallback || !selection.files.length ? null : await discoverModuleSources(repositoryRoot);
    const dependent = sources ? (await findDependentTestsWithPersistentGraph({ sources, changedPaths,
      cache: createDependencySelectionCache(repositoryRoot), graphStore: createDependencyGraphStore(repositoryRoot) })).files : [];
    const selected = selectElectronNodeTests({ files: inventory, selection, dependent });
    const selectedSet = new Set(selected);
    tests = allTests.filter((file) => selectedSet.has(path.relative(testsRoot, path.resolve(repositoryRoot, file)).split(path.sep).join('/')));
  } catch { /* 選択を確定できない場合は全件を実行する。 */ }
  process.stdout.write('ELECTRON_NODE_SELECTION:' + JSON.stringify({ selected: tests.length, total: allTests.length,
    selection_ms: Math.round(performance.now() - selectionStarted) }) + '\n');
}
if (tests.length === 0) throw new Error('Electron test discovery found no Node test files.');
const startedAt = performance.now();
const startedIso = new Date().toISOString();
let totals = { tests: 0, passed: 0, failed: 0, skipped: 0, batches: 0 };
let suiteExitCode = 0;
let runtimeNodeVersion = 'unknown';

try {
  const versionResult = await runCaptured(electronPath, ['-p', 'process.versions.node'], {
    cwd: repositoryRoot, label: 'Electron Node runtime version', timeoutMs: 5_000,
    env: electronTestEnvironment,
  });
  if (versionResult.code === UNCONFIRMED_PROCESS_EXIT_CODE) unconfirmedProcess = true;
  if (versionResult.code !== 0 || !/^\d+\.\d+\.\d+\s*$/u.test(versionResult.stdout)) {
    throw new Error(`Electron Node runtime version check failed with exit code ${versionResult.code}.`);
  }
  runtimeNodeVersion = versionResult.stdout.trim();
} catch (error) {
  unconfirmedProcess ||= error?.code === 'PROCESS_TREE_TERMINATION_UNCONFIRMED';
  suiteExitCode = unconfirmedProcess ? UNCONFIRMED_PROCESS_EXIT_CODE : 1;
  process.stderr.write(`${error.message}\n`);
}

for (let offset = 0; suiteExitCode === 0 && offset < tests.length; offset += BATCH_SIZE) {
  const batch = tests.slice(offset, offset + BATCH_SIZE);
  const elapsed = performance.now() - startedAt;
  const remaining = Math.floor(SUITE_TIMEOUT_MS - elapsed);
  if (remaining <= 0) {
    suiteExitCode = 124;
    process.stderr.write(`Electron Node suite exceeded ${SUITE_TIMEOUT_MS} ms before batch ${totals.batches + 1}.\n`);
    break;
  }
  let result;
  try {
    result = await runCaptured(electronPath, ['--test', '--test-reporter=tap', ...batch], {
      cwd: repositoryRoot, label: `Electron Node test batch ${totals.batches + 1}`,
      timeoutMs: Math.min(BATCH_TIMEOUT_MS, remaining),
      env: electronTestEnvironment,
    });
  } catch (error) {
    unconfirmedProcess ||= error?.code === 'PROCESS_TREE_TERMINATION_UNCONFIRMED';
    suiteExitCode = unconfirmedProcess ? UNCONFIRMED_PROCESS_EXIT_CODE : 1;
    batchResults.push({ files: batch.length, exit_code: 1, error_code: error.code ?? 'SPAWN_FAILED' });
    process.stderr.write(`Electron Node test batch ${totals.batches + 1} could not start: ${error.message}\n`);
    break;
  }
  const { stdout: output, output_truncated: outputTruncated } = result;
  if (result.code === UNCONFIRMED_PROCESS_EXIT_CODE) unconfirmedProcess = true;
  if (result.code !== 0) {
    const failures = summarizeTapFailures(output);
    suiteExitCode = result.code;
    batchResults.push({ files: batch.length, exit_code: result.code, timed_out: result.timedOut,
      elapsed_ms: result.elapsedMs, output_truncated: outputTruncated, failure_count: failures.count,
      failures: failures.lines });
    process.stderr.write(`ELECTRON_NODE_BATCH_FAILURES:${JSON.stringify({ batch: totals.batches + 1,
      exit_code: result.code, timed_out: result.timedOut, elapsed_ms: result.elapsedMs,
      output_truncated: outputTruncated, ...failures })}\n`);
    break;
  }
  let summary;
  try { summary = parseTapSummary(output); }
  catch (error) {
    suiteExitCode = 1;
    batchResults.push({ files: batch.length, exit_code: 1, elapsed_ms: result.elapsedMs,
      summary_invalid: true, output_truncated: outputTruncated });
    process.stderr.write(`${error.message}\n`);
    process.stderr.write(`ELECTRON_NODE_BATCH_FAILURES:${JSON.stringify({ batch: totals.batches + 1,
      ...summarizeTapFailures(output) })}\n`);
    break;
  }
  for (const key of ['tests', 'passed', 'failed', 'skipped']) totals[key] += summary[key];
  totals.batches += 1;
  batchResults.push({ files: batch.length, ...summary, elapsed_ms: result.elapsedMs, exit_code: result.code });
  process.stdout.write(`Electron Node batch ${totals.batches}: ${batch.length} files, ${summary.passed}/${summary.tests} passed, ${summary.skipped} skipped, ${result.elapsedMs} ms.\n`);
}

if (unconfirmedProcess) {
  process.exitCode = UNCONFIRMED_PROCESS_EXIT_CODE;
} else {
process.stdout.write(`ELECTRON_NODE_SUITE_TIMING:${JSON.stringify({ ...totals,
  test_files: tests.length, elapsed_ms: Math.round(performance.now() - startedAt),
  timeout_ms: SUITE_TIMEOUT_MS, exit_code: suiteExitCode })}\n`);

await mkdir(evidenceDirectory, { recursive: true });
const evidenceRootInfo = await lstat(evidenceDirectory);
if (!evidenceRootInfo.isDirectory() || evidenceRootInfo.isSymbolicLink()) {
  throw new TypeError('Electron Node evidence root must be a real directory.');
}
const evidenceName = `electron-node-test-${startedIso.replaceAll(':', '-')}-${randomUUID()}.json`;
const evidencePath = path.join(evidenceDirectory, evidenceName);
const evidence = {
  schema_version: 1,
  started_at: startedIso,
  electron_version: electronPackage.version,
  node_version: runtimeNodeVersion,
  platform: process.platform,
  architecture: process.arch,
  test_files: tests.length,
  batch_size: BATCH_SIZE,
  elapsed_ms: Math.round(performance.now() - startedAt),
  timeout_ms: SUITE_TIMEOUT_MS,
  totals,
  exit_code: suiteExitCode,
  batches: batchResults,
};
await writeFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, { flag: 'wx' });
process.stdout.write(`ELECTRON_NODE_SUITE_EVIDENCE:${evidenceName}\n`);

const pruneResult = await runEvidencePrune(runChild, process.execPath, [path.join(testsRoot, 'prune-evidence.js'), '--apply'], {
  cwd: repositoryRoot, label: 'Electron Node suite evidence prune', timeoutMs: PRUNE_TIMEOUT_MS,
});
if (pruneResult.code === UNCONFIRMED_PROCESS_EXIT_CODE) unconfirmedProcess = true;
process.stdout.write(`EVIDENCE_PRUNE_TIMING:${JSON.stringify({ elapsed_ms: pruneResult.elapsedMs,
  timeout_ms: PRUNE_TIMEOUT_MS, timed_out: pruneResult.timedOut, exit_code: pruneResult.code })}\n`);
process.exitCode = suiteExitCode || pruneResult.code;
if (unconfirmedProcess) process.exitCode = UNCONFIRMED_PROCESS_EXIT_CODE;
}
