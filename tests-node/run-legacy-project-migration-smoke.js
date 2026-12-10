import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, realpath, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createProcessTreeTerminator } from '../src/platform/process-tree-termination.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const timeoutMs = 15_000;
const terminateProcessTree = createProcessTreeTerminator();
const ownerId = randomUUID().replaceAll('-', '');
const temporaryRoot = await mkdtemp(path.join(await realpath(os.tmpdir()), `ataraxia-project-migration-${ownerId}-`));
const ownerMarkerPath = path.join(temporaryRoot, '.ataraxia-test-owner');
const sourceRoot = path.join(temporaryRoot, 'legacy', 'projects');
const destinationRoot = path.join(temporaryRoot, 'electron-user-data', 'projects');
let child;

function run(executable, args) {
  return new Promise((resolve, reject) => {
    child = spawn(executable, args, { cwd: repositoryRoot, env: process.env, shell: false, windowsHide: true,
      detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let settled = false;
    let timedOut = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      callback(value);
    };
    const timer = setTimeout(async () => {
      timedOut = true;
      try {
        await terminateProcessTree(child);
        finish(resolve, { code: 124, signal: child.signalCode, stdout, stderr, timedOut: true });
      } catch (error) {
        finish(reject, new AggregateError([error], 'Legacy migration CLI timed out and its process tree did not stop.'));
      }
    }, timeoutMs);
    child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout = (stdout + chunk).slice(-1_048_576); });
    child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr = (stderr + chunk).slice(-65_536); });
    child.once('error', (error) => finish(reject, error));
    child.once('close', (code, signal) => {
      if (!timedOut) finish(resolve, { code: code ?? 1, signal, stdout, stderr, timedOut: false });
    });
  });
}

async function assertNoLinks(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    const info = await lstat(entryPath);
    assert.equal(info.isSymbolicLink(), false, `Test cleanup refuses linked entry: ${entryPath}`);
    if (info.isDirectory()) await assertNoLinks(entryPath);
  }
}

async function cleanup() {
  if (child && child.exitCode === null && child.signalCode === null) {
    throw new Error('Migration smoke cleanup refused while the CLI process may still be running.');
  }
  const actualRoot = await realpath(temporaryRoot);
  assert.equal(path.dirname(actualRoot).toLocaleLowerCase('en-US'),
    path.resolve(os.tmpdir()).toLocaleLowerCase('en-US'));
  assert.equal(await readFile(path.join(actualRoot, '.ataraxia-test-owner'), 'utf8'), ownerId);
  await assertNoLinks(actualRoot);
  await rm(actualRoot, { recursive: true, force: false });
}

try {
  await writeFile(ownerMarkerPath, ownerId, { encoding: 'utf8', flag: 'wx' });
  await mkdir(path.join(sourceRoot, 'Alpha', 'sessions', 'session-one'), { recursive: true });
  await mkdir(path.join(sourceRoot, 'AlreadyThere'), { recursive: true });
  await mkdir(path.join(sourceRoot, 'invalid project name'), { recursive: true });
  await mkdir(path.join(destinationRoot, 'AlreadyThere'), { recursive: true });
  const sourceBytes = '{"artifact_type":"project","extension":{"synthetic":true}}\n';
  await writeFile(path.join(sourceRoot, 'Alpha', 'project.json'), sourceBytes, { encoding: 'utf8', flag: 'wx' });
  await writeFile(path.join(sourceRoot, 'Alpha', 'sessions', 'session-one', 'conversation.json'), '{"entries":[]}\n', { encoding: 'utf8', flag: 'wx' });

  const result = await run(process.execPath, [path.join(repositoryRoot, 'scripts', 'plan-legacy-project-migration.js'),
    '--source-projects', sourceRoot, '--destination-projects', destinationRoot]);
  assert.equal(result.timedOut, false, `Legacy migration CLI timed out after ${timeoutMs} ms. ${result.stderr}`);
  assert.equal(result.signal, null, result.stderr);
  assert.equal(result.code, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.mode, 'dry-run');
  assert.equal(report.copyCandidateCount, 1);
  assert.equal(report.conflictCount, 1);
  assert.equal(report.excludedCount, 1);
  assert.deepEqual(report.projects.map(({ name, disposition, fileCount }) => ({ name, disposition, fileCount })), [
    { name: 'Alpha', disposition: 'copy_candidate', fileCount: 2 },
    { name: 'AlreadyThere', disposition: 'destination_conflict', fileCount: 0 },
  ]);
  assert.equal(report.projects[0].sha256.length, 64);
  assert.equal(await readFile(path.join(sourceRoot, 'Alpha', 'project.json'), 'utf8'), sourceBytes);
  assert.equal(await lstat(path.join(destinationRoot, 'Alpha')).then(() => true, () => false), false,
    'dry-run must not create or copy a destination project');
  const staleApply = await run(process.execPath, [path.join(repositoryRoot, 'scripts', 'plan-legacy-project-migration.js'),
    '--source-projects', sourceRoot, '--destination-projects', destinationRoot, '--apply', '--expected-plan-sha256', '0'.repeat(64)]);
  assert.equal(staleApply.code, 1, 'stale reviewed plan must be refused');
  assert.equal(await lstat(path.join(destinationRoot, 'Alpha')).then(() => true, () => false), false,
    'stale plan must not create a destination project');
  const applied = await run(process.execPath, [path.join(repositoryRoot, 'scripts', 'plan-legacy-project-migration.js'),
    '--source-projects', sourceRoot, '--destination-projects', destinationRoot,
    '--apply', '--expected-plan-sha256', report.planSha256]);
  assert.equal(applied.timedOut, false, `Legacy migration apply timed out after ${timeoutMs} ms. ${applied.stderr}`);
  assert.equal(applied.signal, null, applied.stderr);
  assert.equal(applied.code, 0, applied.stderr);
  const appliedReport = JSON.parse(applied.stdout);
  assert.equal(appliedReport.mode, 'applied');
  assert.deepEqual(appliedReport.copiedProjectNames, ['Alpha']);
  assert.equal(await readFile(path.join(destinationRoot, 'Alpha', 'project.json'), 'utf8'), sourceBytes);
  assert.equal(await readFile(path.join(destinationRoot, 'Alpha', 'sessions', 'session-one', 'conversation.json'), 'utf8'), '{"entries":[]}\n');
  await assert.rejects(lstat(path.join(destinationRoot, 'Alpha', '.ataraxia-migration-in-progress')), { code: 'ENOENT' });
  assert.equal(await readFile(path.join(sourceRoot, 'Alpha', 'project.json'), 'utf8'), sourceBytes);
  const deadOwnerProcess = await run(process.execPath, ['-e', 'process.stdout.write(String(process.pid))']);
  assert.equal(deadOwnerProcess.code, 0, deadOwnerProcess.stderr);
  const ownerToken = `${deadOwnerProcess.stdout}:${randomUUID()}`;
  const staleProjectPath = path.join(destinationRoot, 'InterruptedCopy');
  await mkdir(staleProjectPath, { recursive: false });
  await writeFile(path.join(staleProjectPath, '.ataraxia-migration-in-progress'), ownerToken, { flag: 'wx' });
  await writeFile(path.join(staleProjectPath, 'partial.json'), 'synthetic interrupted copy', { flag: 'wx' });
  const recovered = await run(process.execPath, [path.join(repositoryRoot, 'scripts', 'plan-legacy-project-migration.js'),
    '--destination-projects', destinationRoot, '--recover-incomplete', '--project-name', 'InterruptedCopy',
    '--expected-owner-token', ownerToken]);
  assert.equal(recovered.code, 0, recovered.stderr);
  assert.equal(JSON.parse(recovered.stdout).recovered, true);
  await assert.rejects(lstat(staleProjectPath), { code: 'ENOENT' });
  process.stdout.write(`${JSON.stringify({ result: 'pass', mode: report.mode,
    copyCandidateCount: report.copyCandidateCount, conflictCount: report.conflictCount,
    excludedCount: report.excludedCount, applyMode: appliedReport.mode, stalePlanRefused: true, staleCopyRecovered: true,
    sourcePreserved: appliedReport.sourcePreserved, destinationHashVerified: true, timeoutMs })}\n`);
} finally {
  await cleanup();
}
