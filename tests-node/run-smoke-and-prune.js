import { lstat, mkdir } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';
import { isWaitTraceSmoke } from '../scripts/test-wait-trace-core.js';
import { createSmokeChildRunner } from './smoke-child-runner.js';
import { createTestUserDataEnvironment } from './test-infrastructure/test-user-data-environment.js';
import { runOwnedSmoke, runEvidencePrune, UNCONFIRMED_PROCESS_EXIT_CODE } from './owned-smoke-environment.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');
const DEFAULT_SMOKE_TIMEOUT_MS = 15_000;
// クリーンなcheckoutでは許可コマンドが全suiteを実行するため、その期限と終了検査を待つ。
const COMMAND_RUNNER_SMOKE_TIMEOUT_MS = 150_000;
const NODE_CLI_WORKFLOW_SMOKE_TIMEOUT_MS = 15_000;
const PACKAGED_SMOKE_TIMEOUT_MS = 360_000;
const GUI_SMOKE_TIMEOUT_MS = 270_000;
const KOBOLDCPP_COMPLETION_SMOKE_TIMEOUT_MS = 10_000;
const KOBOLDCPP_LOCAL_MODEL_SMOKE_TIMEOUT_MS = 540_000;
const SAFE_STORAGE_SMOKE_TIMEOUT_MS = 10_000;
const MODEL_COMPARISON_LOOPBACK_SMOKE_TIMEOUT_MS = 10_000;
const LEGACY_PROJECT_MIGRATION_SMOKE_TIMEOUT_MS = 10_000;
const PRUNE_TIMEOUT_MS = 2_500;
const run = createSmokeChildRunner();

await mkdir(evidenceDirectory, { recursive: true });
const evidenceRootInfo = await lstat(evidenceDirectory);
if (!evidenceRootInfo.isDirectory() || evidenceRootInfo.isSymbolicLink()) throw new TypeError('Evidence root must be a real directory.');
const allowedScripts = new Set([
  'run-command-runner-smoke.js', 'run-node-cli-smoke.js', 'run-session-execution-lock-smoke.js', 'run-node-cli-workflow-loopback-smoke.js',
  'run-executor-process-smoke.js', 'run-mcp-stdio-smoke.js',
  'run-mcp-http-loopback-smoke.js', 'run-mcp-oauth-loopback-smoke.js', 'run-web-research-loopback-smoke.js',
  'run-audio-transcription-loopback-smoke.js', 'run-prompt-autocomplete-loopback-smoke.js',
  'run-electron-runtime-smoke.js', 'run-electron-gui-smoke.js', 'run-packaged-electron-smoke.js',
  'run-electron-hidden-ui-smoke.js',
  'run-koboldcpp-process-smoke.js', 'run-koboldcpp-completion-smoke.js', 'run-workspace-embedding-loopback-smoke.js',
  'run-koboldcpp-local-model-smoke.js',
  'run-legacy-project-migration-smoke.js', 'run-model-comparison-loopback-smoke.js',
  'run-electron-safe-storage-smoke.js',
]);
const scriptName = process.argv[2];
if (!allowedScripts.has(scriptName)) throw new TypeError('Smoke script is not in the explicit allowlist.');

const smokeTimeoutMs = scriptName === 'run-command-runner-smoke.js' ? COMMAND_RUNNER_SMOKE_TIMEOUT_MS
  : scriptName === 'run-node-cli-workflow-loopback-smoke.js' ? NODE_CLI_WORKFLOW_SMOKE_TIMEOUT_MS
  : scriptName === 'run-legacy-project-migration-smoke.js' ? LEGACY_PROJECT_MIGRATION_SMOKE_TIMEOUT_MS
  : scriptName === 'run-koboldcpp-completion-smoke.js' ? KOBOLDCPP_COMPLETION_SMOKE_TIMEOUT_MS
  : scriptName === 'run-koboldcpp-local-model-smoke.js' ? KOBOLDCPP_LOCAL_MODEL_SMOKE_TIMEOUT_MS
  : scriptName === 'run-model-comparison-loopback-smoke.js' ? MODEL_COMPARISON_LOOPBACK_SMOKE_TIMEOUT_MS
  : scriptName === 'run-electron-safe-storage-smoke.js' ? SAFE_STORAGE_SMOKE_TIMEOUT_MS
  : scriptName === 'run-packaged-electron-smoke.js' ? PACKAGED_SMOKE_TIMEOUT_MS
  : scriptName === 'run-electron-hidden-ui-smoke.js' ? 420_000
  : scriptName === 'run-electron-gui-smoke.js' ? GUI_SMOKE_TIMEOUT_MS : DEFAULT_SMOKE_TIMEOUT_MS;
let result;
try {
  const target = path.join(repositoryRoot, 'tests-node', scriptName);
  const traceEntry = process.env.ATARAXIA_WAIT_TRACE_ENTRY;
  if (traceEntry && (!process.env.ATARAXIA_WAIT_TRACE_DIRECTORY || path.resolve(traceEntry) !== target
      || !isWaitTraceSmoke('tests-node/' + scriptName))) throw new TypeError('待機診断の入口が不正です。');
  const preload = traceEntry ? ['--import', pathToFileURL(path.join(repositoryRoot, 'scripts/test-wait-trace-preload.js')).href] : [];
  result = await runOwnedSmoke({ root: repositoryRoot,
    createEnvironment: (root) => createTestUserDataEnvironment(root, process.env, {
      compact: scriptName === 'run-electron-gui-smoke.js' || scriptName === 'run-packaged-electron-smoke.js'
        || scriptName === 'run-electron-hidden-ui-smoke.js',
      // Windows表示GUIのファイル操作は所有された短いシステム一時領域で検証する。
      ...(process.platform === 'win32' && ['run-electron-gui-smoke.js', 'run-packaged-electron-smoke.js'].includes(scriptName)
        ? { temporaryParent: realpathSync(tmpdir()) } : {}),
    }),
  run, executable: process.execPath, args: [...preload, target, ...process.argv.slice(3)],
    options: { timeoutMs: smokeTimeoutMs, label: scriptName, cwd: repositoryRoot } });
} catch (error) {
  if (error?.code !== 'PROCESS_TREE_TERMINATION_UNCONFIRMED') throw error;
  result = { code: UNCONFIRMED_PROCESS_EXIT_CODE };
}
if (result.code === UNCONFIRMED_PROCESS_EXIT_CODE) {
  process.exitCode = UNCONFIRMED_PROCESS_EXIT_CODE;
} else {
process.stdout.write(`SMOKE_LANE_TIMING:${JSON.stringify({ lane: scriptName, elapsed_ms: result.elapsedMs,
  timeout_ms: smokeTimeoutMs, timed_out: result.timedOut })}\n`);
if (result.timedOut) process.stderr.write(`${scriptName} timed out after ${result.timeoutMs} ms; its process tree was stopped.\n`);
const pruneArgs = [path.join(repositoryRoot, 'tests-node', 'prune-evidence.js'), '--apply'];
const pruneResult = await runEvidencePrune(run, process.execPath, pruneArgs, { timeoutMs: PRUNE_TIMEOUT_MS,
  label: 'Evidence pruning', cwd: repositoryRoot });
process.stdout.write(`EVIDENCE_PRUNE_TIMING:${JSON.stringify({ elapsed_ms: pruneResult.elapsedMs,
  timeout_ms: PRUNE_TIMEOUT_MS, timed_out: pruneResult.timedOut, exit_code: pruneResult.code })}\n`);
if (pruneResult.code !== 0) process.stderr.write(`Evidence pruning failed with exit code ${pruneResult.code}${pruneResult.timedOut ? ' (timeout)' : ''}.\n`);
if (result.signal) process.stderr.write(`Smoke child terminated by signal ${result.signal}.\n`);
if (pruneResult.code === UNCONFIRMED_PROCESS_EXIT_CODE) process.exitCode = UNCONFIRMED_PROCESS_EXIT_CODE;
process.exitCode = process.exitCode || (result.code !== 0 ? result.code : pruneResult.code);
}
