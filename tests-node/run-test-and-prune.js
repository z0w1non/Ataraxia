import { createHash, randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSmokeChildRunner } from './smoke-child-runner.js';
import { runEvidencePrune, UNCONFIRMED_PROCESS_EXIT_CODE } from './owned-smoke-environment.js';
import { buildNodeTestArguments, splitNodeTestBatches, discoverNodeTestFiles, getNodeTestSuiteOwners, parseNodeTestArguments, selectNodeTestFiles, selectNodeTestsForChanges } from './node-test-suite-selection.js';
import { discoverModuleSources, createDependencySelectionCache, createModuleSpecifierReader, describeTestSelection, findUnboundedRuntimeImports, widenForUnboundedRuntimeImports, findSharedChangedDependencies, widenForSharedChangedDependencies } from './test-infrastructure/changed-module-dependencies.js';
import { createDependencyGraphStore, findDependentTestsWithPersistentGraph } from './test-infrastructure/dependency-graph-cache.js';
import { summarizeTapFailures, summarizeTapExecution, combineFailureDiagnostics } from './tap-failure-summary.js';
import { createNodeTestExecutionEnvironment, selectNodeTestsForExecutionPartition, resolveNodeTestSuiteTimeout } from './node-test-execution-partitions.js';
import { createTestUserDataEnvironment } from './test-infrastructure/test-user-data-environment.js';
import { assessCrosswalkExecution, findUnexpectedCrosswalkSkips, mergeCrosswalkExecutionRecords } from './test-infrastructure/crosswalk-execution-audit.js';
import { NODE_TEST_LINK_OPERATION_CASES } from './node-test-execution-partitions.js';
import { prepareIncrementalTests, createIncrementalResultStore, selectReusableTests,
  successfulIncrementalEntries, prepareCaseSelection, buildIncrementalTestBatches, allowGuiPureReuse } from './test-infrastructure/incremental-test-reuse.js';
import { createTestPhaseRecorder, systemBusyFraction, testEvidenceFingerprint } from './test-infrastructure/test-performance-observation.js';
import { performanceContext, readSystemCpuTimes, savePerformanceRecord, readResourceSnapshot, summarizeResourceObservation } from './test-infrastructure/test-performance-store.js';
import { decodeGuiSuiteSelection } from './test-infrastructure/gui-suite-selection.js';
import { checkpointPolicyFiles, parseTestSourceEvidenceArguments, snapshotTestSourceEvidence } from './test-infrastructure/test-source-evidence.js';
import { runIndependentTestBatches } from './test-infrastructure/independent-test-batches.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');
const EVIDENCE_PRUNE_TIMEOUT_MS = 2_500;
const runChild = createSmokeChildRunner();
const phases = createTestPhaseRecorder(() => performance.now());
const selectionStartedAt = performance.now();
const crosswalkAudit = process.argv.includes('--crosswalk-audit');
const deferPrune = process.argv.includes('--defer-prune');
const evidenceArguments = parseTestSourceEvidenceArguments(process.argv.slice(2));
const parsedArguments = parseNodeTestArguments(evidenceArguments.args.filter((argument) => !['--crosswalk-audit', '--defer-prune'].includes(argument)));
const evidenceFiles = evidenceArguments.files.length ? [...new Set([...checkpointPolicyFiles, ...evidenceArguments.files])] : [];
const sourceEvidenceBefore = evidenceFiles.length ? await snapshotTestSourceEvidence(repositoryRoot, evidenceFiles) : null;
if (sourceEvidenceBefore && Object.values(sourceEvidenceBefore).some((hash) => hash === null)) {
  throw new Error('指定した証拠対象のファイルがありません。');
}
if (crosswalkAudit && (!parsedArguments.suiteExplicit || parsedArguments.suiteId !== 'all' || parsedArguments.changedPaths.length)) {
  throw new TypeError('Crosswalk execution audit requires the explicit all suite.');
}
const testFiles = await discoverNodeTestFiles(path.join(repositoryRoot, 'tests-node'));
const sharedSelection = decodeGuiSuiteSelection(process.env.ATARAXIA_GUI_SUITE_SELECTION,
  { suiteId: parsedArguments.suiteId, testFiles });
delete process.env.ATARAXIA_GUI_SUITE_SELECTION;
if (sharedSelection && (!parsedArguments.suiteExplicit || parsedArguments.changedPaths.length
    || parsedArguments.executionPartition !== 'regular' || !deferPrune || crosswalkAudit)) {
  throw new TypeError('共有GUI選択は明示した通常GUI suiteだけで使用できます。');
}
const suiteCatalog = sharedSelection ? null
  : JSON.parse(await readFile(path.join(repositoryRoot, 'tests-node', 'test-suites.json'), 'utf8'));
const changedPaths = parsedArguments.changedPaths.length ? parsedArguments.changedPaths
  : parsedArguments.suiteId === 'all' && !parsedArguments.suiteExplicit ? [
    ...execFileSync('git', ['diff', '--name-only', 'HEAD'], { cwd: repositoryRoot, encoding: 'utf8' }).split(/\r?\n/u),
    ...execFileSync('git', ['ls-files', '--others', '--exclude-standard'], { cwd: repositoryRoot, encoding: 'utf8' }).split(/\r?\n/u),
  ].filter(Boolean) : [];
let changeSelection = changedPaths.length
  ? selectNodeTestsForChanges({ catalog: suiteCatalog, testFiles, repositoryRoot, changedPaths,
    isPresent: (relative) => existsSync(path.join(repositoryRoot, relative)) }) : null;
const changedDependencies = changedPaths.map((file) => path.relative(repositoryRoot, path.resolve(repositoryRoot, file))
  .split(path.sep).join('/')).filter((file) => /^(?:src|scripts|tests-node|tests\/data|configs|locales|assets|data\/default-user)\/.+\.[a-z\d]+$/iu.test(file));
const dependencyStartedAt = performance.now();
const sources = changedDependencies.length && !changeSelection?.fallback ? await discoverModuleSources(repositoryRoot) : null;
const moduleSpecifiers = createModuleSpecifierReader();
const unboundedImports = sources ? findUnboundedRuntimeImports(sources) : [];
const sharedChanges = sources ? findSharedChangedDependencies({ sources, changedPaths: changedDependencies, moduleSpecifiers }) : [];
changeSelection = widenForUnboundedRuntimeImports(changeSelection, testFiles, unboundedImports);
changeSelection = widenForSharedChangedDependencies(changeSelection, testFiles, sharedChanges);
const suiteIds = changeSelection?.suites ?? (parsedArguments.suiteId === 'all' ? ['all'] : [parsedArguments.suiteId]);
const mappedTestFiles = sharedSelection ?? changeSelection?.files
  ?? [...new Set(suiteIds.flatMap((id) => selectNodeTestFiles({ catalog: suiteCatalog, testFiles, suiteId: id })))].sort();
const dependencyResult = changedDependencies.length && !changeSelection?.fallback
  ? await findDependentTestsWithPersistentGraph({ sources, graphStore: createDependencyGraphStore(repositoryRoot),
    changedPaths: changedDependencies, cache: createDependencySelectionCache(repositoryRoot) })
  : { files: [], cacheHit: false };
const dependentTests = dependencyResult.files;
const selection = describeTestSelection(mappedTestFiles, dependentTests.filter((file) => testFiles.includes(file)));
const suiteSelectedTestFiles = selection.map(({ file }) => file);
process.stdout.write(`NODE_SELECTION_TIMING:${JSON.stringify({
  selection_ms: Math.round(performance.now() - selectionStartedAt),
  dependency_ms: Math.round(performance.now() - dependencyStartedAt),
  changed_paths: changedPaths.length, mapped: mappedTestFiles.length, dependent: dependentTests.length,
  selected: selection.length, cache_hit: dependencyResult.cacheHit, full_fallback: changeSelection?.fallback ?? false,
  unbounded_runtime_imports: unboundedImports.length,
  shared_changes: sharedChanges.length,
})}\n`);
if (process.env.ATARAXIA_EXPLAIN_TEST_SELECTION === '1') {
  process.stdout.write(`NODE_SELECTION_REASONS:${JSON.stringify(selection)}\n`);
  if (unboundedImports.length) process.stdout.write(`NODE_SELECTION_UNBOUNDED_IMPORTS:${JSON.stringify(unboundedImports)}\n`);
}
for (const file of dependentTests.filter((file) => testFiles.includes(file))) {
  for (const id of getNodeTestSuiteOwners({ catalog: suiteCatalog, testFile: file })) {
    if (!suiteIds.includes(id)) suiteIds.push(id);
  }
}
const partitionSelection = selectNodeTestsForExecutionPartition({ partition: parsedArguments.executionPartition,
  testFiles: suiteSelectedTestFiles });
const selectedTestFiles = partitionSelection.files;
const incremental = !parsedArguments.suiteExplicit && !crosswalkAudit && changedPaths.length > 0
  && !changeSelection?.fallback && parsedArguments.executionPartition === 'regular' && !partitionSelection.namePattern;
const guiReuse = Boolean(sharedSelection) && allowGuiPureReuse({
  requested: process.env.ATARAXIA_GUI_REUSE_PURE === '1', suiteId: parsedArguments.suiteId,
  partition: parsedArguments.executionPartition, audit: crosswalkAudit,
});
delete process.env.ATARAXIA_GUI_REUSE_PURE;
const reuseEnabled = incremental || guiReuse;
const resultStore = reuseEnabled ? createIncrementalResultStore(repositoryRoot) : null;
const candidates = reuseEnabled ? await prepareIncrementalTests({ root: repositoryRoot, files: selectedTestFiles }) : [];
const savedResults = candidates.length ? await resultStore.read() : {};
const reuse = selectReusableTests(selectedTestFiles, candidates, savedResults);
const caseSelection = incremental ? await prepareCaseSelection({ root: repositoryRoot,
  files: reuse.files, changedPaths }) : null;
const reporter = crosswalkAudit ? './tests-node/test-infrastructure/crosswalk-tap-reporter.js'
  : './tests-node/test-infrastructure/node-test-performance-reporter.js';
const batches = splitNodeTestBatches(buildIncrementalTestBatches(reuse.files, caseSelection),
  { executable: process.execPath, namePattern: partitionSelection.namePattern, reporter });
phases.mark('selection');
if (reuseEnabled) process.stdout.write(`NODE_RESULT_REUSE:${JSON.stringify({
  reused_files: reuse.reused.length, reused_tests: reuse.passed, audited_files: candidates.length,
  selected_case_count: caseSelection?.titles.length ?? null,
})}\n`);
if (selectedTestFiles.length === 0) {
  process.stdout.write(`NODE_SUITE_RESULT:${JSON.stringify({ suite_id: `${suiteIds.join(',')}:${parsedArguments.executionPartition}`,
    test_file_count: 0, tests: 0, pass: 0, fail: 0, skipped: 0, exit_code: 0,
    timed_out: false, output_truncated: false })}\n`);
  process.stdout.write('この実行partitionに該当するNode.jsテストはありません。\n');
  process.exit(0);
}
const suiteId = `${suiteIds.join(',')}:${parsedArguments.executionPartition}`;
const testSuiteTimeoutMs = resolveNodeTestSuiteTimeout({ suiteIds, fileCount: selectedTestFiles.length,
  sandboxGuest: process.env.ATARAXIA_GUI_SANDBOX_GUEST === '1' });

await mkdir(evidenceDirectory, { recursive: true });
const evidenceRootInfo = await lstat(evidenceDirectory);
if (!evidenceRootInfo.isDirectory() || evidenceRootInfo.isSymbolicLink()) throw new TypeError('Evidence root must be a real directory.');

function run(executable, args) {
  return runEvidencePrune(runChild, executable, args, { cwd: repositoryRoot, label: path.basename(args[0] ?? executable),
    timeoutMs: EVIDENCE_PRUNE_TIMEOUT_MS });
}

const startedAt = new Date();
const systemBefore = readSystemCpuTimes();
const resourcesBefore = readResourceSnapshot();
const parentCpuBefore = process.cpuUsage();
const observationStarted = performance.now();
// テスト定義と実行規則の版を記録する。製品依存全体の成功再利用には使わない。
async function fingerprintTestDefinitions(fileHashes) {
  const names = [...selectedTestFiles.map((file) => 'tests-node/' + file), 'package.json',
    'tests-node/test-suites.json', 'tests-node/run-test-and-prune.js',
    'tests-node/node-test-execution-partitions.js', 'tests-node/node-test-suite-selection.js',
    'tests-node/tap-failure-summary.js',
    'tests-node/test-infrastructure/node-test-performance-reporter.js'];
  const inputs = [];
  for (const name of new Set(names)) {
    const contents = await readFile(path.join(repositoryRoot, name));
    inputs.push([name, contents]);
    if (fileHashes && name.startsWith('tests-node/') && name.endsWith('.test.js')) {
      fileHashes.set(name, createHash('sha256').update(contents).digest('hex'));
    }
  }
  return testEvidenceFingerprint(inputs);
}
let testDefinitionsBefore = null;
const testFileHashes = new Map();
try { testDefinitionsBefore = await fingerprintTestDefinitions(testFileHashes); }
catch { process.stderr.write('検証入力の指紋を取得できませんでした。\n'); }
const evidenceId = `${startedAt.toISOString().replaceAll(':', '-')}-${randomUUID()}`;
const evidencePath = path.join(evidenceDirectory, `node-test-${evidenceId}.txt`);
const outputLimit = 16 * 1024 * 1024;
const stdoutChunks = [];
const stderrChunks = [];
let capturedBytes = 0;
let outputTruncated = false;
let testExitCode = 1;
let unconfirmedProcess = false;
let testSignal = null;
let spawnErrorCode = null;
let testTimedOut = false;
let testElapsedMs = null;
let executedBatches = 0;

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

const testUserData = createTestUserDataEnvironment(repositoryRoot);
try {
  const executionStarted = performance.now();
  const result = await runIndependentTestBatches(batches, async (batch) => {
    const testArguments = buildNodeTestArguments(batch.files, batch.pattern ?? partitionSelection.namePattern);
    testArguments[1] = '--test-reporter=' + reporter;
    const batchResult = await runChild(process.execPath, testArguments, {
      cwd: repositoryRoot, label: `Node.js ${suiteId} suite`,
      timeoutMs: Math.max(1, testSuiteTimeoutMs - Math.round(performance.now() - executionStarted)),
      env: createNodeTestExecutionEnvironment(testUserData.env, parsedArguments.executionPartition),
      stdio: ['ignore', 'pipe', 'pipe'], onSpawn(child) {
        capture(child.stdout, stdoutChunks);
        capture(child.stderr, stderrChunks);
      },
    });
    executedBatches += 1;
    return batchResult;
  }, UNCONFIRMED_PROCESS_EXIT_CODE);
  testExitCode = result.code;
  unconfirmedProcess = result.code === UNCONFIRMED_PROCESS_EXIT_CODE;
  testSignal = result.signal;
  testTimedOut = result.timedOut;
  testElapsedMs = Math.round(performance.now() - executionStarted);
  if (testTimedOut) process.stderr.write(`Node.js test suite timed out after ${testSuiteTimeoutMs} ms; its process tree was stopped.\n`);
} catch (error) {
  unconfirmedProcess = error?.code === 'PROCESS_TREE_TERMINATION_UNCONFIRMED';
  if (unconfirmedProcess) testExitCode = UNCONFIRMED_PROCESS_EXIT_CODE;
  spawnErrorCode = typeof error?.code === 'string' ? error.code : 'SPAWN_FAILED';
  process.stderr.write(`Could not start Node.js test suite (${spawnErrorCode}).\n`);
} finally {
  if (unconfirmedProcess) {
    process.stderr.write(`子プロセスの終了が未確認です。テスト領域を保持します ${testUserData.root}\n`);
  } else try { testUserData.cleanup(); }
  catch (error) { testExitCode = 1; process.stderr.write(`テスト領域を清掃できませんでした ${testUserData.root}: ${error.message}\n`); }
}
// 終了未確認時は追加の読取・保存に失敗しても終了コードが失われないよう、ここで処理を区切る。
if (unconfirmedProcess) {
  process.stderr.write('子プロセスの終了未確認を呼出し元へ通知します。\n');
  process.exitCode = UNCONFIRMED_PROCESS_EXIT_CODE;
} else {
phases.mark('execution');
let testDefinitionsAfter = null;
const testFileHashesAfter = new Map();
try { testDefinitionsAfter = await fingerprintTestDefinitions(testFileHashesAfter); }
catch (error) { process.stderr.write(`検証後の指紋取得に失敗しました (${error.code ?? error.name})。\n`); }
const testDefinitionsStable = testDefinitionsBefore !== null && testDefinitionsBefore === testDefinitionsAfter;
const sourceEvidenceAfter = evidenceFiles.length ? await snapshotTestSourceEvidence(repositoryRoot, evidenceFiles) : null;
const sourceEvidenceStable = sourceEvidenceBefore !== null && JSON.stringify(sourceEvidenceBefore) === JSON.stringify(sourceEvidenceAfter);
if (evidenceFiles.length && !sourceEvidenceStable) {
  process.stderr.write('検証中に証拠対象のファイルが変わりました。\n');
  testExitCode = 1;
}
if (!testDefinitionsStable) {
  const changedDefinitions = [...testFileHashes].filter(([file, hash]) => testFileHashesAfter.get(file) !== hash).map(([file]) => file);
  if (changedDefinitions.length) process.stderr.write(`変化したテスト定義 ${JSON.stringify(changedDefinitions)}\n`);
  testExitCode = 1;
  process.stderr.write('検証中にテスト定義が変化したか、指紋を確認できませんでした。\n');
}

const stdout = Buffer.concat(stdoutChunks);
const stderr = Buffer.concat(stderrChunks);
const stdoutText = stdout.toString('utf8');
if (crosswalkAudit) {
  const lines = stdoutText.split(/\r?\n/u).filter((entry) => entry.startsWith('CROSSWALK_EXECUTION_RECORDS:'))
    .map((entry) => entry.slice('CROSSWALK_EXECUTION_RECORDS:'.length));
  if (lines.length !== batches.length) {
    testExitCode = 1;
    process.stderr.write('Crosswalk execution records are missing.\n');
  } else {
    const records = mergeCrosswalkExecutionRecords(lines);
    const crosswalk = JSON.parse(await readFile(path.join(repositoryRoot, 'tests-node', 'legacy-test-crosswalk.json'), 'utf8'));
    const cases = crosswalk.cases.map((entry) => ({ ...entry, test_refs: (entry.test_refs ?? []).filter((reference) =>
      parsedArguments.executionPartition !== 'links' || NODE_TEST_LINK_OPERATION_CASES.some((link) =>
        reference.path === `tests-node/${link.file}` && reference.title === link.title)) }));
    const audit = assessCrosswalkExecution(cases, records);
    process.stdout.write(`CROSSWALK_EXECUTION_AUDIT:${JSON.stringify({ partition: parsedArguments.executionPartition,
      complete: audit.unresolved.length === 0, ...audit })}\n`);
    const deferredReferences = parsedArguments.executionPartition === 'regular'
      ? NODE_TEST_LINK_OPERATION_CASES.map((link) => ({ path: `tests-node/${link.file}`, title: link.title })) : [];
    const unexpectedSkips = findUnexpectedCrosswalkSkips(audit, deferredReferences);
    if (audit.counts.failed || audit.counts.unobserved || audit.counts.ambiguous || unexpectedSkips.length) {
      testExitCode = 1;
      if (unexpectedSkips.length) process.stderr.write(`Unexpected crosswalk skips: ${unexpectedSkips.length}\n`);
    }
  }
}
const totals = summarizeTapExecution(stdoutText, { plannedBatches: batches.length, executedBatches, exitCode: testExitCode });
const tapTotals = totals ?? { tests: null, pass: null, fail: null, skipped: null };
if (!totals || outputTruncated || testTimedOut || testSignal || (totals?.fail ?? 0) > 0
    || (!totals?.tests && !reuse.passed)) {
  if (testExitCode === 0) testExitCode = 1;
  process.stderr.write('テスト集計が不足・不整合、または実行が不完全です。\n');
}
if (!reuse.files.length && reuse.passed) {
  Object.assign(tapTotals, { tests: 0, pass: 0, fail: 0, skipped: 0 });
}
if (reuse.passed && tapTotals.tests !== null && tapTotals.pass !== null) {
  tapTotals.tests += reuse.passed;
  tapTotals.pass += reuse.passed;
}
if (reuseEnabled && candidates.length && testExitCode === 0 && !testTimedOut && !outputTruncated
    && tapTotals.tests !== null && tapTotals.fail === 0 && tapTotals.pass !== null) {
  await resultStore.write({ ...savedResults, ...successfulIncrementalEntries(candidates) });
}
if (parsedArguments.executionPartition === 'links'
    && tapTotals.pass !== partitionSelection.selectedTestCount) {
  testExitCode = 1;
  process.stderr.write(`Link-operation partition expected ${partitionSelection.selectedTestCount} passing tests, got ${tapTotals.pass ?? 'unknown'}.\n`);
}
process.stdout.write(`NODE_SUITE_RESULT:${JSON.stringify({ suite_id: suiteId, test_file_count: selectedTestFiles.length,
  planned_batches: batches.length, executed_batches: executedBatches,
  reused_files: reuse.reused.length, reused_tests: reuse.passed,
  ...tapTotals, exit_code: testExitCode,
  timed_out: testTimedOut, output_truncated: outputTruncated })}\n`);
let failureDiagnostics = null;
if (testExitCode !== 0) {
  const failures = summarizeTapFailures(stdoutText);
  process.stderr.write(`NODE_SUITE_FAILURES:${JSON.stringify(failures)}\n`);
  try {
    const reports = stdoutText.split(/\r?\n/u).filter((line) => line.startsWith('# TEST_FAILURE_DIAGNOSTICS:'))
      .map((line) => JSON.parse(line.slice('# TEST_FAILURE_DIAGNOSTICS:'.length)));
    if (reports.length) failureDiagnostics = combineFailureDiagnostics(reports);
  } catch { /* 不正な診断は欠測として扱う。 */ }
  process.stdout.write(`NODE_SUITE_DIAGNOSTICS:${JSON.stringify({ suite_id: suiteId, diagnostics: failureDiagnostics })}\n`);
}
const metadata = Buffer.from(`\n# Ataraxia test evidence\n# suite_id: ${suiteId}\n# test_file_count: ${selectedTestFiles.length}\n# started_at: ${startedAt.toISOString()}\n# node: ${process.version}\n# elapsed_ms: ${testElapsedMs ?? 'unknown'}\n# timeout_ms: ${testSuiteTimeoutMs}\n# exit_code: ${testExitCode}\n# timed_out: ${testTimedOut}\n# signal: ${testSignal ?? 'none'}\n# spawn_error: ${spawnErrorCode ?? 'none'}\n# output_truncated: ${outputTruncated}\n# stderr_bytes: ${stderr.length}\n`, 'utf8');
process.stdout.write(`NODE_SUITE_TIMING:${JSON.stringify({ suite_id: suiteId, elapsed_ms: testElapsedMs, timeout_ms: testSuiteTimeoutMs,
  timed_out: testTimedOut, exit_code: testExitCode })}\n`);
let evidenceExitCode = 0;
const observations = stdoutText.split(/\r?\n/u).filter((line) => line.startsWith('# TEST_PERFORMANCE_CASES:'))
  .map((line) => {
    try { return JSON.parse(line.slice('# TEST_PERFORMANCE_CASES:'.length)); } catch { return null; }
  }).filter(Boolean);
const observedFiles = observations.flatMap((entry) => entry.files ?? []).map((entry) => ({
  file: entry.file, elapsed_ms: entry.elapsed_ms, count: entry.count, passed: entry.failed === 0 && entry.passed !== false,
  skipped: entry.skipped ?? null,
  complete: !crosswalkAudit && !partitionSelection.namePattern && !reuse.reused.length
    && batches.every(({ pattern }) => !pattern)
    && !NODE_TEST_LINK_OPERATION_CASES.some(({ file }) => 'tests-node/' + file === entry.file),
  sha256: testFileHashes.get(entry.file) ?? null,
}));
const selectionHash = createHash('sha256').update(JSON.stringify({
  batches: batches.map(({ files, pattern }) => ({ files, pattern: pattern ?? partitionSelection.namePattern ?? null })),
  reused: reuse.reused.length, audit: crosswalkAudit,
})).digest('hex');
const parentCpu = process.cpuUsage(parentCpuBefore);
phases.mark('analysis');
const performanceRecordId = await savePerformanceRecord(repositoryRoot, {
  schema_version: 1, recorded_at: startedAt.toISOString(),
  context: { ...performanceContext(suiteId, incremental ? 'incremental' : 'explicit'),
    ...(sourceEvidenceBefore ? { source_evidence: sourceEvidenceBefore, source_evidence_stable: sourceEvidenceStable } : {}),
    selection_sha256: selectionHash, test_definitions_sha256: testDefinitionsBefore,
    test_definitions_stable: testDefinitionsStable,
    test_files_complete: !crosswalkAudit && !partitionSelection.namePattern && !reuse.reused.length
      && batches.every(({ pattern }) => !pattern) },
  status: testTimedOut ? 'timeout' : testExitCode !== 0 ? 'failed'
    : outputTruncated || observations.length !== batches.length || !observedFiles.length ? 'incomplete' : 'passed',
  elapsed_ms: Math.round(performance.now() - observationStarted),
  system_busy_fraction: systemBusyFraction(systemBefore, readSystemCpuTimes()),
  resources: summarizeResourceObservation(resourcesBefore, readResourceSnapshot()),
  timeout_ms: testSuiteTimeoutMs, timed_out: testTimedOut,
  parent_cpu_us: parentCpu.user + parentCpu.system, parent_rss_bytes: process.memoryUsage().rss,
  phases: phases.snapshot(),
  files: observedFiles, case_distributions: observations.map((entry) => entry.cases),
  slow_cases: observations.flatMap((entry) => entry.slow_cases ?? []).sort((a, b) => b.elapsed_ms - a.elapsed_ms).slice(0, 20),
  ...(testExitCode !== 0 ? { failure_diagnostics: failureDiagnostics } : {}),
  counts: tapTotals, reused_files: reuse.reused.length, output_truncated: outputTruncated,
});
if (!performanceRecordId) evidenceExitCode = 1;
process.stdout.write(`NODE_SUITE_EVIDENCE:${JSON.stringify({ suite_id: suiteId, node: process.version,
  platform: process.platform, arch: process.arch, test_definitions_sha256: testDefinitionsBefore,
  stable: testDefinitionsStable, record_id: performanceRecordId })}\n`);
try {
  const fingerprintMetadata = Buffer.from(`# test_definitions_sha256: ${testDefinitionsBefore ?? 'unknown'}\n# test_definitions_stable: ${testDefinitionsStable}\n`);
  await writeFile(evidencePath, Buffer.concat([stdout, metadata, fingerprintMetadata, stderr]), { flag: 'wx' });
} catch (error) {
  evidenceExitCode = 1;
  process.stderr.write(`Could not persist Node.js test evidence (${typeof error?.code === 'string' ? error.code : 'WRITE_FAILED'}).\n`);
}
phases.mark('persistence');
let pruneExitCode = 0;
if (!deferPrune && !unconfirmedProcess) {
  const pruneArgs = [path.join(repositoryRoot, 'tests-node', 'prune-evidence.js'), '--apply'];
  const pruneResult = await run(process.execPath, pruneArgs);
  pruneExitCode = pruneResult.code;
  if (pruneExitCode === UNCONFIRMED_PROCESS_EXIT_CODE) unconfirmedProcess = true;
  process.stdout.write(`EVIDENCE_PRUNE_TIMING:${JSON.stringify({ elapsed_ms: pruneResult.elapsedMs,
    timeout_ms: EVIDENCE_PRUNE_TIMEOUT_MS, timed_out: pruneResult.timedOut, exit_code: pruneExitCode })}\n`);
  if (pruneExitCode !== 0) process.stderr.write(`Evidence pruning failed with exit code ${pruneExitCode}.\n`);
}
if (!deferPrune) phases.mark('prune');
process.stdout.write(`NODE_PHASE_TIMING:${JSON.stringify({ suite_id: suiteId, phases: phases.snapshot() })}\n`);
process.exitCode = unconfirmedProcess ? UNCONFIRMED_PROCESS_EXIT_CODE
  : testExitCode !== 0 ? testExitCode : evidenceExitCode !== 0 ? evidenceExitCode : pruneExitCode;
}
