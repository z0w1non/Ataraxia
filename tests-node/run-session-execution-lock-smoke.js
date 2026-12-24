import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { lstat, mkdir, readFile, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { createSmokeChildRunner } from './smoke-child-runner.js';
import { createNodeSessionExecutionLock } from '../src/platform/node-session-execution-lock.js';
import { createNodeProjectMutationLock } from '../src/platform/node-project-mutation-lock.js';
import { createNodePathAdapter } from '../src/platform/node-path-adapter.js';
import { createProjectStore } from '../src/application/project-store.js';
import { createNodeFileSystemAdapter } from '../src/platform/node-file-system-adapter.js';
import { createSessionSnapshotManagementApplication } from '../src/application/session-snapshot-management.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workerPath = path.join(repositoryRoot, 'tests-node', 'session-execution-lock-worker.js');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');
const ownerId = randomUUID().replaceAll('-', '');
const temporaryRoot = await realpath(os.tmpdir());
const ownedRoot = path.join(temporaryRoot, `ataraxia-session-lock-${ownerId}`);
const ownerMarkerPath = path.join(ownedRoot, '.ataraxia-session-lock-owner');
const evidencePath = path.join(evidenceDirectory,
  `session-execution-lock-${new Date().toISOString().replaceAll(':', '-')}-${ownerId}.json`);
const sessionPath = path.join(ownedRoot, 'projects', 'Research', 'sessions', 'session-a');
const lockPath = path.join(sessionPath, '.ataraxia-run.lock');
const runChild = createSmokeChildRunner({ spawnProcess: spawn });
const activeChildren = new Set();
let heldChild;
let cleanupComplete = false;
let elapsedMs = 0;
let staleRecoveryWaitMs = 0;
let staleRecoveryObservedWaitMs = 0;
let staleRecoveryObservedAgeMs = 0;
let evidence;
const startedAt = performance.now();

function capture(child, output) {
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (chunk) => { output.stdout += chunk; });
  child.stderr.on('data', (chunk) => { output.stderr += chunk; });
}

async function assertNoReparseEntries(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    const info = await lstat(target);
    if (info.isSymbolicLink()) throw new Error('Session lock smoke cleanup refused a reparse entry.');
    if (info.isDirectory()) await assertNoReparseEntries(target);
  }
}

function isContained(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

async function runWorker(mode, label, lockTiming = undefined) {
  const output = { stdout: '', stderr: '' };
  const timingArguments = lockTiming ? [String(lockTiming.stale), String(lockTiming.update)] : [];
  const result = await runChild(process.execPath, [workerPath, mode, sessionPath, ...timingArguments], {
    cwd: repositoryRoot, timeoutMs: 3_000, label, stdio: ['ignore', 'pipe', 'pipe'],
    onSpawn(child) {
      activeChildren.add(child);
      child.once('close', () => activeChildren.delete(child));
      capture(child, output);
    },
  });
  assert.equal(result.timedOut, false, `${label} exceeded its measured deadline.`);
  return { ...result, ...output };
}

let failure;
try {
  await mkdir(ownedRoot, { recursive: false });
  await writeFile(ownerMarkerPath, `${ownerId}\n`, { encoding: 'utf8', flag: 'wx' });
  await mkdir(sessionPath, { recursive: true });
  await mkdir(evidenceDirectory, { recursive: true });

  let acquiredResolve;
  const acquired = new Promise((resolve) => { acquiredResolve = resolve; });
  const holderOutput = { stdout: '', stderr: '' };
  const holderRun = runChild(process.execPath, [workerPath, 'hold', sessionPath], {
    cwd: repositoryRoot, timeoutMs: 5_000, label: 'Session lock holder', stdio: ['pipe', 'pipe', 'pipe'],
    onSpawn(child) {
      heldChild = child;
      activeChildren.add(child);
      child.once('close', () => activeChildren.delete(child));
      capture(child, holderOutput);
      child.stdout.on('data', (chunk) => {
        if (holderOutput.stdout.includes('LOCK_ACQUIRED\n')) acquiredResolve();
      });
    },
  });
  let acquiredTimer;
  try {
    await Promise.race([acquired, new Promise((_, reject) => {
      acquiredTimer = setTimeout(() => reject(new Error('Session lock holder did not report acquisition before the deadline.')), 3_000);
    })]);
  } finally { clearTimeout(acquiredTimer); }
  assert.equal(await lstat(lockPath).then((info) => info.isDirectory() && !info.isSymbolicLink(), () => false), true,
    'the cross-process lock must be represented under the Session path');
  const paths = createNodePathAdapter();
  const projectsRoot = path.join(ownedRoot, 'projects');
  const projectStore = createProjectStore({ root: projectsRoot, paths, fileSystem: createNodeFileSystemAdapter(),
    acquireProjectMutationLock: createNodeProjectMutationLock({ root: projectsRoot, pathApi: path }) });
  await assert.rejects(projectStore.deleteProject('Research'), { code: 'PROJECT_BUSY' });
  await assert.rejects(projectStore.renameProject('Research', 'Renamed'), { code: 'PROJECT_BUSY' });

  let snapshotWrites = 0;
  const snapshotManagement = createSessionSnapshotManagementApplication({
    resolveSessionPath: () => sessionPath,
    acquireSessionExecutionLock: createNodeSessionExecutionLock({ pathApi: path, resolveSessionPath: () => sessionPath }),
    snapshotStore: {
      async listCheckpoints() { return []; },
      async saveTurnSnapshot() {
        assert.equal((await lstat(lockPath)).isDirectory(), true);
        snapshotWrites++;
        return { manifest_name: 'synthetic' };
      },
      async restoreTurnSnapshot() {}, async deleteCheckpoint() {}, async getStorageUsage() {}, async cleanupOrphanBlobs() {},
    },
  });
  const snapshotInput = { projectName: 'Research', sessionId: 'session-a', checkpointName: 'Before' };
  await assert.rejects(snapshotManagement.create(snapshotInput), { code: 'SESSION_BUSY' });
  assert.equal(snapshotWrites, 0);

  const contender = await runWorker('try', 'Session lock contender');
  assert.equal(contender.code, 23);
  assert.equal(contender.stdout.trim(), 'LOCK_BUSY');
  assert.equal(contender.stderr, '');

  heldChild.stdin.end('release\n');
  const holder = await holderRun;
  assert.equal(holder.code, 0);
  assert.match(holderOutput.stdout, /LOCK_ACQUIRED\nLOCK_RELEASED\n/u);
  const lockAbsentAfterRelease = await lstat(lockPath).then(() => false, (error) => error?.code === 'ENOENT');
  assert.equal(lockAbsentAfterRelease, true);

  const reacquired = await runWorker('try', 'Session lock reacquisition');
  assert.equal(reacquired.code, 0);
  assert.equal(reacquired.stdout.trim(), 'LOCK_ACQUIRED_AND_RELEASED');
  assert.equal(await lstat(lockPath).then(() => false, (error) => error?.code === 'ENOENT'), true);
  await snapshotManagement.create(snapshotInput);
  assert.equal(snapshotWrites, 1);
  assert.equal(await lstat(lockPath).then(() => false, (error) => error?.code === 'ENOENT'), true);

  const staleLease = { stale: 2_000, update: 1_000 };
  const abandonedOutput = { stdout: '', stderr: '' };
  let abandonedAcquiredResolve;
  const abandonedAcquired = new Promise((resolve) => { abandonedAcquiredResolve = resolve; });
  const abandonedHolderRun = runChild(process.execPath,
    [workerPath, 'hold', sessionPath, String(staleLease.stale), String(staleLease.update)], {
      cwd: repositoryRoot, timeoutMs: 5_000, label: 'Abandoned Session lock holder', stdio: ['pipe', 'pipe', 'pipe'],
      expectedTerminationSignal: 'SIGKILL',
      onSpawn(child) {
        heldChild = child;
        activeChildren.add(child);
        child.once('close', () => activeChildren.delete(child));
        capture(child, abandonedOutput);
        child.stdout.on('data', (chunk) => {
          if (abandonedOutput.stdout.includes('LOCK_ACQUIRED\n')) abandonedAcquiredResolve();
        });
      },
    });
  let abandonedTimer;
  try {
    await Promise.race([abandonedAcquired, new Promise((_, reject) => {
      abandonedTimer = setTimeout(() => reject(new Error('Abandoned Session lock holder did not acquire before the deadline.')), 3_000);
    })]);
  } finally { clearTimeout(abandonedTimer); }
  assert.equal(heldChild.kill('SIGKILL'), true, 'the test must terminate the lock owner without running release');
  const abandonedHolder = await abandonedHolderRun;
  heldChild = undefined;
  assert.equal(abandonedHolder.timedOut, false);
  assert.equal(abandonedHolder.signal, 'SIGKILL', 'the abandoned owner must exit by the requested signal');
  assert.equal(await lstat(lockPath).then((info) => info.isDirectory() && !info.isSymbolicLink(), () => false), true,
    'abnormal owner termination must leave a stale lock to recover');
  const abandonedLockInfo = await stat(lockPath);
  staleRecoveryWaitMs = Math.max(0, Math.ceil(abandonedLockInfo.mtimeMs + staleLease.stale + 250 - Date.now()));
  const recoveryWaitStarted = performance.now();
  await new Promise((resolve) => setTimeout(resolve, staleRecoveryWaitMs));
  staleRecoveryObservedWaitMs = Math.round(performance.now() - recoveryWaitStarted);
  const expiredLockInfo = await stat(lockPath);
  assert.equal(expiredLockInfo.mtimeMs, abandonedLockInfo.mtimeMs, 'the abandoned lock must remain unchanged');
  staleRecoveryObservedAgeMs = Math.floor(Date.now() - expiredLockInfo.mtimeMs);
  assert.ok(staleRecoveryObservedAgeMs >= staleLease.stale, 'the lock lease must actually expire before recovery');
  const staleReacquired = await runWorker('try', 'stale Session lock recovery', staleLease);
  assert.equal(staleReacquired.code, 0);
  assert.equal(staleReacquired.stdout.trim(), 'LOCK_ACQUIRED_AND_RELEASED');
  assert.equal(await lstat(lockPath).then(() => false, (error) => error?.code === 'ENOENT'), true);
  assert.equal(activeChildren.size, 0);

  const releaseGate = await createNodeProjectMutationLock({ root: projectsRoot, pathApi: path })();
  let sessionStartedResolve;
  const sessionStarted = new Promise((resolve) => { sessionStartedResolve = resolve; });
  const sessionOutput = { stdout: '', stderr: '' };
  const sessionWorker = runChild(process.execPath, [workerPath, 'project-session-lock', sessionPath, projectsRoot], {
    cwd: repositoryRoot, timeoutMs: 8_000, label: 'Project-gated Session contender', stdio: ['ignore', 'pipe', 'pipe'],
    onSpawn(child) {
      activeChildren.add(child);
      child.once('close', () => activeChildren.delete(child));
      capture(child, sessionOutput);
      child.stdout.on('data', () => {
        if (sessionOutput.stdout.includes('PROJECT_LOCK_CONTENDED\n')) sessionStartedResolve();
      });
    },
  });
  let sessionTimer;
  let sessionResult;
  try {
    await Promise.race([sessionStarted, new Promise((_, reject) => {
      sessionTimer = setTimeout(() => reject(new Error('Project-gated Session contention was not observed.')), 4_000);
    })]);
    assert.equal(await lstat(lockPath).then(() => true, (error) => error?.code !== 'ENOENT'), false);
    assert.equal(sessionOutput.stdout.includes('PROJECT_SESSION_COMPLETED'), false);
  } finally {
    clearTimeout(sessionTimer);
    try { await releaseGate(); }
    finally { sessionResult = await sessionWorker; }
  }
  assert.equal(sessionResult.timedOut, false);
  assert.equal(sessionResult.code, 0, sessionOutput.stderr);
  assert.ok(sessionOutput.stdout.includes('PROJECT_SESSION_COMPLETED'));

  const deletionSession = path.join(path.dirname(sessionPath), 'session-delete');
  await mkdir(deletionSession);
  await writeFile(path.join(deletionSession, 'session.json'), '{"synthetic":true}\n', { flag: 'wx' });
  const acquireDeletionLock = createNodeSessionExecutionLock({ pathApi: path, resolveSessionPath: () => deletionSession });
  const releaseDeletionLock = await acquireDeletionLock({ projectName: 'Research', sessionId: 'session-delete' });
  try {
    await createNodeFileSystemAdapter().removeSessionDirectory(path.dirname(deletionSession), deletionSession,
      { sessionExecutionLockHeld: true });
  } finally { await releaseDeletionLock(); }
  assert.equal(await lstat(deletionSession).then(() => false, (error) => error?.code === 'ENOENT'), true);
  assert.deepEqual((await readdir(path.dirname(deletionSession))).filter((name) => name.startsWith('.session-delete.deleting-')), []);

  const projectRoot = path.join(ownedRoot, 'projects');
  const projectSettingsPath = path.join(projectRoot, 'Research', 'project.json');
  await writeFile(projectSettingsPath, JSON.stringify({ common_prompt: 'before' }), { flag: 'wx' });
  const releaseProjectLock = await createNodeProjectMutationLock({ root: projectRoot, pathApi: path })();
  let projectStartedResolve;
  const projectStarted = new Promise((resolve) => { projectStartedResolve = resolve; });
  const projectOutput = { stdout: '', stderr: '' };
  const projectWorker = runChild(process.execPath, [workerPath, 'project-write', projectRoot], {
    cwd: repositoryRoot, timeoutMs: 8_000, label: 'Project mutation contender', stdio: ['ignore', 'pipe', 'pipe'],
    onSpawn(child) {
      activeChildren.add(child);
      child.once('close', () => activeChildren.delete(child));
      capture(child, projectOutput);
      child.stdout.on('data', () => {
        if (projectOutput.stdout.includes('PROJECT_LOCK_CONTENDED\n')) projectStartedResolve();
      });
    },
  });
  let projectTimer;
  let projectResult;
  try {
    await Promise.race([projectStarted, new Promise((_, reject) => {
      projectTimer = setTimeout(() => reject(new Error('Project contention was not observed.')), 4_000);
    })]);
    assert.equal(projectOutput.stdout.includes('PROJECT_WRITE_COMPLETED'), false);
    await writeFile(projectSettingsPath, JSON.stringify({ common_prompt: 'updated while locked' }));
  } finally {
    clearTimeout(projectTimer);
    try { await releaseProjectLock(); }
    finally { projectResult = await projectWorker; }
  }
  assert.equal(projectResult.timedOut, false);
  assert.equal(projectResult.code, 0, projectOutput.stderr);
  assert.ok(projectOutput.stdout.includes('PROJECT_WRITE_COMPLETED'));
  const projectSettings = JSON.parse(await readFile(projectSettingsPath, 'utf8'));
  assert.equal(projectSettings.common_prompt, 'updated while locked');
  assert.deepEqual(projectSettings.quick_requests, []);

  elapsedMs = Math.max(0, Math.round(performance.now() - startedAt));
  evidence = { schema_version: 1, kind: 'session-execution-lock-smoke', owner_id: ownerId,
    platform: process.platform, node_version: process.versions.node, holder_acquired: true,
    concurrent_contender_rejected: true, explicit_release_removed_lock: true,
    subsequent_process_reacquired: true, abnormal_exit_left_stale_lock: true,
    snapshot_rejected_while_locked: true, snapshot_used_lock_after_release: true,
    locked_session_retired_and_removed: true,
    project_mutation_waited_for_other_process: true, project_mutation_preserved_existing_settings: true,
    project_delete_and_rename_rejected_while_session_locked: true, session_acquisition_waited_for_project_mutation: true,
    stale_lock_recovered_after_lease: true, stale_recovery_test_lease_ms: staleLease.stale,
    stale_recovery_wait_ms: staleRecoveryWaitMs, stale_recovery_observed_wait_ms: staleRecoveryObservedWaitMs,
    stale_recovery_observed_age_ms: staleRecoveryObservedAgeMs };
} catch (error) {
  failure = error;
  evidence = { schema_version: 1, kind: 'session-execution-lock-smoke', owner_id: ownerId,
    platform: process.platform, error_code: error?.code ?? 'SESSION_LOCK_SMOKE_FAILED' };
} finally {
  if (heldChild && activeChildren.has(heldChild) && heldChild.exitCode === null && heldChild.signalCode === null) {
    heldChild.stdin.end('release\n');
    await new Promise((resolve) => heldChild.once('close', resolve));
  }
  if (activeChildren.size !== 0) failure ??= new Error('Session lock smoke child processes did not exit.');
  if (await lstat(ownedRoot).then((info) => info.isDirectory() && !info.isSymbolicLink(), () => false)) {
    const marker = await readFile(ownerMarkerPath, 'utf8').catch(() => '');
    const resolvedRoot = await realpath(ownedRoot).catch(() => '');
    const resolvedTemp = await realpath(temporaryRoot).catch(() => '');
    if (marker !== `${ownerId}\n` || resolvedRoot !== ownedRoot || resolvedTemp !== temporaryRoot
        || !isContained(temporaryRoot, resolvedRoot)) {
      failure ??= new Error('Session lock smoke refused to remove an unowned or out-of-root temporary directory.');
    } else {
      try {
        await assertNoReparseEntries(ownedRoot);
        await rm(ownedRoot, { recursive: true, force: false });
        cleanupComplete = true;
      } catch (error) { failure ??= error; }
    }
  }
  if (!cleanupComplete) failure ??= new Error(`Session lock smoke temporary directory remains: ${ownedRoot}`);
  elapsedMs = Math.max(0, Math.round(performance.now() - startedAt));
  if (failure) {
    evidence = { schema_version: 1, kind: 'session-execution-lock-smoke',
      owner_id: ownerId, platform: process.platform, child_processes_exited: activeChildren.size === 0,
      cleanup_complete: cleanupComplete, error_code: failure.code ?? 'SESSION_LOCK_SMOKE_FAILED',
      elapsed_ms: elapsedMs, ...(cleanupComplete ? {} : { residual_work_path: ownedRoot }) };
  }
  if (evidence) {
    Object.assign(evidence, { child_processes_exited: activeChildren.size === 0,
      cleanup_complete: cleanupComplete, elapsed_ms: elapsedMs });
    await writeFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' }).catch((error) => {
      failure ??= error;
    });
    if (!failure) process.stdout.write(`SESSION_EXECUTION_LOCK_SMOKE_RESULT:${JSON.stringify(evidence)}\n`);
  }
}

if (failure) throw failure;
