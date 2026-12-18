import { spawnSync } from 'node:child_process';
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';
import { createElectronPackagingOptions } from '../src/platform/electron-packaging.js';
import { assertDesktopPackageTarget } from '../src/application/desktop-package-target.js';
import { createNodePathAdapter } from '../src/platform/node-path-adapter.js';
import { grantWindowsAppContainerAccess } from '../src/platform/electron-windows-sandbox-access.js';
import { assertWindowsGuiExecutable } from '../src/platform/windows-gui-executable.js';
import { buildWindowsHiddenConsoleLauncher } from '../src/platform/windows-hidden-console-launcher-build.js';

const nodePaths = createNodePathAdapter().pathApi;
const repositoryRoot = nodePaths.resolve(nodePaths.dirname(fileURLToPath(import.meta.url)), '..');
const outputDirectory = nodePaths.resolve(process.env.ATARAXIA_PACKAGE_OUTPUT_DIRECTORY
  || nodePaths.join(repositoryRoot, 'dist', 'electron-windows-x64'));
const options = createElectronPackagingOptions({ root: repositoryRoot, outputDirectory,
  platform: process.platform, arch: process.arch,
  overwrite: process.env.ATARAXIA_PACKAGE_OVERWRITE === '1',
  pathApi: nodePaths,
  electronZipDir: process.env.ATARAXIA_ELECTRON_ZIP_DIRECTORY
    ? nodePaths.resolve(process.env.ATARAXIA_ELECTRON_ZIP_DIRECTORY) : undefined });
const distributionRoot = nodePaths.join(repositoryRoot, 'dist');
const ownerId = process.env.ATARAXIA_PACKAGE_OWNER_ID;
if (ownerId !== undefined && !/^[a-f0-9]{32}$/u.test(ownerId)) throw new TypeError('Package owner identifier is invalid.');
assertDesktopPackageTarget({ platform: process.platform, architecture: process.arch,
  temporarySmoke: process.env.ATARAXIA_PACKAGED_SMOKE === '1' && ownerId !== undefined });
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

const packagedDirectories = await packager(options);
if (process.platform === 'win32') {
  for (const directory of packagedDirectories) {
    assertWindowsGuiExecutable(await readFile(nodePaths.join(directory, 'Ataraxia.exe')));
    buildWindowsHiddenConsoleLauncher({ outputPath: nodePaths.join(directory, 'resources', 'hidden-console-launcher.exe') });
    assertWindowsGuiExecutable(await readFile(nodePaths.join(directory, 'resources', 'hidden-console-launcher.exe')));
    grantWindowsAppContainerAccess({ platform: process.platform, directory, rights: 'RX',
      run: (command, args) => spawnSync(command, args, { encoding: 'utf8', windowsHide: true }) });
  }
}
process.stdout.write(`${JSON.stringify({ result: 'pass', platform: process.platform, architecture: process.arch,
  electronVersion: JSON.parse(await readFile(nodePaths.join(repositoryRoot, 'node_modules', 'electron', 'package.json'), 'utf8')).version,
  directories: packagedDirectories })}\n`);
