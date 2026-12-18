import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSmokeChildRunner } from './smoke-child-runner.js';
import { buildNodeTestArguments, discoverNodeTestFiles, getNodeTestSuiteOwners, parseNodeTestArguments, selectNodeTestFiles, selectNodeTestFilesForChangedPaths, selectNodeTestSuitesForChangedPaths } from './node-test-suite-selection.js';
import { discoverModuleSources, findDependentTests } from './test-infrastructure/changed-module-dependencies.js';
import { summarizeTapFailures } from './tap-failure-summary.js';
import { createNodeTestExecutionEnvironment, selectNodeTestsForExecutionPartition } from './node-test-execution-partitions.js';
import { assessCrosswalkExecution } from './test-infrastructure/crosswalk-execution-audit.js';
import { NODE_TEST_LINK_OPERATION_CASES } from './node-test-execution-partitions.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');
const TEST_SUITE_TIMEOUT_MS = 20_000;
const FULL_TEST_SUITE_TIMEOUT_MS = 120_000;
const EVIDENCE_PRUNE_TIMEOUT_MS = 2_500;
const runChild = createSmokeChildRunner();
const suiteCatalog = JSON.parse(await readFile(path.join(repositoryRoot, 'tests-node', 'test-suites.json'), 'utf8'));
const crosswalkAudit = process.argv.includes('--crosswalk-audit');
const parsedArguments = parseNodeTestArguments(process.argv.slice(2).filter((argument) => argument !== '--crosswalk-audit'));
if (crosswalkAudit && (!parsedArguments.suiteExplicit || parsedArguments.suiteId !== 'all' || parsedArguments.changedPaths.length)) {
  throw new TypeError('Crosswalk execution audit requires the explicit all suite.');
}
const testFiles = await discoverNodeTestFiles(path.join(repositoryRoot, 'tests-node'));
const changedPaths = parsedArguments.changedPaths.length ? parsedArguments.changedPaths
  : parsedArguments.suiteId === 'all' && !parsedArguments.suiteExplicit ? [
    ...execFileSync('git', ['diff', '--name-only', 'HEAD'], { cwd: repositoryRoot, encoding: 'utf8' }).split(/\r?\n/u),
    ...execFileSync('git', ['ls-files', '--others', '--exclude-standard'], { cwd: repositoryRoot, encoding: 'utf8' }).split(/\r?\n/u),
  ].filter(Boolean) : [];
const suiteIds = changedPaths.length
  ? selectNodeTestSuitesForChangedPaths({ catalog: suiteCatalog, repositoryRoot, changedPaths })
  : parsedArguments.suiteId === 'all' ? ['all'] : [parsedArguments.suiteId];
const mappedTestFiles = changedPaths.length
  ? selectNodeTestFilesForChangedPaths({ catalog: suiteCatalog, testFiles, repositoryRoot, changedPaths })
  : [...new Set(suiteIds.flatMap((id) => selectNodeTestFiles({ catalog: suiteCatalog, testFiles, suiteId: id })))].sort();
const changedDependencies = changedPaths.map((file) => path.relative(repositoryRoot, path.resolve(repositoryRoot, file))
  .split(path.sep).join('/')).filter((file) => /^(?:src|scripts|tests-node|tests\/data|configs|locales|assets|data\/default-user)\/.+\.[a-z\d]+$/iu.test(file));
const dependentTests = changedDependencies.length
  ? findDependentTests({ sources: await discoverModuleSources(repositoryRoot), changedPaths: changedDependencies })
  : [];
const suiteSelectedTestFiles = [...new Set([...mappedTestFiles, ...dependentTests.filter((file) => testFiles.includes(file))])].sort();
for (const file of dependentTests.filter((file) => testFiles.includes(file))) {
  for (const id of getNodeTestSuiteOwners({ catalog: suiteCatalog, testFile: file })) {
    if (!suiteIds.includes(id)) suiteIds.push(id);
  }
}
const partitionSelection = selectNodeTestsForExecutionPartition({ partition: parsedArguments.executionPartition,
  testFiles: suiteSelectedTestFiles });
const selectedTestFiles = partitionSelection.files;
if (selectedTestFiles.length === 0) {
  process.stdout.write(`NODE_SUITE_RESULT:${JSON.stringify({ suite_id: `${suiteIds.join(',')}:${parsedArguments.executionPartition}`,
    test_file_count: 0, tests: 0, pass: 0, fail: 0, skipped: 0, exit_code: 0,
    timed_out: false, output_truncated: false })}\n`);
  process.stdout.write('この実行partitionに該当するNode.jsテストはありません。\n');
  process.exit(0);
}
const suiteId = `${suiteIds.join(',')}:${parsedArguments.executionPartition}`;
const testSuiteTimeoutMs = suiteIds.includes('all') ? FULL_TEST_SUITE_TIMEOUT_MS : TEST_SUITE_TIMEOUT_MS;

await mkdir(evidenceDirectory, { recursive: true });
const evidenceRootInfo = await lstat(evidenceDirectory);
if (!evidenceRootInfo.isDirectory() || evidenceRootInfo.isSymbolicLink()) throw new TypeError('Evidence root must be a real directory.');

function run(executable, args) {
  return runChild(executable, args, { cwd: repositoryRoot, label: path.basename(args[0] ?? executable),
    timeoutMs: EVIDENCE_PRUNE_TIMEOUT_MS }).catch((error) => {
    process.stderr.write(`Could not complete ${path.basename(executable)}: ${error.message}\n`);
    return { code: 1, elapsedMs: null, timedOut: false };
  });
}

const startedAt = new Date();
const evidenceId = `${startedAt.toISOString().replaceAll(':', '-')}-${randomUUID()}`;
const evidencePath = path.join(evidenceDirectory, `node-test-${evidenceId}.txt`);
const outputLimit = 16 * 1024 * 1024;
const stdoutChunks = [];
const stderrChunks = [];
let capturedBytes = 0;
let outputTruncated = false;
let testExitCode = 1;
let testSignal = null;
let spawnErrorCode = null;
let testTimedOut = false;
let testElapsedMs = null;

function capture(stream, chunks) {
  stream.on('data', (chunk) => {
    const remaining = outputLimit - capturedBytes;
    if (remaining > 0) {
      const captured = chunk.subarray(0, remaining);
      chunks.push(captured);
      capturedBytes += captured.length;
    }
    if (chunk.length > remaining) outputTruncated = true;
  });
}

try {
  const testArguments = buildNodeTestArguments(selectedTestFiles, partitionSelection.namePattern);
  if (crosswalkAudit) testArguments[1] = '--test-reporter=./tests-node/test-infrastructure/crosswalk-tap-reporter.js';
  const result = await runChild(process.execPath, testArguments, {
    cwd: repositoryRoot, label: `Node.js ${suiteId} suite`, timeoutMs: testSuiteTimeoutMs,
    env: createNodeTestExecutionEnvironment(process.env, parsedArguments.executionPartition),
    stdio: ['ignore', 'pipe', 'pipe'], onSpawn(child) {
      capture(child.stdout, stdoutChunks);
      capture(child.stderr, stderrChunks);
    },
  });
  testExitCode = result.code;
  testSignal = result.signal;
  testTimedOut = result.timedOut;
  testElapsedMs = result.elapsedMs;
  if (testTimedOut) process.stderr.write(`Node.js test suite timed out after ${testSuiteTimeoutMs} ms; its process tree was stopped.\n`);
} catch (error) {
  spawnErrorCode = typeof error?.code === 'string' ? error.code : 'SPAWN_FAILED';
  process.stderr.write(`Could not start Node.js test suite (${spawnErrorCode}).\n`);
}

const stdout = Buffer.concat(stdoutChunks);
const stderr = Buffer.concat(stderrChunks);
const stdoutText = stdout.toString('utf8');
if (crosswalkAudit) {
  const line = stdoutText.split(/\r?\n/u).find((entry) => entry.startsWith('CROSSWALK_EXECUTION_RECORDS:'));
  if (!line) {
    testExitCode = 1;
    process.stderr.write('Crosswalk execution records are missing.\n');
  } else {
    const records = new Map(JSON.parse(line.slice('CROSSWALK_EXECUTION_RECORDS:'.length)));
    const crosswalk = JSON.parse(await readFile(path.join(repositoryRoot, 'tests-node', 'legacy-test-crosswalk.json'), 'utf8'));
    const cases = crosswalk.cases.map((entry) => ({ ...entry, test_refs: (entry.test_refs ?? []).filter((reference) =>
      parsedArguments.executionPartition !== 'links' || NODE_TEST_LINK_OPERATION_CASES.some((link) =>
        reference.path === `tests-node/${link.file}` && reference.title === link.title)) }));
    const audit = assessCrosswalkExecution(cases, records);
    process.stdout.write(`CROSSWALK_EXECUTION_AUDIT:${JSON.stringify({ partition: parsedArguments.executionPartition,
      complete: audit.unresolved.length === 0, ...audit })}\n`);
    if (audit.counts.failed || audit.counts.unobserved || audit.counts.ambiguous) testExitCode = 1;
  }
}
const tapTotals = Object.fromEntries(['tests', 'pass', 'fail', 'skipped'].map((key) => [
  key, Number(stdoutText.match(new RegExp(`^# ${key} (\\d+)$`, 'mu'))?.[1] ?? NaN),
]));
if (Object.values(tapTotals).some((value) => !Number.isSafeInteger(value))) {
  for (const key of Object.keys(tapTotals)) if (!Number.isSafeInteger(tapTotals[key])) tapTotals[key] = null;
}
if (parsedArguments.executionPartition === 'links'
    && tapTotals.pass !== partitionSelection.selectedTestCount) {
  testExitCode = 1;
  process.stderr.write(`Link-operation partition expected ${partitionSelection.selectedTestCount} passing tests, got ${tapTotals.pass ?? 'unknown'}.\n`);
}
process.stdout.write(`NODE_SUITE_RESULT:${JSON.stringify({ suite_id: suiteId, test_file_count: selectedTestFiles.length,
  ...tapTotals, exit_code: testExitCode,
  timed_out: testTimedOut, output_truncated: outputTruncated })}\n`);
if (testExitCode !== 0) {
  const failures = summarizeTapFailures(stdoutText);
  process.stderr.write(`NODE_SUITE_FAILURES:${JSON.stringify(failures)}\n`);
}
const metadata = Buffer.from(`\n# Ataraxia test evidence\n# suite_id: ${suiteId}\n# test_file_count: ${selectedTestFiles.length}\n# started_at: ${startedAt.toISOString()}\n# node: ${process.version}\n# elapsed_ms: ${testElapsedMs ?? 'unknown'}\n# timeout_ms: ${testSuiteTimeoutMs}\n# exit_code: ${testExitCode}\n# timed_out: ${testTimedOut}\n# signal: ${testSignal ?? 'none'}\n# spawn_error: ${spawnErrorCode ?? 'none'}\n# output_truncated: ${outputTruncated}\n# stderr_bytes: ${stderr.length}\n`, 'utf8');
process.stdout.write(`NODE_SUITE_TIMING:${JSON.stringify({ suite_id: suiteId, elapsed_ms: testElapsedMs, timeout_ms: testSuiteTimeoutMs,
  timed_out: testTimedOut, exit_code: testExitCode })}\n`);
let evidenceExitCode = 0;
try {
  await writeFile(evidencePath, Buffer.concat([stdout, metadata, stderr]), { flag: 'wx' });
} catch (error) {
  evidenceExitCode = 1;
  process.stderr.write(`Could not persist Node.js test evidence (${typeof error?.code === 'string' ? error.code : 'WRITE_FAILED'}).\n`);
}
const pruneArgs = [path.join(repositoryRoot, 'tests-node', 'prune-evidence.js'), '--apply'];
const pruneResult = await run(process.execPath, pruneArgs);
const pruneExitCode = pruneResult.code;
process.stdout.write(`EVIDENCE_PRUNE_TIMING:${JSON.stringify({ elapsed_ms: pruneResult.elapsedMs,
  timeout_ms: EVIDENCE_PRUNE_TIMEOUT_MS, timed_out: pruneResult.timedOut, exit_code: pruneExitCode })}\n`);
if (pruneExitCode !== 0) process.stderr.write(`Evidence pruning failed with exit code ${pruneExitCode}.\n`);
process.exitCode = testExitCode !== 0 ? testExitCode : evidenceExitCode !== 0 ? evidenceExitCode : pruneExitCode;
