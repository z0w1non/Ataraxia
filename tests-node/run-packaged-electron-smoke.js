import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { listPackage } from '@electron/asar';
import { lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getElectronPackagedAsarPath } from '../src/platform/electron-packaging.js';
import { summarizeGuiSmokeFailure } from './electron-smoke-diagnostics.js';
import { summarizePackagedGuiSmokeOutput } from './electron/packaged-gui-smoke-summary.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distributionRoot = path.resolve(repositoryRoot, 'dist');
const ownerId = randomUUID().replaceAll('-', '');
const packageOutputDirectory = path.join(distributionRoot, `.packaged-smoke-${ownerId}`);
const ownerMarkerPath = path.join(packageOutputDirectory, '.ataraxia-package-smoke-owner');
let packageProcessEnded = false;
let guiProcessEnded = false;
let guiProcessStarted = false;
let failure;

function run(executable, args, env, captureOutput = false) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { cwd: repositoryRoot, env, shell: false,
      windowsHide: false, stdio: captureOutput ? ['ignore', 'pipe', 'pipe'] : 'inherit' });
    let stdout = '';
    let stderr = '';
    if (captureOutput) {
      child.stdout.setEncoding('utf8').on('data', (chunk) => {
        stdout = (stdout + chunk).slice(-8 * 1024 * 1024);
        process.stdout.write(chunk);
      });
      child.stderr.setEncoding('utf8').on('data', (chunk) => {
        stderr = (stderr + chunk).slice(-256 * 1024);
        process.stderr.write(chunk);
      });
    }
    child.once('error', reject);
    child.once('close', (code, signal) => resolve({ code: code ?? 1, signal, stdout, stderr }));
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
  });
  packageProcessEnded = true;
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
  }, true);
  guiProcessEnded = true;
  if (guiResult.signal || guiResult.code !== 0) {
    const failedChecks = summarizeGuiSmokeFailure(guiResult.stderr);
    if (failedChecks) process.stderr.write(`${failedChecks}\n`);
    throw new Error(`Packaged Electron GUI smoke failed (exit=${guiResult.code}, signal=${guiResult.signal ?? 'none'}).`);
  }
  const packagedGuiEvidence = summarizePackagedGuiSmokeOutput(guiResult.stdout);
  process.stdout.write(`${JSON.stringify({ result: 'pass', platform: process.platform, architecture: process.arch,
    packagedExecutableStarted: true, packagedGuiSmoke: true, packagedDiagnosticsBundle: true,
    packagedWorkflowDiagnosis: true,
    packagedGuiEvidence,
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
