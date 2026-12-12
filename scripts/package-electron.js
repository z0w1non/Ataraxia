import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';
import { createElectronPackagingOptions } from '../src/platform/electron-packaging.js';
import { assertDesktopPackageTarget } from '../src/application/desktop-package-target.js';
import { createNodePathAdapter } from '../src/platform/node-path-adapter.js';

const nodePaths = createNodePathAdapter().pathApi;
const repositoryRoot = nodePaths.resolve(nodePaths.dirname(fileURLToPath(import.meta.url)), '..');
const outputDirectory = nodePaths.resolve(process.env.ATARAXIA_PACKAGE_OUTPUT_DIRECTORY
  || nodePaths.join(repositoryRoot, 'dist', 'electron-windows-x64'));
const options = createElectronPackagingOptions({ root: repositoryRoot, outputDirectory,
  platform: process.platform, arch: process.arch,
  pathApi: nodePaths,
  electronZipDir: process.env.ATARAXIA_ELECTRON_ZIP_DIRECTORY
    ? nodePaths.resolve(process.env.ATARAXIA_ELECTRON_ZIP_DIRECTORY) : undefined });
const distributionRoot = nodePaths.join(repositoryRoot, 'dist');
const ownerId = process.env.ATARAXIA_PACKAGE_OWNER_ID;
if (ownerId !== undefined && !/^[a-f0-9]{32}$/u.test(ownerId)) throw new TypeError('Package owner identifier is invalid.');
assertDesktopPackageTarget({ platform: process.platform, architecture: process.arch,
  temporarySmoke: process.env.ATARAXIA_PACKAGED_SMOKE === '1' && ownerId !== undefined });
const ownerMarkerPath = nodePaths.join(outputDirectory, '.ataraxia-package-smoke-owner');
await mkdir(distributionRoot, { recursive: true });
const distributionInfo = await lstat(distributionRoot);
if (!distributionInfo.isDirectory() || distributionInfo.isSymbolicLink()) throw new TypeError('Electron dist directory must not be a symbolic link.');
try {
  const outputInfo = await lstat(outputDirectory);
  if (!ownerId || !outputInfo.isDirectory() || outputInfo.isSymbolicLink()
      || await readFile(ownerMarkerPath, 'utf8') !== ownerId) {
    throw new Error('Electron package output already exists without a matching smoke ownership marker.');
  }
} catch (error) {
  if (error?.code === 'ENOENT' && ownerId) {
    await mkdir(outputDirectory, { recursive: false });
    await writeFile(ownerMarkerPath, ownerId, { encoding: 'utf8', flag: 'wx' });
  } else if (error?.code !== 'ENOENT') throw error;
}

const packagedDirectories = await packager(options);
process.stdout.write(`${JSON.stringify({ result: 'pass', platform: process.platform, architecture: process.arch,
  electronVersion: JSON.parse(await readFile(nodePaths.join(repositoryRoot, 'node_modules', 'electron', 'package.json'), 'utf8')).version,
  directories: packagedDirectories })}\n`);
