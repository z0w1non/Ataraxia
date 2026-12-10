import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { listPackage } from '@electron/asar';
import { lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getElectronPackagedAsarPath } from '../src/platform/electron-packaging.js';
import { createProcessTreeTerminator } from '../src/platform/process-tree-termination.js';
import { summarizeGuiSmokeFailure } from './electron-smoke-diagnostics.js';
import { summarizePackagedGuiSmokeOutput } from './electron/packaged-gui-smoke-summary.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distributionRoot = path.resolve(repositoryRoot, 'dist');
const ownerId = randomUUID().replaceAll('-', '');
const packageOutputDirectory = path.join(distributionRoot, `.packaged-smoke-${ownerId}`);
const ownerMarkerPath = path.join(packageOutputDirectory, '.ataraxia-package-smoke-owner');
const PACKAGING_TIMEOUT_MS = 240_000;
const PACKAGED_GUI_TIMEOUT_MS = 180_000;
const terminateProcessTree = createProcessTreeTerminator();
let packageProcessEnded = false;
let guiProcessEnded = false;
let guiProcessStarted = false;
let failure;

function run(executable, args, env, { captureOutput = false, timeoutMs, label } = {}) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || typeof label !== 'string' || !label) {
    throw new TypeError('Packaged smoke commands require a finite timeout and diagnostic label.');
  }
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { cwd: repositoryRoot, env, shell: false,
      detached: process.platform !== 'win32', windowsHide: false,
      stdio: captureOutput ? ['ignore', 'pipe', 'pipe'] : 'inherit' });
    let stdout = '';
    let stderr = '';
    let settled = false;
    let timedOut = false;
    const finish = (callback, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      callback(result);
    };
    const timer = setTimeout(async () => {
      timedOut = true;
      try {
        await terminateProcessTree(child);
        finish(resolve, { code: 124, signal: child.signalCode, stdout, stderr, timedOut: true,
          timeoutMs, label });
      } catch (error) {
        finish(reject, new AggregateError([error], `${label} timed out after ${timeoutMs} ms and process termination was not confirmed.`));
      }
    }, timeoutMs);
    if (captureOutput) {
      child.stdout.setEncoding('utf8').on('data', (chunk) => {
        stdout = (stdout + chunk).slice(-8 * 1024 * 1024);
      });
      child.stderr.setEncoding('utf8').on('data', (chunk) => {
        stderr = (stderr + chunk).slice(-256 * 1024);
      });
    }
    child.once('error', (error) => finish(reject, error));
    child.once('close', (code, signal) => {
      if (!timedOut) finish(resolve, { code: code ?? 1, signal, stdout, stderr, timedOut: false, label });
    });
  });
}

async function assertNoReparseEntries(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    const info = await lstat(entryPath);
    if (info.isSymbolicLink()) throw new Error(`Packaged smoke cleanup refused a reparse entry: ${entryPath}`);
    if (info.isDirectory()) await assertNoReparseEntries(entryPath);
  }
}

async function cleanupOwnedPackage() {
  const distributionInfo = await lstat(distributionRoot);
  if (!distributionInfo.isDirectory() || distributionInfo.isSymbolicLink()) {
    throw new Error('Packaged smoke cleanup refused a redirected dist directory.');
  }
  const actualPath = await realpath(packageOutputDirectory);
  const actualRoot = await realpath(distributionRoot);
  const relative = path.relative(actualRoot, actualPath);
  const info = await lstat(actualPath);
  if (!info.isDirectory() || info.isSymbolicLink() || path.isAbsolute(relative)
      || relative === '..' || relative.startsWith(`..${path.sep}`)
      || await readFile(ownerMarkerPath, 'utf8') !== ownerId) {
    throw new Error('Packaged smoke cleanup could not prove ownership and path containment.');
  }
  await assertNoReparseEntries(actualPath);
  if (!packageProcessEnded || (guiProcessStarted && !guiProcessEnded)) {
    throw new Error('Packaged smoke cleanup refused while a child process may still be running.');
  }
  await rm(actualPath, { recursive: true, force: false });
}

try {
  await mkdir(distributionRoot, { recursive: true });
  const distributionInfo = await lstat(distributionRoot);
  if (!distributionInfo.isDirectory() || distributionInfo.isSymbolicLink()
      || await realpath(distributionRoot) !== path.resolve(distributionRoot)) {
    throw new Error('Packaged smoke requires a real dist directory inside the repository.');
  }
  await mkdir(packageOutputDirectory, { recursive: false });
  await writeFile(ownerMarkerPath, ownerId, { encoding: 'utf8', flag: 'wx' });
  const packageResult = await run(process.execPath, [path.join(repositoryRoot, 'scripts', 'package-electron.js')], {
    ...process.env, ATARAXIA_PACKAGE_OUTPUT_DIRECTORY: packageOutputDirectory,
    ATARAXIA_PACKAGE_OWNER_ID: ownerId,
    ATARAXIA_PACKAGED_SMOKE: '1',
  }, { timeoutMs: PACKAGING_TIMEOUT_MS, label: 'Electron packaging' });
  packageProcessEnded = true;
  if (packageResult.timedOut) throw new Error(`Electron packaging timed out after ${packageResult.timeoutMs} ms.`);
  if (packageResult.signal || packageResult.code !== 0) throw new Error(`Electron packaging failed (exit=${packageResult.code}, signal=${packageResult.signal ?? 'none'}).`);

  const bundleDirectory = path.join(packageOutputDirectory, `Ataraxia-${process.platform}-${process.arch}`);
  const executablePath = process.platform === 'darwin'
    ? path.join(bundleDirectory, 'Ataraxia.app', 'Contents', 'MacOS', 'Ataraxia')
    : path.join(bundleDirectory, process.platform === 'win32' ? 'Ataraxia.exe' : 'Ataraxia');
  const executableInfo = await lstat(executablePath);
  if (!executableInfo.isFile() || executableInfo.isSymbolicLink()) throw new TypeError('Packaged application executable must be a regular file.');
  const archivePath = getElectronPackagedAsarPath(bundleDirectory, process.platform);
  await lstat(archivePath);
  const archiveEntries = listPackage(archivePath, { isPack: false })
    .map((entry) => entry.replaceAll('\\', '/').replace(/^\/+/, ''));
  const forbiddenRoots = ['.agents', '.codex', '.github', '.git', 'launcher', 'models', 'projects', 'runtime',
    'scripts', 'tests', 'tests-node', 'tools', 'AGENTS.md', '.gitattributes'];
  for (const root of forbiddenRoots) {
    assert.equal(archiveEntries.some((entry) => entry === root || entry.startsWith(`${root}/`)), false,
      `Packaged ASAR must omit ${root}.`);
  }
  assert.equal(archiveEntries.some((entry) => entry.startsWith('node_modules/.bin/')), false,
    'Packaged ASAR must omit development command shims.');
  assert.ok(archiveEntries.includes('docs/THIRD_PARTY_NOTICES.md'), 'Packaged ASAR must include third-party notices.');
  assert.ok(archiveEntries.includes('licenses/electron-asar-4.3.4-LICENSE.txt'));
  assert.ok(archiveEntries.includes('licenses/electron-packager-20.3.1-LICENSE.txt'));
  assert.ok(archiveEntries.includes('licenses/pdfjs-dist-6.5.438-LICENSE.txt'));
  assert.ok(archiveEntries.includes('src/platform/diagnostic-bundle.js'));
  assert.ok(archiveEntries.includes('src/electron/diagnostics-mode.js'));
  assert.ok(archiveEntries.includes('src/electron/workflow-diagnosis-mode.js'));
  assert.ok(archiveEntries.includes('src/domain/workflow-diagnosis.js'));
  assert.ok(archiveEntries.includes('src/electron/bootstrap.js'));

  guiProcessStarted = true;
  const guiResult = await run(process.execPath, [path.join(repositoryRoot, 'tests-node', 'run-electron-gui-smoke.js')], {
    ...process.env,
    ATARAXIA_PACKAGED_APP_PATH: executablePath,
    ATARAXIA_PACKAGED_SMOKE: '1',
    ATARAXIA_GUI_SMOKE_TRACE: '1',
  }, { captureOutput: true, timeoutMs: PACKAGED_GUI_TIMEOUT_MS, label: 'Packaged Electron GUI smoke' });
  guiProcessEnded = true;
  if (guiResult.timedOut) throw new Error(`Packaged Electron GUI smoke timed out after ${guiResult.timeoutMs} ms.`);
  if (guiResult.signal || guiResult.code !== 0) {
    const failedChecks = summarizeGuiSmokeFailure(guiResult.stderr);
    if (failedChecks) process.stderr.write(`${failedChecks}\n`);
    throw new Error(`Packaged Electron GUI smoke failed (exit=${guiResult.code}, signal=${guiResult.signal ?? 'none'}).`);
  }
  const packagedGuiEvidence = summarizePackagedGuiSmokeOutput(guiResult.stdout);
  const packagedGuiSummary = {
    checkCount: packagedGuiEvidence.checkCount,
    startupFailureLogged: packagedGuiEvidence.startupFailureLogged,
    startupFailureExitCode: packagedGuiEvidence.startupFailureExitCode,
    accessibility: {
      dialogs: { expected: packagedGuiEvidence.accessibility.dialogs.expectedCount,
        observed: packagedGuiEvidence.accessibility.dialogs.observedCount,
        unnamed: packagedGuiEvidence.accessibility.dialogs.samples.reduce((count, item) => count + item.unnamedDialogCount, 0),
        unnamedControls: packagedGuiEvidence.accessibility.dialogs.samples.reduce((count, item) => count + item.unnamedInteractiveCount, 0) },
      confirmations: { expected: packagedGuiEvidence.accessibility.confirmations.expectedCount,
        observed: packagedGuiEvidence.accessibility.confirmations.observedCount,
        initialFocusIsCancel: packagedGuiEvidence.accessibility.confirmations.samples.every((item) => item.initialFocusIsCancel),
        escapeCloses: packagedGuiEvidence.accessibility.confirmations.samples.every((item) => item.escapeCloses) },
    },
    englishLocalePassed: packagedGuiEvidence.englishLocale.passed,
    layoutSamples: packagedGuiEvidence.layoutSamples.map(({ name, viewport, layoutMode, zoomFactor, horizontalOverflow }) =>
      ({ name, viewport, layoutMode, zoomFactor, horizontalOverflow })),
    searchSampleCount: packagedGuiEvidence.searchInputs.length,
    openedDialogs: { expected: packagedGuiEvidence.openedDialogs.expected,
      distinct: packagedGuiEvidence.openedDialogs.distinct,
      observations: packagedGuiEvidence.openedDialogs.observations },
    zoomedDialogs: { viewport: packagedGuiEvidence.zoomedDialogs.viewport,
      expected: packagedGuiEvidence.zoomedDialogs.expected,
      distinct: packagedGuiEvidence.zoomedDialogs.distinct,
      observations: packagedGuiEvidence.zoomedDialogs.observations },
  };
  process.stdout.write(`${JSON.stringify({ result: 'pass', platform: process.platform, architecture: process.arch,
    packagedExecutableStarted: true, packagedGuiSmoke: true, packagedDiagnosticsBundle: true,
    packagedWorkflowDiagnosis: true,
    packagedGuiEvidence: packagedGuiSummary,
    archiveEntryCount: archiveEntries.length,
    packagedThirdPartyNotices: true, packagedUserModelsExcluded: true, packagedDevelopmentToolsExcluded: true })}\n`);
} catch (error) {
  failure = error;
} finally {
  try {
    if (packageProcessEnded && (!guiProcessStarted || guiProcessEnded)) await cleanupOwnedPackage();
    else if (await lstat(packageOutputDirectory).then(() => true, () => false)) {
      process.stderr.write(`Packaged smoke temporary directory retained because child process termination was not confirmed: ${packageOutputDirectory}\n`);
    }
  } catch (cleanupError) {
    failure = new AggregateError([failure, cleanupError].filter(Boolean), 'Packaged smoke failed or could not safely clean its owned build directory.');
  }
}

if (failure) {
  console.error(failure);
  process.exitCode = 1;
}
