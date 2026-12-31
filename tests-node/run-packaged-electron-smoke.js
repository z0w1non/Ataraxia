import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
import { extractFile, listPackage } from '@electron/asar';
import { findMissingPackagedRuntimeDependencies, findMissingPackagedEntryPoints } from './electron/packaged-runtime-dependencies.js';
import { lstat, mkdir, readFile, readdir, realpath, rm, rmdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getElectronPackagedAsarPath } from '../src/platform/electron-packaging.js';
import { createProcessTreeTerminator } from '../src/platform/process-tree-termination.js';
import { summarizeGuiSmokeFailure, summarizePackagedGuiFailure } from './electron-smoke-diagnostics.js';
import { summarizePackagedGuiSmokeOutput, summarizePackagedOperationCoverageForConsole } from './electron/packaged-gui-smoke-summary.js';
import { extractWindowsStandardUserToken } from './electron/windows-standard-user-attestation.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distributionRoot = path.resolve(repositoryRoot, 'dist');
const ownerId = randomUUID().replaceAll('-', '');
const packageOutputDirectory = path.join(distributionRoot, `.packaged-smoke-${ownerId}`);
const ownerMarkerPath = path.join(packageOutputDirectory, '.ataraxia-package-smoke-owner');
const PACKAGING_TIMEOUT_MS = 45_000;
const PACKAGED_GUI_TIMEOUT_MS = 270_000;
const terminateProcessTree = createProcessTreeTerminator();
let packageProcessEnded = false;
let guiProcessEnded = false;
let guiProcessStarted = false;
let failure;

async function findBundleLicense(bundleDirectory, fileName, predicate) {
  const pending = [{ directory: bundleDirectory, depth: 0 }];
  let visitedDirectories = 0;
  while (pending.length > 0) {
    const { directory, depth } = pending.pop();
    visitedDirectories += 1;
    if (visitedDirectories > 10_000) throw new RangeError('Packaged runtime license search exceeded its directory bound.');
    const entries = await readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      const candidate = path.join(directory, entry.name);
      if (entry.isFile() && entry.name === fileName && predicate(await readFile(candidate, 'utf8'))) return candidate;
      if (entry.isDirectory() && depth < 12) pending.push({ directory: candidate, depth: depth + 1 });
    }
  }
  throw new Error(`Packaged Electron runtime is missing ${fileName}.`);
}

function run(executable, args, env, { captureOutput = false, timeoutMs, label } = {}) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || typeof label !== 'string' || !label) {
    throw new TypeError('Packaged smoke commands require a finite timeout and diagnostic label.');
  }
  return new Promise((resolve, reject) => {
    const startedAt = performance.now();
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
      callback(callback === resolve && result && typeof result === 'object'
        ? { ...result, elapsedMs: Math.max(0, Math.round(performance.now() - startedAt)) } : result);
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
        // 全操作の検証結果は大きいため、最終 PASS 行を切り落とさない。
        stdout = (stdout + chunk).slice(-64 * 1024 * 1024);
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
  // Keep the ownership proof until every generated entry has been removed.
  for (const entry of await readdir(actualPath)) {
    const entryPath = path.join(actualPath, entry);
    if (entryPath === ownerMarkerPath) continue;
    await rm(entryPath, { recursive: true, force: false, maxRetries: 8, retryDelay: 250 });
  }
  await rm(ownerMarkerPath);
  await rmdir(actualPath);
}

async function restorePackageOwnerMarker() {
  const distributionInfo = await lstat(distributionRoot);
  const outputInfo = await lstat(packageOutputDirectory);
  const actualRoot = await realpath(distributionRoot);
  const actualOutput = await realpath(packageOutputDirectory);
  if (!distributionInfo.isDirectory() || distributionInfo.isSymbolicLink()
      || !outputInfo.isDirectory() || outputInfo.isSymbolicLink()
      || actualRoot !== path.resolve(distributionRoot)
      || path.dirname(actualOutput) !== actualRoot
      || path.basename(packageOutputDirectory) !== `.packaged-smoke-${ownerId}`) {
    throw new Error('Packaged smoke cannot restore ownership outside its original GUID directory.');
  }
  try {
    const markerInfo = await lstat(ownerMarkerPath);
    if (!markerInfo.isFile() || markerInfo.isSymbolicLink()
        || await readFile(ownerMarkerPath, 'utf8') !== ownerId) {
      throw new Error('Packaged smoke ownership marker changed during packaging.');
    }
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    await writeFile(ownerMarkerPath, ownerId, { encoding: 'utf8', flag: 'wx' });
  }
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
  }, { timeoutMs: PACKAGING_TIMEOUT_MS * (process.env.ATARAXIA_GUI_SANDBOX_GUEST === '1' ? 4 : 1), label: 'Electron packaging' });
  packageProcessEnded = true;
  await restorePackageOwnerMarker();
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
  assert.deepEqual(extractFile(archivePath, 'config.json'), await readFile(path.join(repositoryRoot, 'config.json')),
    'Packaged defaults must match the source configuration.');
  await assert.rejects(lstat(path.join(path.dirname(executablePath), 'config.json')), { code: 'ENOENT' });
  const archiveEntries = listPackage(archivePath, { isPack: false })
    .map((entry) => entry.replaceAll('\\', '/').replace(/^\/+/, ''));
  const runtimeDependencies = JSON.parse(await readFile(path.join(repositoryRoot, 'package.json'), 'utf8')).dependencies;
  const missingRuntimeDependencies = findMissingPackagedRuntimeDependencies(runtimeDependencies, archiveEntries);
  assert.deepEqual(missingRuntimeDependencies, [], 'Packaged ASAR must include each runtime dependency and its code.');
  const runtimeManifests = Object.fromEntries(Object.keys(runtimeDependencies).map((name) =>
    [name, JSON.parse(extractFile(archivePath, path.join('node_modules', name, 'package.json')).toString('utf8'))]));
  assert.deepEqual(findMissingPackagedEntryPoints(runtimeManifests, archiveEntries), [],
    'Packaged ASAR must include the declared runtime dependency entry points.');
  const legacyRuntimeEntries = archiveEntries.filter((entry) => /\.(?:ps1|psm1|psd1|xaml|cs)$/iu.test(entry));
  assert.equal(legacyRuntimeEntries.length, 0,
    `Packaged ASAR must not include PowerShell/WPF or C# GUI runtime assets: ${legacyRuntimeEntries.slice(0, 20).join(', ')}`);
  const forbiddenRoots = ['.agents', '.codex', '.github', '.git', 'launcher', 'models', 'projects', 'runtime',
    'scripts', 'tests', 'tests-node', 'tools', 'AGENTS.md', '.gitattributes'];
  for (const root of forbiddenRoots) {
    assert.equal(archiveEntries.some((entry) => entry === root || entry.startsWith(`${root}/`)), false,
      `Packaged ASAR must omit ${root}.`);
  }
  assert.equal(archiveEntries.some((entry) => entry.startsWith('node_modules/.bin/')), false,
    'Packaged ASAR must omit development command shims.');
  assert.ok(archiveEntries.includes('docs/THIRD_PARTY_NOTICES.md'), 'Packaged ASAR must include third-party notices.');
  const fontManifest = JSON.parse(await readFile(path.join(repositoryRoot, 'assets', 'fonts', 'manifest.json'), 'utf8'));
  for (const entry of Object.values(fontManifest)) {
    for (const name of Object.keys(entry.files)) {
      const file = `assets/fonts/${name}`;
      assert.ok(archiveEntries.includes(file), `Packaged ASAR must include ${file}.`);
      assert.deepEqual(extractFile(archivePath, path.join('assets', 'fonts', name)), await readFile(path.join(repositoryRoot, file)));
    }
  }
  const noticeText = await readFile(path.join(repositoryRoot, 'docs', 'THIRD_PARTY_NOTICES.md'), 'utf8');
  for (const file of ['LICENSE', 'docs/THIRD_PARTY_NOTICES.md']) {
    assert.ok(archiveEntries.includes(file), `Packaged ASAR must include ${file}.`);
    assert.deepEqual(extractFile(archivePath, file), await readFile(path.join(repositoryRoot, file)),
      `Packaged ${file} must match the source.`);
  }
  for (const [, licenseFile] of noticeText.matchAll(/\]\(\.\.\/licenses\/([^)]*)\)/gu)) {
    assert.ok(archiveEntries.includes(`licenses/${licenseFile}`),
      `Packaged ASAR must include the referenced license ${licenseFile}.`);
    assert.deepEqual(extractFile(archivePath, `licenses/${licenseFile}`), await readFile(path.join(repositoryRoot, 'licenses', licenseFile)),
      `Packaged license ${licenseFile} must match the source.`);
  }
  const electronLicensePath = await findBundleLicense(bundleDirectory, 'LICENSE', (text) => /Electron contributors/u.test(text));
  const chromiumLicensesPath = await findBundleLicense(bundleDirectory, 'LICENSES.chromium.html', (text) => /Chromium/u.test(text));
  const chromiumLicenses = await readFile(chromiumLicensesPath, 'utf8');
  assert.match(chromiumLicenses, /Node\.js/u, 'The packaged Chromium notice must cover the bundled Node.js components.');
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
    ATARAXIA_STREAM_GUI_SMOKE_TRACE: '1',
    // 大量の Chromium 中間出力で最終結果行が捕捉上限から落ちるのを防ぐ。
    ATARAXIA_SUPPRESS_GUI_TRACE_OUTPUT: '1',
  }, { captureOutput: true,
    timeoutMs: PACKAGED_GUI_TIMEOUT_MS * (process.env.ATARAXIA_GUI_SANDBOX_GUEST === '1' ? 7 / 6 : 1),
    label: 'Packaged Electron GUI smoke' });
  guiProcessEnded = true;
  const failedStages = guiResult.stdout.split(/\r?\n/u)
    .filter((line) => /^GUI (?:smoke|locale) stage:/u.test(line)).slice(-12);
  if (guiResult.timedOut) {
    if (failedStages.length > 0) process.stderr.write(`Packaged GUI stage trace:\n${failedStages.join('\n')}\n`);
    throw new Error(`Packaged Electron GUI smoke timed out after ${guiResult.timeoutMs} ms.`);
  }
  if (guiResult.signal || guiResult.code !== 0) {
    process.stderr.write('PACKAGED_GUI_FAILURE:' + JSON.stringify(summarizePackagedGuiFailure(guiResult)) + '\n');
    const switchDiagnostics = (guiResult.stdout + '\n' + guiResult.stderr).split(/\r?\n/u)
      .filter((line) => line.startsWith('GUI cold-start diagnostic:') || line.includes('GUI smoke session switch diagnostics:')
        || line.includes('GUI smoke profile layout diagnostics:')
        || line.includes('GUI smoke profile reachability diagnostics:')
        || line.includes('GUI smoke personal memory diagnostics:')
        || line.includes('GUI dialog scroll diagnostic:')
        || line.includes('GUI smoke unnamed controls:')
        || line.includes('GUI smoke export copy audit:')
        || line.startsWith('GUI smoke session preset audit:')
        || line.startsWith('GUI smoke settings detail layout:')
        || line.startsWith('GUI smoke view transition focus:')
        || line.startsWith('GUI smoke settings drawer states:')
        || line.startsWith('GUI smoke answer state:')
        || line.includes('GUI smoke settings search:') || line.includes('GUI smoke model settings:')
        || line.includes('GUI locale stage:') || line.includes('English locale stages:')
        || line.includes('Electron English locale smoke exceeded'));
    if (switchDiagnostics.length) process.stderr.write(switchDiagnostics.join('\n') + '\n');
    const failedChecks = summarizeGuiSmokeFailure(guiResult.stderr);
    if (failedChecks) process.stderr.write(`${failedChecks}\n`);
    if (failedStages.length > 0) process.stderr.write(`Packaged GUI stage trace:\n${failedStages.join('\n')}\n`);
    throw new Error(`Packaged Electron GUI smoke failed (exit=${guiResult.code}, signal=${guiResult.signal ?? 'none'}).`);
  }
  if (!guiResult.stdout.split(/\r?\n/u).some(line => line.startsWith('PASS: '))) {
    throw new Error('Packaged GUI result capture incomplete. ' + JSON.stringify({
      stdoutLength: guiResult.stdout.length, stderrLength: guiResult.stderr.length,
      passMarker: guiResult.stdout.includes('PASS: '), traceMarker: guiResult.stdout.includes('GUI smoke stage:')
    }));
  }
  const packagedGuiEvidence = summarizePackagedGuiSmokeOutput(guiResult.stdout);
  const standardUserToken = process.env.ATARAXIA_REQUIRE_STANDARD_USER_SMOKE === '1'
    ? extractWindowsStandardUserToken(guiResult.stdout) : null;
  const packagedGuiSummary = {
    checkCount: packagedGuiEvidence.checkCount,
    operationCoverage: summarizePackagedOperationCoverageForConsole(packagedGuiEvidence.operationCoverage),
    timings: { packagingElapsedMs: packageResult.elapsedMs, guiElapsedMs: guiResult.elapsedMs,
      englishLocaleElapsedMs: packagedGuiEvidence.englishLocale.elapsedMs },
    startupFailureLogged: packagedGuiEvidence.startupFailureLogged,
    startupFailureExitCode: packagedGuiEvidence.startupFailureExitCode,
    startupFailureDefaultPathUsed: packagedGuiEvidence.startupFailureDefaultPathUsed,
    startupFailureLogPath: packagedGuiEvidence.startupFailureLogPath,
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
    projectProfileMenu: packagedGuiEvidence.englishLocale.projectProfileMenu,
    sessionProfileMenu: packagedGuiEvidence.englishLocale.sessionProfileMenu,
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
    knowledgeNotes: packagedGuiEvidence.knowledgeNotes,
  };
  process.stdout.write(`${JSON.stringify({ result: 'pass', platform: process.platform, architecture: process.arch,
    ...(standardUserToken ? { standardUserToken } : {}),
    packagedExecutableStarted: true, packagedGuiSmoke: true, packagedDiagnosticsBundle: true,
    packagedWorkflowDiagnosis: true,
    packagedGuiEvidence: packagedGuiSummary,
    conversationContextVisibility: packagedGuiEvidence.conversationContextVisibility,
    conversationQueryRegeneration: packagedGuiEvidence.conversationQueryRegeneration,
    conversationMarkdownRendering: packagedGuiEvidence.conversationMarkdownRendering,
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
