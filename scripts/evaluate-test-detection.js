import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { discoverModuleSources, findDependentTests, findUnboundedRuntimeImports } from '../tests-node/test-infrastructure/changed-module-dependencies.js';
import { buildNodeTestArguments, discoverNodeTestFiles, selectNodeTestsForChanges } from '../tests-node/node-test-suite-selection.js';
import { createNodeTestExecutionEnvironment } from '../tests-node/node-test-execution-partitions.js';
import { summarizeTapFailures } from '../tests-node/tap-failure-summary.js';
import { readSystemCpuTimes, readResourceSnapshot, summarizeResourceObservation } from '../tests-node/test-infrastructure/test-performance-store.js';
import { systemBusyFraction } from '../tests-node/test-infrastructure/test-performance-observation.js';
import { compareValidationFailureEvidence, summarizeMutationStageTimings } from './evaluate-validation-stages.js';
import { rewriteRelativeModuleReferences } from './test-module-reference-rewrite.js';
import { parseTestDetectionArguments } from './test-detection-arguments.js';

const root = new URL('../', import.meta.url);
const cases = [
  { module: 'src/application/project-store.js', test: 'tests-node/projects/project-store.test.js', optIn: true, expectFullFallback: true, mutations: [
    ['project-path-escape', 'if (!paths.isWithinDirectory(root, resolved))', 'if (false)',
      'rejects an adapter-resolved path outside the root before filesystem effects'],
  ] },
  { module: 'src/electron/settings-search.js', test: 'tests-node/electron/settings-search.test.js', optIn: true, mutations: [
    ['settings-search-specificity', "['maximum web search results', 'web-search-maximum-results']", "['maximum web search results', 'gui-theme-select']",
      '設定検索は旧WPFの用語を一般・モデル・ツールへ対応付ける'],
  ] },
  { module: 'src/domain/evidence-retention.js', test: 'tests-node/domain/evidence-retention.test.js', mutations: [
    ['ownership', 'ownerContents.trim() === match[1]', 'true', 'classifies generated Electron layout captures for local cleanup'],
    ['referenced', 'else if (referencedNames.has(name))', 'else if (false)', 'retains referenced evidence and identifies only known generated artifacts as removable'],
    ['symlink', 'entry.isSymbolicLink === true', 'false', 'never proposes symlinks or unrecognized generated evidence for deletion'],
  ] },
  { module: 'src/domain/core-measurement-aggregation.js', test: 'tests-node/domain/core-measurement-aggregation.test.js', mutations: [
    ['success-evidence', 'if (!report.measurements.every(consistentAttempt))', 'if (false)', '実測出力の役割列とReporter証拠を照合し改変を拒否する'],
  ] },
  { module: 'src/domain/command-policy.js', test: 'tests-node/domain/command-policy.test.js', expectFullFallback: true, mutations: [
    ['stale-approval', "hashes[id] !== getCommandPolicyFingerprint(rule, hashText)", "false", 'rejects invalid or stale approvals without saving a candidate task'],
    ['task-approval', "if (!approved.includes(rule.id))", "if (false)", 'resolves only bounded string arguments matching the approved command policy'],
    ['argument-allowlist', "if (!await testRegex(rule.arguments_regex, argumentText))", "if (false)", 'resolves only bounded string arguments matching the approved command policy'],
  ] },
  { module: 'src/domain/session-search-query.js', test: 'tests-node/domain/session-search-query.test.js', optIn: true, mutations: [
    ['search-unread', "filters.unread = filterValue.toLowerCase() === 'true';", "filters.unread = filterValue.toLowerCase() !== 'true';",
      '状態と未読と UTC 更新期間を検証し、曖昧な日付や重複を拒否する'],
    ['search-date', 'filters.updated_after >= filters.updated_before', 'false',
      '状態と未読と UTC 更新期間を検証し、曖昧な日付や重複を拒否する'],
  ] },
  { module: 'src/application/conversation-workflow-application.js', test: 'tests-node/application/conversation-workflow-application.test.js',
    optIn: true, expectFullFallback: true, mutations: [
      ['retry-cancel', "signal?.throwIfAborted();\n        requestId = resumedRequest.entry.entry_id;",
        "requestId = resumedRequest.entry.entry_id;", '再試行の基準照合中に停止された依頼を実行中へ戻さない'],
      ['late-workflow-result', "signal?.throwIfAborted();\n      } catch (error) {\n        workflowExecutionError = error;",
        "} catch (error) {\n        workflowExecutionError = error;", '実行先が停止後に回答を返しても会話へ確定しない'],
      ['snapshot-before-cancel', "signal?.throwIfAborted();\n      if (!captureBaseSnapshot) return;",
        "if (!captureBaseSnapshot) return;", '依頼の保存準備中の停止は基準取得と依頼確定を抑止する'],
      ['snapshot-after-cancel', "signal?.throwIfAborted();\n    }\n    async function submit",
        "}\n    async function submit", '依頼の保存準備中の停止は基準取得と依頼確定を抑止する'],
    ] },
  { module: 'src/application/conversation-application.js', test: 'tests-node/application/conversation-application.test.js',
    optIn: true, expectFullFallback: true, mutations: [
      ['conversation-read-route', 'conversationStore.getConversation(projectName, sessionId)',
        "conversationStore.getConversation(projectName, 'other-session')", '会話の読取りと保存は同名セッションもプロジェクトとIDの組で配送する'],
      ['conversation-write-route', 'conversationStore.addRequest(projectName, sessionId, body, options)',
        "conversationStore.addRequest(projectName, 'other-session', body, options)", '会話の読取りと保存は同名セッションもプロジェクトとIDの組で配送する'],
    ] },
  { module: 'src/application/conversation-reference-background.js', test: 'tests-node/application/conversation-reference-background.test.js',
    optIn: true, expectFullFallback: true, mutations: [
      ['index-write-cancel', 'chunks }, { signal });', 'chunks });', '索引の保存準備中に停止した場合は遅延した書込みを確定しない'],
    ] },
  { module: 'src/electron/gui-background-ui.js', test: 'tests-node/electron/gui-background-gallery.test.js',
    optIn: true, mutations: [
      ['thumbnail-stale-cache', 'if (version === generation && validImage(url) && url.length < 262144)',
        'if (validImage(url) && url.length < 262144)', '旧一覧の遅延サムネイルと監視通知は新しい一覧へ反映しない'],
      ['thumbnail-serial', 'const request = thumbnailRequest.then(', 'const request = Promise.resolve().then(',
        '旧一覧の遅延サムネイルと監視通知は新しい一覧へ反映しない'],
      ['thumbnail-observer', 'if (version !== generation) return;', 'if (false) return;',
        '旧一覧の遅延サムネイルと監視通知は新しい一覧へ反映しない'],
    ] },
  { module: 'src/electron/session-history-loader.js', test: 'tests-node/electron/session-history-loader.test.js',
    // 単一機能の逆依存選択が可能になった。古い応答と取消の検出は全件と照合する。
    optIn: true, mutations: [
      ['session-stale-render', "if (!current()) return 'superseded';\n        render(conversation);",
        'render(conversation);', '切替時に旧履歴を消し、古い取得結果を新しい会話へ表示しない'],
      ['session-cancel-revision', 'revision += 1;\n      if (loading)', 'if (loading)',
        '選択を破棄すると読込状態を解除し、遅れた応答を無視する'],
    ] },
  { module: 'src/electron/workflow-clarification-dialog.js', test: 'tests-node/electron/workflow-clarification-dialog.test.js',
    optIn: true, mutations: [
      ['clarification-required', 'if (empty) { empty.input.focus(); return; }',
        'if (false && empty) { empty.input.focus(); return; }', '空回答では閉じず複数の質問への回答をそろえてから返す'],
      ['clarification-layer', 'dialogLayer.append(dialog);', 'page.body.append(dialog);', '確認ダイアログは共有ダイアログ層に配置する'],
    ] },
  { module: 'scripts/ui-operation-contracts.js', test: 'tests-node/test-infrastructure/ui-operation-contracts.test.js',
    optIn: true, mutations: [
      ['ui-contract-duplicate', 'ids.has(item.id)', 'false',
        'UI操作契約は参照欠落と重複を拒否し静的対応だけを報告する'],
      ['ui-contract-missing-gate', '!smokeChecks.has(key)', 'false',
        '操作契約の判定は実行時の拒否条件に接続されている必要がある'],
    ] },
];

const dataUrl = (value) => `data:text/javascript;base64,${Buffer.from(value).toString('base64')}`;

const args = process.argv.slice(2);
if (args.length === 1 && args[0] === '--list-mutations') {
  process.stdout.write(JSON.stringify(cases.flatMap((item) => item.mutations.map(([id]) =>
    ({ id, module: item.module, opt_in: Boolean(item.optIn),
      expect_full_fallback: Boolean(item.expectFullFallback) })))) + '\n');
  process.exit(0);
}
const { compare, compareGraph, selectedMutation, rounds } = parseTestDetectionArguments(args,
  cases.flatMap((item) => item.mutations.map(([id]) => id)));

const activeCases = cases.filter((item) => selectedMutation
  ? item.mutations.some(([id]) => id === selectedMutation) : !item.optIn)
  .map((item) => ({ ...item, mutations: item.mutations.filter(([id]) => !selectedMutation || id === selectedMutation) }));
const sources = await discoverModuleSources(fileURLToPath(root));
const graphInventory = compareGraph ? {
  tests: await discoverNodeTestFiles(fileURLToPath(new URL('tests-node/', root))),
  catalog: JSON.parse(await readFile(new URL('tests-node/test-suites.json', root), 'utf8')),
  unbounded: findUnboundedRuntimeImports(sources),
} : null;
const graphBaselines = new Map();

function reporterCount(output, name) {
  const matches = String(output).split(/\r?\n/u).filter((line) => new RegExp('^# ' + name + ' [0-9]+$', 'u').test(line));
  return matches.length === 1 ? Number(matches[0].split(' ').at(-1)) : null;
}

function startResourceObservation() {
  return { system: readSystemCpuTimes(), parent: readResourceSnapshot() };
}

function finishResourceObservation(before) {
  return { system_busy_fraction: systemBusyFraction(before.system, readSystemCpuTimes()),
    system_scope: 'whole-system-including-test',
    resources: summarizeResourceObservation(before.parent, readResourceSnapshot()) };
}

// 実験専用の逆依存選択。通常の共有変更の全件復帰には接続しない。
function graphCandidateArguments(module) {
  const selection = selectNodeTestsForChanges({ catalog: graphInventory.catalog, testFiles: graphInventory.tests,
    repositoryRoot: fileURLToPath(root), changedPaths: [module] });
  if (selection.fallback || graphInventory.unbounded.length) return null;
  const dependencies = findDependentTests({ sources, changedPaths: [module] });
  const files = [...new Set([...selection.files, ...dependencies])].sort();
  if (!files.length || files.length >= graphInventory.tests.length || files.some((file) => !graphInventory.tests.includes(file))) return null;
  const args = buildNodeTestArguments(files);
  args[1] = '--test-reporter=./tests-node/test-infrastructure/node-test-performance-reporter.js';
  return { args, fileCount: files.length };
}

function graphBaseline(module, graph) {
  if (graphBaselines.has(module)) return graphBaselines.get(module);
  if (!graph) return { passed: false };
  const env = createNodeTestExecutionEnvironment(process.env, 'regular');
  delete env.NODE_TEST_CONTEXT;
  const observation = startResourceObservation();
  const child = spawnSync(process.execPath, graph.args, { cwd: fileURLToPath(root), env, encoding: 'utf8',
    timeout: 180_000, maxBuffer: 16 * 1024 * 1024, windowsHide: true });
  const resources = finishResourceObservation(observation);
  const tests = reporterCount(child.stdout, 'tests'), failed = reporterCount(child.stdout, 'fail');
  const passed = !child.error && !child.signal && child.status === 0 && tests > 0 && failed === 0;
  const result = { passed, files: graph.fileCount, tests, failed, ...resources };
  graphBaselines.set(module, result);
  return result;
}

function compareStages(item, mutation, round) {
  const [id, original, replacement, expectedFailure] = mutation;
  const target = new URL(item.module, root).href;
  // フックはこの評価用の子プロセスとその子だけに適用する。
  const source = readFileSync(new URL(target), 'utf8');
  const changed = source.replace(original, replacement);
  if (source === changed) throw new Error('Mutation target missing');
  const replacementUrl = dataUrl(rewriteRelativeModuleReferences(changed, target));
  // 解決先だけを差し替え、CommonJSの読み込み方式には介入しない。
  const preload = dataUrl(`import { registerHooks } from 'node:module';
    registerHooks({ resolve(specifier, context, nextResolve) {
      const resolved = nextResolve(specifier, context);
      return resolved.url === ${JSON.stringify(target)}
        ? { url: ${JSON.stringify(replacementUrl)}, shortCircuit: true } : resolved;
    } });`);
  const env = { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --import=${preload}`.trim() };
  delete env.NODE_TEST_CONTEXT;
  const graph = compareGraph ? graphCandidateArguments(item.module) : null;
  const baseline = compareGraph ? graphBaseline(item.module, graph) : null;
  const modes = compareGraph ? [
    ['full', 'selected', 'graph'], ['graph', 'full', 'selected'], ['selected', 'graph', 'full'],
  ][(round - 1) % 3] : round % 2 ? ['full', 'selected'] : ['selected', 'full'];
  const stages = modes.map((mode) => {
    const args = mode === 'graph' ? graph?.args : ['tests-node/run-test-and-prune.js', ...(mode === 'full'
      ? ['--suite', 'all', '--partition', 'regular'] : ['--changed-path', item.module])];
    if (!args) return { mode, detected: false, selection_valid: false };
    const observation = startResourceObservation();
    const started = performance.now();
    const child = spawnSync(process.execPath, args, { cwd: fileURLToPath(root),
      env: mode === 'graph' ? createNodeTestExecutionEnvironment(env, 'regular') : env, encoding: 'utf8',
      timeout: 180_000, maxBuffer: 16 * 1024 * 1024, windowsHide: true });
    const elapsed_ms = Math.round(performance.now() - started);
    const resources = finishResourceObservation(observation);
    const lines = `${child.stdout ?? ''}\n${child.stderr ?? ''}`.split(/\r?\n/u);
    const read = (prefix) => {
      const matches = lines.filter((line) => line.startsWith(prefix));
      if (matches.length !== 1) return null;
      try { return JSON.parse(matches[0].slice(prefix.length)); } catch { return null; }
    };
    const count = (name) => reporterCount(child.stdout, name);
    const result = mode === 'graph' ? { exit_code: child.status, timed_out: Boolean(child.error),
      output_truncated: Boolean(child.error), tests: count('tests'), fail: count('fail') } : read('NODE_SUITE_RESULT:');
    const failures = mode === 'graph' ? summarizeTapFailures(child.stdout ?? '') : read('NODE_SUITE_FAILURES:');
    const selection = mode === 'graph' ? { full_fallback: false } : read('NODE_SELECTION_TIMING:');
    const detected = !child.error && !child.signal && child.status === 1 && result?.exit_code === 1
      && result.timed_out === false && result.output_truncated === false && result.fail > 0
      && failures?.lines?.some((line) => line.includes(expectedFailure)) === true;
    const selectionValid = mode === 'full' || mode === 'graph' && Boolean(graph) || (typeof selection?.full_fallback === 'boolean'
      && selection.full_fallback === Boolean(item.expectFullFallback));
    return { mode, elapsed_ms, ...resources, diagnostics: read('NODE_SUITE_DIAGNOSTICS:')?.diagnostics ?? null,
      output_bytes: Buffer.byteLength(child.stdout ?? '') + Buffer.byteLength(child.stderr ?? ''),
      detected, selection_valid: selectionValid, full_fallback: selection?.full_fallback ?? null,
      tests: result?.tests ?? null, failed: result?.fail ?? null,
      failure_lines: Array.isArray(failures?.lines) ? failures.lines.slice(0, 8) : null,
      omitted_failures: failures?.count != null && Array.isArray(failures.lines)
        ? Math.max(0, failures.count - Math.min(8, failures.lines.length)) : null };
  });
  const full = stages.find((stage) => stage.mode === 'full');
  return { id, round, stages, failure_comparison: compareValidationFailureEvidence(
    full, stages.find((stage) => stage.mode === 'selected')),
    ...(compareGraph ? { graph_baseline: baseline,
      graph_comparison: compareValidationFailureEvidence(full, stages.find((stage) => stage.mode === 'graph')) } : {}) };
}
function run(moduleSource, testSource, testUrl, moduleUrl, expectedFailure = null) {
  // 実テストの相対参照を元の場所へ解決し、対象実装だけをメモリ内で差し替える。
  const resolvedModuleSource = rewriteRelativeModuleReferences(moduleSource, moduleUrl);
  const rewritten = rewriteRelativeModuleReferences(testSource, testUrl, moduleUrl, dataUrl(resolvedModuleSource))
    .replaceAll('import.meta.url', JSON.stringify(testUrl));
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  // Windowsのコマンドライン長制限を避け、書き換えたテストは標準入力で渡す。
  const child = spawnSync(process.execPath, ['--test-reporter=tap', '--input-type=module'],
    { input: rewritten, env, encoding: 'utf8', timeout: 15000, maxBuffer: 1024 * 1024, windowsHide: true });
  const failures = (child.stdout ?? '').split(/\r?\n/u).filter((line) => /^not ok \d+ - /u.test(line));
  return { exit: child.status, detected: expectedFailure ? failures.some((line) => line.endsWith(` - ${expectedFailure}`))
    : failures.length > 0, complete: !child.error && !child.signal && child.status !== null };
}

const results = [];
for (const item of activeCases) {
  const moduleUrl = new URL(item.module, root).href;
  const testUrl = new URL(item.test, root).href;
  const [source, testSource] = await Promise.all([moduleUrl, testUrl].map((url) => readFile(new URL(url), 'utf8')));
  const selected = findDependentTests({ sources, changedPaths: [item.module] });
  const required = item.test.slice('tests-node/'.length);
  if (!selected.includes(required)) throw new Error('必要な回帰テストが選択されませんでした。');
  const baseline = run(source, testSource, testUrl, moduleUrl);
  const mutants = item.mutations.map(([id, original, replacement, expectedFailure]) => {
    const mutation = source.replace(original, replacement);
    if (mutation === source) throw new Error(`変異箇所が見つかりません。 ${id}`);
    return { id, ...run(mutation, testSource, testUrl, moduleUrl, expectedFailure) };
  });
  results.push({ module: item.module, required, selected_count: selected.length, baseline, mutants });
}
const stageComparisons = compare
  ? activeCases.flatMap((item) => item.mutations.filter(([id]) => !selectedMutation || id === selectedMutation)
    .flatMap((mutation) => Array.from({ length: rounds }, (_, index) => compareStages(item, mutation, index + 1)))) : null;
const passed = results.every(({ baseline, mutants }) => baseline.complete && baseline.exit === 0
  && mutants.every((result) => result.complete && result.exit !== 0 && result.detected))
  && (!stageComparisons || stageComparisons.every(({ stages, failure_comparison, graph_comparison, graph_baseline }) => failure_comparison.status === 'matched'
    && (!compareGraph || graph_baseline?.passed && graph_comparison?.status === 'matched')
    && stages.every(({ detected, selection_valid }) => detected && selection_valid)));
const timingAssessments = stageComparisons ? [...new Set(stageComparisons.map(({ id }) => id))].map((id) => ({
  id, ...summarizeMutationStageTimings(stageComparisons.filter((round) => round.id === id), { graph: compareGraph }),
})) : null;
process.stdout.write(`${JSON.stringify({ passed, results, stageComparisons, timingAssessments })}\n`);
if (!passed) process.exitCode = 1;
