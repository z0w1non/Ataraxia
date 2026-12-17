import { randomUUID } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { lstat, mkdir, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createSmokeChildRunner } from './smoke-child-runner.js';
import { buildElectronRuntimeSmokeArguments } from './electron-smoke-diagnostics.js';
import { grantWindowsAppContainerAccess } from '../src/platform/electron-windows-sandbox-access.js';

const require = createRequire(import.meta.url);
const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tempRoot = await realpath(tmpdir());
const owner = randomUUID().replaceAll('-', '');
const target = path.join(tempRoot, `ataraxia-electron-safe-storage-${owner}`);
const marker = path.join(target, '.ataraxia-test-owner');
const userData = path.join(target, 'user-data');
const credentialsDirectory = path.join(userData, 'credentials');
const evidenceRoot = path.join(repositoryRoot, 'tests-node', 'evidence');
const timeoutMs = 10_000;
const sandboxOverride = process.argv.includes('--diagnostic-no-sandbox');
const run = createSmokeChildRunner();
let child;
let childResult = null;
let storageResult = null;
let cleanup = false;
let failureCode = null;
let childFailureCode = null;
let retainedTempPath = null;
let stdout = '';
let stderr = '';

async function assertNoReparseEntries(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    const info = await lstat(entryPath);
    if (info.isSymbolicLink()) throw Object.assign(new Error('Owned smoke directory contains a linked entry.'), { code: 'CLEANUP_REPARSE_POINT' });
    if (info.isDirectory()) await assertNoReparseEntries(entryPath);
  }
}

function isProcessAlive(handle) {
  return Boolean(handle && handle.exitCode === null && handle.signalCode === null);
}

try {
  await mkdir(target, { recursive: false });
  await writeFile(marker, owner, { encoding: 'utf8', flag: 'wx' });
  await mkdir(userData, { recursive: false });
  if (process.platform === 'win32') {
    grantWindowsAppContainerAccess({ platform: process.platform, directory: target, rights: 'RX',
      run: (command, args) => spawnSync(command, args, { encoding: 'utf8', windowsHide: true }) });
    grantWindowsAppContainerAccess({ platform: process.platform, directory: userData, rights: 'M',
      run: (command, args) => spawnSync(command, args, { encoding: 'utf8', windowsHide: true }) });
  }
  const capabilityModuleUrl = pathToFileURL(path.join(repositoryRoot, 'src', 'platform', 'electron-safe-storage-capability.js')).href;
  const fileSystemModuleUrl = pathToFileURL(path.join(repositoryRoot, 'src', 'platform', 'node-file-system-adapter.js')).href;
  const vaultModuleUrl = pathToFileURL(path.join(repositoryRoot, 'src', 'platform', 'mcp-credential-vault.js')).href;
  await writeFile(path.join(target, 'package.json'), JSON.stringify({
    name: 'ataraxia-electron-safe-storage-smoke', version: '1.0.0', type: 'module', main: 'main.mjs',
  }), { encoding: 'utf8', flag: 'wx' });
  await writeFile(path.join(target, 'main.mjs'), `
import { app, safeStorage } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import { isOsBackedSafeStorageAvailable } from ${JSON.stringify(capabilityModuleUrl)};
import { createNodeFileSystemAdapter } from ${JSON.stringify(fileSystemModuleUrl)};
import { createMcpCredentialVault } from ${JSON.stringify(vaultModuleUrl)};
const userData = process.env.ATARAXIA_SAFE_STORAGE_SMOKE_USER_DATA;
if (typeof userData !== 'string' || !path.isAbsolute(userData)) app.exit(2);
app.setPath('userData', userData);
function backendName() {
  if (process.platform !== 'linux' || typeof safeStorage.getSelectedStorageBackend !== 'function') return 'not-applicable';
  try {
    const backend = safeStorage.getSelectedStorageBackend();
    return ['gnome_libsecret', 'kwallet5', 'kwallet6', 'basic_text', 'unknown'].includes(backend) ? backend : 'other';
  } catch { return 'unknown'; }
}
function emitAndExit(value, code = 0) {
  console.log('SAFE_STORAGE_SMOKE_RESULT:' + JSON.stringify(value));
  app.exit(code);
}
app.whenReady().then(async () => {
  const platform = process.platform;
  const backend = backendName();
  const encryptionAvailable = await isOsBackedSafeStorageAvailable({ safeStorage, platform });
  const fileSystem = createNodeFileSystemAdapter({ platform });
  const vault = createMcpCredentialVault({ safeStorage, fileSystem,
    credentialsDirectory: path.join(userData, 'credentials'), platform });
  const server = { id: 'storage-smoke', endpoint: 'https://mcp.example.test/mcp' };
  const syntheticCredential = 'MCP_SYNTHETIC_CREDENTIAL_FOR_STORAGE_SMOKE';
  if (!encryptionAvailable) {
    let refusalCode = null;
    try { await vault.set(server, syntheticCredential); }
    catch (error) { refusalCode = error?.code ?? 'UNKNOWN_ERROR'; }
    let directoryExists = true;
    try { await fs.lstat(path.join(userData, 'credentials')); }
    catch (error) { if (error?.code === 'ENOENT') directoryExists = false; else throw error; }
    if (platform !== 'linux' || refusalCode !== 'MCP_CREDENTIAL_ENCRYPTION_UNAVAILABLE' || directoryExists) {
      throw Object.assign(new Error('Unavailable OS credential backend did not fail closed.'), { code: 'SAFE_STORAGE_FAIL_CLOSED_FAILED' });
    }
    emitAndExit({ platform, backend, status: 'unsupported', encryptionAvailable,
      refusedBeforeWrite: true, credentialDirectoryCreated: false });
    return;
  }
  await vault.set(server, syntheticCredential);
  const filesBeforeDelete = await fs.readdir(path.join(userData, 'credentials'));
  if (filesBeforeDelete.length !== 1 || !filesBeforeDelete[0].endsWith('.json')) {
    throw Object.assign(new Error('Encrypted credential record was not written exactly once.'), { code: 'SAFE_STORAGE_RECORD_COUNT_INVALID' });
  }
  const envelope = await fs.readFile(path.join(userData, 'credentials', filesBeforeDelete[0]), 'utf8');
  const ciphertextIsOpaque = !envelope.includes(syntheticCredential);
  const roundTripMatches = await vault.get(server) === syntheticCredential;
  const deletionSucceeded = (await vault.delete(server)).deleted === true;
  const credentialAfterDelete = await vault.get(server);
  const filesAfterDelete = await fs.readdir(path.join(userData, 'credentials'));
  if (!ciphertextIsOpaque || !roundTripMatches || !deletionSucceeded || credentialAfterDelete !== null || filesAfterDelete.length !== 0) {
    throw Object.assign(new Error('OS-backed credential round-trip or deletion did not satisfy the vault contract.'), { code: 'SAFE_STORAGE_ROUND_TRIP_FAILED' });
  }
  emitAndExit({ platform, backend, status: 'encrypted', encryptionAvailable,
    ciphertextIsOpaque, roundTripMatches, deletionSucceeded, deletedReadReturnsNull: credentialAfterDelete === null,
    filesAfterDelete: filesAfterDelete.length });
}).catch((error) => {
  console.error(JSON.stringify({ event: 'safe-storage-smoke-failed', code: error?.code ?? 'SAFE_STORAGE_SMOKE_FAILED' }));
  app.exit(1);
});
`, { encoding: 'utf8', flag: 'wx' });

  childResult = await run(require('electron'), buildElectronRuntimeSmokeArguments(target,
    { noSandbox: sandboxOverride, disableGpu: true }), {
    timeoutMs,
    label: 'Electron OS-backed credential storage',
    cwd: target,
    env: { ...process.env, ATARAXIA_SAFE_STORAGE_SMOKE_USER_DATA: userData },
    stdio: 'pipe',
    onSpawn: (handle) => {
      child = handle;
      handle.stdout.setEncoding('utf8');
      handle.stderr.setEncoding('utf8');
      handle.stdout.on('data', (chunk) => { if (stdout.length < 32_768) stdout += chunk.slice(0, 32_768 - stdout.length); });
      handle.stderr.on('data', (chunk) => { if (stderr.length < 8_192) stderr += chunk.slice(0, 8_192 - stderr.length); });
    },
  });
  if (childResult.timedOut) failureCode = 'ELECTRON_TIMEOUT';
  const childFailureLine = stderr.split(/\r?\n/u).find((line) => line.includes('"event":"safe-storage-smoke-failed"'));
  if (childFailureLine) {
    try {
      const parsedFailure = JSON.parse(childFailureLine);
      if (typeof parsedFailure.code === 'string' && /^[A-Z0-9_]{1,80}$/u.test(parsedFailure.code)) childFailureCode = parsedFailure.code;
    } catch { childFailureCode = 'CHILD_FAILURE_CODE_INVALID'; }
  }
  if (!childResult.timedOut && childResult.code !== 0) failureCode = childFailureCode ? `CHILD_${childFailureCode}` : `ELECTRON_EXIT_${childResult.code}`;
  const combinedOutput = `${stdout}\n${stderr}`;
  const resultLine = combinedOutput.split(/\r?\n/u).find((line) => line.startsWith('SAFE_STORAGE_SMOKE_RESULT:'));
  if (resultLine) {
    try { storageResult = JSON.parse(resultLine.slice('SAFE_STORAGE_SMOKE_RESULT:'.length)); }
    catch { failureCode ??= 'RESULT_JSON_INVALID'; }
  }
  if (!storageResult) failureCode ??= 'RESULT_MISSING';
  if (combinedOutput.includes('MCP_SYNTHETIC_CREDENTIAL_FOR_STORAGE_SMOKE')) failureCode ??= 'CREDENTIAL_LEAKED_TO_OUTPUT';
  if (process.platform !== 'linux' && storageResult?.status !== 'encrypted') failureCode ??= 'OS_BACKEND_UNAVAILABLE';
  if (process.platform === 'linux' && !['encrypted', 'unsupported'].includes(storageResult?.status)) failureCode ??= 'LINUX_BACKEND_STATE_INVALID';
} catch (error) {
  failureCode = error?.code ?? 'SMOKE_SETUP_FAILED';
} finally {
  try {
    if (isProcessAlive(child)) {
      const terminate = (await import('../src/platform/process-tree-termination.js')).createProcessTreeTerminator();
      await terminate(child);
    }
    const actualTempRoot = await realpath(tmpdir());
    const actualTarget = await realpath(target);
    const relative = path.relative(actualTempRoot, actualTarget);
    const markerContents = await readFile(marker, 'utf8');
    const rootInfo = await lstat(actualTarget);
    if (actualTempRoot !== tempRoot || path.dirname(actualTarget) !== tempRoot || relative !== path.basename(target)
        || markerContents !== owner || !rootInfo.isDirectory() || rootInfo.isSymbolicLink() || isProcessAlive(child)) {
      throw Object.assign(new Error('Credential smoke cleanup ownership or child exit check failed.'), { code: 'CLEANUP_OWNERSHIP_FAILED' });
    }
    await assertNoReparseEntries(actualTarget);
    await rm(actualTarget, { recursive: true, force: false });
    cleanup = true;
  } catch (error) {
    failureCode ??= error?.code ?? 'CLEANUP_FAILED';
    try { await lstat(target); retainedTempPath = target; } catch (statError) { if (statError?.code !== 'ENOENT') retainedTempPath = target; }
  }
}

try {
  await mkdir(evidenceRoot, { recursive: true });
  const evidencePath = path.join(evidenceRoot, `electron-safe-storage-smoke-${new Date().toISOString().replaceAll(':', '-')}-${owner}.json`);
  await writeFile(evidencePath, `${JSON.stringify({ generatedAt: new Date().toISOString(), platform: process.platform,
    node: process.versions.node, electron: require('electron/package.json').version, timeoutMs,
    result: storageResult, cleanup, failureCode, childFailureCode, retainedTempPath, childExitCode: childResult?.code ?? null,
    childTimedOut: childResult?.timedOut ?? false }, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
  console.log(`Evidence: ${evidencePath}`);
} catch (error) {
  failureCode ??= error?.code ?? 'EVIDENCE_WRITE_FAILED';
}

console.log(`Electron safeStorage smoke: ${JSON.stringify({ passed: !failureCode && cleanup,
  platform: process.platform, electron: require('electron/package.json').version,
  status: storageResult?.status ?? null, backend: storageResult?.backend ?? null,
  ciphertextIsOpaque: storageResult?.ciphertextIsOpaque ?? null,
  roundTripMatches: storageResult?.roundTripMatches ?? null,
  refusedBeforeWrite: storageResult?.refusedBeforeWrite ?? null,
  cleanup, failureCode, childFailureCode, retainedTempPath })}`);
if (failureCode || !cleanup) process.exitCode = 1;
