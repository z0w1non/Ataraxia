import { readConfigurationSection } from './configuration-fixture.js';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import process from 'node:process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isRunningProcess } from './support/process-running.js';
import { createTaskCommandApprovals, resolveAllowedCommand } from '../src/domain/command-policy.js';
import { createNodeProcessRunner } from '../src/platform/node-process-runner.js';
import { createNodeCommandRegexMatcher } from '../src/platform/node-command-regex-matcher.js';
import { hashUtf8Sha256 } from '../src/platform/node-sha256.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const settings = JSON.parse(await readConfigurationSection('agent_harness'));
const testCommandRegex = createNodeCommandRegexMatcher();
const rule = settings.allowed_commands.find((candidate) => candidate.id === 'git_status');
assert.ok(rule, 'the smoke requires the existing read-only git_status allowlist rule');
const task = await createTaskCommandApprovals({
  settings,
  task: { approved_command_ids: [], approved_command_policy_hashes: {} },
  commandIds: [rule.id],
  hashText: hashUtf8Sha256,
  saveTask: async () => {},
});
const command = await resolveAllowedCommand(settings, task, { command_id: rule.id, arguments: ['status', '--short'] }, testCommandRegex, hashUtf8Sha256);
const result = await createNodeProcessRunner().run(command, repositoryRoot);
assert.equal(result.exit_code, 0);
assert.equal(result.timed_out, false);
assert.equal(result.command_id, 'git_status');
const projectTestRule = settings.allowed_commands.find((candidate) => candidate.id === 'run_project_tests');
assert.ok(projectTestRule, 'the smoke requires a portable Node.js project test command');
const projectTestApprovals = await createTaskCommandApprovals({ settings,
  task: { approved_command_ids: [], approved_command_policy_hashes: {} }, commandIds: [projectTestRule.id], hashText: hashUtf8Sha256, saveTask: async () => {} });
const projectTestCommand = await resolveAllowedCommand(settings, projectTestApprovals, { command_id: projectTestRule.id,
  arguments: ['tests-node/run-test-and-prune.js'] }, testCommandRegex, hashUtf8Sha256);
const projectTestResult = await createNodeProcessRunner().run(projectTestCommand, repositoryRoot);
assert.equal(projectTestResult.exit_code, 0, projectTestResult.stderr);
assert.equal(projectTestResult.timed_out, false);
const projectTestSummaryLine = projectTestResult.stdout.split(/\r?\n/u)
  .find((line) => line.startsWith('NODE_SUITE_RESULT:'));
assert.ok(projectTestSummaryLine, 'the Node suite runner must emit its machine-readable result summary');
const projectTestSummary = JSON.parse(projectTestSummaryLine.slice('NODE_SUITE_RESULT:'.length));
assert.equal(projectTestSummary.exit_code, 0);
assert.equal(projectTestSummary.timed_out, false);
assert.equal(projectTestSummary.output_truncated, false);
assert.ok(Number.isSafeInteger(projectTestSummary.tests) && projectTestSummary.tests > 0);
assert.equal(projectTestSummary.fail, 0);

const descendantCode = 'setInterval(() => {}, 1000)';
const treeParentCode = `const { spawn } = require('node:child_process'); const child = spawn(process.execPath, ['-e', ${JSON.stringify(descendantCode)}], { stdio: 'ignore' }); console.log(process.pid + ':' + child.pid); setInterval(() => {}, 1000);`;
let treeChild;
let treeOutput = '';
const treeRunner = createNodeProcessRunner({ spawnProcess: (...args) => {
  treeChild = spawn(...args);
  treeChild.stdout.on('data', (chunk) => { treeOutput += chunk.toString('utf8'); });
  return treeChild;
} });
let treeResult;
let treeRunError;
try {
  treeResult = await treeRunner.run({ id: 'synthetic_process_tree', executable: process.execPath,
    arguments: ['-e', treeParentCode], timeout_seconds: 1 }, repositoryRoot);
} catch (error) {
  treeRunError = error;
}
const [rootPidText, descendantPidText] = treeOutput.trim().split(':');
const rootPid = Number(rootPidText || treeChild?.pid);
const descendantPid = Number(descendantPidText);
async function isAlive(pid) {
  return isRunningProcess(pid);
}
async function waitUntilDead(pid, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!await isAlive(pid)) return true;
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  return !await isAlive(pid);
}
function forceStopOwnedProcess(pid, rootProcessGroup = false) {
  if (!Number.isSafeInteger(pid) || pid < 1) return;
  if (process.platform === 'win32') {
    const systemRoot = process.env.SystemRoot || process.env.WINDIR;
    if (systemRoot) spawnSync(path.join(systemRoot, 'System32', 'taskkill.exe'), ['/PID', String(pid), '/T', '/F'], {
      shell: false, windowsHide: true, stdio: 'ignore',
    });
  } else {
    try { process.kill(rootProcessGroup ? -pid : pid, 'SIGKILL'); } catch { /* The synthetic process may have exited. */ }
  }
}
if (rootPid > 0 && await isAlive(rootPid)) forceStopOwnedProcess(rootPid, true);
if (descendantPid > 0 && await isAlive(descendantPid)) forceStopOwnedProcess(descendantPid);
const rootTerminated = await waitUntilDead(rootPid, 3000);
const descendantTerminated = descendantPid > 0 && await waitUntilDead(descendantPid, 3000);
if (treeRunError) throw treeRunError;
assert.equal(treeResult?.timed_out, true, 'synthetic parent must be stopped by the configured timeout');
assert.ok(Number.isSafeInteger(rootPid) && rootPid > 0, 'synthetic parent PID must be reported');
assert.ok(Number.isSafeInteger(descendantPid) && descendantPid > 0, 'synthetic descendant PID must be reported');
assert.equal(rootTerminated, true, 'synthetic parent process must be gone after timeout');
assert.equal(descendantTerminated, true, 'all descendants must be gone after timeout');
const evidence = {
  result: 'pass',
  generated_at: new Date().toISOString(),
  platform: process.platform,
  node: process.versions.node,
  command_id: result.command_id,
  shell: false,
  exit_code: result.exit_code,
  timed_out: result.timed_out,
  duration_ms: result.duration_ms,
  captured_output_characters: result.stdout.length,
  project_test_suite: {
    command_id: projectTestResult.command_id,
    exit_code: projectTestResult.exit_code,
    timed_out: projectTestResult.timed_out,
    duration_ms: projectTestResult.duration_ms,
    test_count: projectTestSummary.tests,
    pass_count: projectTestSummary.pass,
    failure_count: projectTestSummary.fail,
    skipped_count: projectTestSummary.skipped,
  },
  process_tree_timeout: {
    command_timed_out: treeResult.timed_out,
    root_pid: rootPid,
    descendant_pid: descendantPid,
    root_terminated: rootTerminated,
    descendant_terminated: descendantTerminated,
    platform_strategy: process.platform === 'win32' ? 'taskkill-tree' : 'detached-process-group',
  },
};
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');
await mkdir(evidenceDirectory, { recursive: true });
const evidencePath = path.join(evidenceDirectory, `command-runner-smoke-${new Date().toISOString().replaceAll(':', '-')}-${randomUUID().replaceAll('-', '')}.json`);
await writeFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
console.log(JSON.stringify({ ...evidence, evidence: evidencePath }));
