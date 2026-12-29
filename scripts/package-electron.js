import { spawnSync } from 'node:child_process';
import { lstat, mkdir, mkdtemp, readFile, rename, rmdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';
import { createElectronPackagingOptions } from '../src/platform/electron-packaging.js';
import { assertDesktopPackageTarget } from '../src/application/desktop-package-target.js';
import { createNodePathAdapter } from '../src/platform/node-path-adapter.js';
import { grantWindowsAppContainerAccess } from '../src/platform/electron-windows-sandbox-access.js';
import { assertWindowsGuiExecutable } from '../src/platform/windows-gui-executable.js';
import { clearWindowsCompanyName } from './windows-version-metadata.js';
import { buildWindowsHiddenConsoleLauncher } from '../src/platform/windows-hidden-console-launcher-build.js';
import { buildWindowsSpeechHelper } from '../src/platform/windows-speech-build.js';
import { formatPackageTimestamp, packageWithLockedOutputFallback } from '../src/platform/electron-package-fallback.js';
import { buildReactRuntime } from './build-react-runtime.js';
import { buildLocalWeb } from './build-local-web.js';

const nodePaths = createNodePathAdapter().pathApi;
const repositoryRoot = nodePaths.resolve(nodePaths.dirname(fileURLToPath(import.meta.url)), '..');
const outputDirectory = nodePaths.resolve(process.env.ATARAXIA_PACKAGE_OUTPUT_DIRECTORY
  || nodePaths.join(repositoryRoot, 'dist', 'electron-windows-x64'));
const electronRoot = nodePaths.join(repositoryRoot, 'node_modules', 'electron');
const electronVersion = JSON.parse(await readFile(nodePaths.join(electronRoot, 'package.json'), 'utf8')).version;
const electronChecksums = JSON.parse(await readFile(nodePaths.join(electronRoot, 'checksums.json'), 'utf8'));
const options = createElectronPackagingOptions({ root: repositoryRoot, outputDirectory,
  platform: process.platform, arch: process.arch,
  electronDownload: { version: electronVersion, checksums: electronChecksums },
  overwrite: process.env.ATARAXIA_PACKAGE_OVERWRITE === '1',
  pathApi: nodePaths,
  electronZipDir: process.env.ATARAXIA_ELECTRON_ZIP_DIRECTORY
    ? nodePaths.resolve(process.env.ATARAXIA_ELECTRON_ZIP_DIRECTORY) : undefined });
const distributionRoot = nodePaths.join(repositoryRoot, 'dist');
const ownerId = process.env.ATARAXIA_PACKAGE_OWNER_ID;
if (ownerId !== undefined && !/^[a-f0-9]{32}$/u.test(ownerId)) throw new TypeError('Package owner identifier is invalid.');
assertDesktopPackageTarget({ platform: process.platform, architecture: process.arch,
  temporarySmoke: process.env.ATARAXIA_PACKAGED_SMOKE === '1' && ownerId !== undefined });
await buildReactRuntime();
await buildLocalWeb();
const ownerMarkerPath = nodePaths.join(outputDirectory, '.ataraxia-package-smoke-owner');
const explicitPersistentOverwrite = options.overwrite && process.env.ATARAXIA_PACKAGED_SMOKE !== '1'
  && !process.env.ATARAXIA_PACKAGE_OUTPUT_DIRECTORY;
await mkdir(distributionRoot, { recursive: true });
const distributionInfo = await lstat(distributionRoot);
if (!distributionInfo.isDirectory() || distributionInfo.isSymbolicLink()) throw new TypeError('Electron dist directory must not be a symbolic link.');
try {
  const outputInfo = await lstat(outputDirectory);
  const ownedSmokeOutput = ownerId && outputInfo.isDirectory() && !outputInfo.isSymbolicLink()
    && await readFile(ownerMarkerPath, 'utf8').then((marker) => marker === ownerId, () => false);
  if (!outputInfo.isDirectory() || outputInfo.isSymbolicLink() || (!ownedSmokeOutput && !explicitPersistentOverwrite)) {
    throw new Error('Electron package output already exists without a matching smoke ownership marker.');
  }
} catch (error) {
  if (error?.code === 'ENOENT' && ownerId) {
    await mkdir(outputDirectory, { recursive: false });
    await writeFile(ownerMarkerPath, ownerId, { encoding: 'utf8', flag: 'wx' });
  } else if (error?.code !== 'ENOENT') throw error;
}

const packagedDirectories = await packageWithLockedOutputFallback({
  enabled: explicitPersistentOverwrite,
  packageStandard: async () => {
    if (explicitPersistentOverwrite) {
      const standard = nodePaths.join(outputDirectory, `Ataraxia-${process.platform}-${process.arch}`);
      for (const name of ['projects', 'data', 'runtime', 'config.json']) {
        try {
          await lstat(nodePaths.join(standard, name));
          throw Object.assign(new Error('Existing package may contain user data.'), { code: 'EBUSY', path: standard });
        } catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
    }
    return packager(options);
  },
  packageSeparate: async (error) => {
    const baseName = `Ataraxia-${process.platform}-${process.arch}`;
    const standard = nodePaths.join(outputDirectory, baseName);
    const relative = typeof error.path === 'string' ? nodePaths.relative(standard, error.path) : '..';
    if (relative === '..' || relative.startsWith(`..${nodePaths.sep}`) || nodePaths.isAbsolute(relative)) throw error;
    let destination;
    const now = new Date();
    for (let offset = 0; offset < 60; offset++) {
      const candidate = nodePaths.join(outputDirectory, `${baseName}-${formatPackageTimestamp(new Date(now.getTime() + offset * 1000))}`);
      try { await lstat(candidate); }
      catch (error) {
        if (error.code !== 'ENOENT') throw error;
        destination = candidate;
        break;
      }
    }
    if (!destination) throw new Error('No unused timestamped package directory is available.');
    const staging = await mkdtemp(nodePaths.join(outputDirectory, '.package-retry-'));
    process.stderr.write(`Standard package output is busy. Retrying in ${destination} (staging: ${staging}).\n`);
    try {
      const [built] = await packager({ ...options, out: staging, overwrite: false });
      await rename(built, destination);
      await rmdir(staging);
      return [destination];
    } catch (error) {
      process.stderr.write(`Package retry failed. Inspect staging directory: ${staging}\n`);
      throw error;
    }
  },
});
if (process.platform === 'win32') {
  for (const directory of packagedDirectories) {
    const executablePath = nodePaths.join(directory, 'Ataraxia.exe');
    const executable = clearWindowsCompanyName(await readFile(executablePath));
    assertWindowsGuiExecutable(executable);
    await writeFile(executablePath, executable);
    buildWindowsHiddenConsoleLauncher({ outputPath: nodePaths.join(directory, 'resources', 'hidden-console-launcher.exe') });
    buildWindowsSpeechHelper({ outputPath: nodePaths.join(directory, 'resources', 'windows-speech.exe') });
    assertWindowsGuiExecutable(await readFile(nodePaths.join(directory, 'resources', 'hidden-console-launcher.exe')));
    grantWindowsAppContainerAccess({ platform: process.platform, directory, rights: 'RX',
      run: (command, args) => spawnSync(command, args, { encoding: 'utf8', windowsHide: true }) });
  }
}
process.stdout.write(`${JSON.stringify({ result: 'pass', platform: process.platform, architecture: process.arch,
  electronVersion,
  directories: packagedDirectories })}\n`);
