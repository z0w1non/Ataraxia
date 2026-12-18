import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createElectronPackagingOptions, getElectronPackagedAsarPath } from '../../src/platform/electron-packaging.js';
import { assertDesktopPackageTarget } from '../../src/application/desktop-package-target.js';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { assertWindowsGuiExecutable } from '../../src/platform/windows-gui-executable.js';

test('Windows distribution accepts only a valid GUI subsystem executable', () => {
  function image(subsystem, magic = 0x20b) {
    const bytes = Buffer.alloc(512);
    bytes.write('MZ');
    bytes.writeUInt32LE(128, 0x3c);
    bytes.write('PE\0\0', 128);
    bytes.writeUInt16LE(240, 128 + 20);
    bytes.writeUInt16LE(magic, 128 + 24);
    bytes.writeUInt16LE(subsystem, 128 + 24 + 68);
    return bytes;
  }
  assert.doesNotThrow(() => assertWindowsGuiExecutable(image(2)));
  assert.doesNotThrow(() => assertWindowsGuiExecutable(image(2, 0x10b)));
  for (const bytes of [image(3), image(0), image(2, 0), Buffer.alloc(12), image(2).subarray(0, 200)]) {
    assert.throws(() => assertWindowsGuiExecutable(bytes));
  }
});

test('packaging path normalization and containment use the injected Node Path Adapter', () => {
  const native = createNodePathAdapter({ platform: 'win32' }).pathApi;
  const calls = [];
  const pathApi = Object.freeze(Object.fromEntries(Object.entries(native).map(([key, value]) => [key,
    typeof value === 'function' ? (...args) => { calls.push(key); return value(...args); } : value])));
  const root = path.resolve('ataraxia-root');
  const options = createElectronPackagingOptions({ root, outputDirectory: path.join(root, 'dist', 'bundle'),
    platform: 'win32', arch: 'x64', pathApi });
  options.ignore(path.join(root, 'models', 'private.gguf'));
  assert.ok(calls.includes('resolve'));
  assert.ok(calls.includes('relative'));
  assert.ok(calls.includes('join'));
});

test('the product distribution entrypoint permits only Windows x64 while platform packages remain test-only', () => {
  assert.equal(assertDesktopPackageTarget({ platform: 'win32', architecture: 'x64', temporarySmoke: false }), 'win32-x64');
  assert.throws(() => assertDesktopPackageTarget({ platform: 'darwin', architecture: 'arm64', temporarySmoke: false }),
    { code: 'UNSUPPORTED_DISTRIBUTION_TARGET' });
  assert.throws(() => assertDesktopPackageTarget({ platform: 'linux', architecture: 'x64', temporarySmoke: false }),
    { code: 'UNSUPPORTED_DISTRIBUTION_TARGET' });
  assert.throws(() => assertDesktopPackageTarget({ platform: 'win32', architecture: 'arm64', temporarySmoke: false }),
    { code: 'UNSUPPORTED_DISTRIBUTION_TARGET' });
  assert.equal(assertDesktopPackageTarget({ platform: 'darwin', architecture: 'arm64', temporarySmoke: true }), 'darwin-arm64');
  assert.equal(assertDesktopPackageTarget({ platform: 'linux', architecture: 'x64', temporarySmoke: true }), 'linux-x64');
});

test('the desktop package command checks its release target before filesystem changes and CI marks ephemeral builds', async () => {
  const script = await readFile(path.resolve('scripts/package-electron.js'), 'utf8');
  const smokeRunner = await readFile(path.resolve('tests-node/run-packaged-electron-smoke.js'), 'utf8');
  assert.match(script, /assertDesktopPackageTarget\(/u);
  assert.equal(/from 'node:path'/u.test(script), false,
    'package composition must use the shared Node Path Adapter');
  assert.match(script, /createNodePathAdapter\(\)/u);
  assert.match(script, /temporarySmoke:\s*process\.env\.ATARAXIA_PACKAGED_SMOKE\s*===\s*'1'\s*&&\s*ownerId\s*!==\s*undefined/u);
  assert.ok(script.indexOf('assertDesktopPackageTarget(') < script.indexOf('await mkdir(distributionRoot'),
    'unsupported release platforms must fail before creating distribution paths');
  assert.match(smokeRunner, /ATARAXIA_PACKAGED_SMOKE:\s*'1'/u,
    'cross-platform packaging must be explicitly marked as temporary smoke output');
  assert.match(script, /nodePaths\.join\(repositoryRoot, 'dist', 'electron-windows-x64'\)/u,
    'the Windows x64 release bundle must have a stable output beside preserved prior bundles');
});

test('offline package smoke can create its owned output marker before packaging', async () => {
  const script = await readFile(path.resolve('scripts/package-electron.js'), 'utf8');
  const smokeRunner = await readFile(path.resolve('tests-node/run-packaged-electron-smoke.js'), 'utf8');
  assert.match(script, /import \{[^}]*\bwriteFile\b[^}]*\} from 'node:fs\/promises'/u);
  assert.match(smokeRunner, /packageProcessEnded = true;\s*await restorePackageOwnerMarker\(\);/u,
    'the package operation must restore its ownership proof after packager output replacement');
  assert.match(smokeRunner, /async function restorePackageOwnerMarker\(\)/u,
    'marker restoration must validate the output path before writing ownership');
});

test('packaged Electron smoke rejects PowerShell and WPF runtime payloads', async () => {
  const smokeRunner = await readFile(path.resolve('tests-node/run-packaged-electron-smoke.js'), 'utf8');
  assert.match(smokeRunner, /legacyRuntimeEntries\s*=\s*archiveEntries\.filter/u,
    'inspect the actual packaged ASAR entry inventory');
  assert.ok(smokeRunner.includes('/\\.(?:ps1|psm1|psd1|xaml|cs)$/iu'),
    'exclude PowerShell, WPF XAML and the legacy C# launcher from the delivered runtime');
  assert.match(smokeRunner, /legacyRuntimeEntries\.length,\s*0/u,
    'fail packaging acceptance if legacy runtime assets enter the Electron bundle');
});

test('creates a portable Electron bundle configuration with production dependencies and bounded source files', () => {
  const root = path.resolve('ataraxia-root');
  const outputDirectory = path.join(root, 'dist', 'electron');
  const options = createElectronPackagingOptions({ root, outputDirectory, platform: 'win32', arch: 'x64' });

  assert.equal(options.dir, root);
  assert.equal(options.out, outputDirectory);
  assert.equal(options.name, 'Ataraxia');
  assert.equal(options.executableName, 'Ataraxia');
  assert.equal(options.platform, 'win32');
  assert.equal(options.arch, 'x64');
  assert.equal(options.asar, true);
  assert.equal(options.prune, true);
  assert.equal(options.overwrite, false);
  assert.equal(options.icon, path.join(root, 'assets', 'branding', 'ataraxia-app-icon.ico'));
  for (const relative of ['src/electron/main.js', 'configs/agent-harness.json', 'data/default-user/sysprompt/core.json',
    'assets/branding/ataraxia-app-icon.png', 'licenses/pdfjs-dist-6.5.438-LICENSE.txt', 'docs/THIRD_PARTY_NOTICES.md']) {
    assert.equal(options.ignore(path.join(root, relative)), false, `${relative} must be included`);
  }
  for (const relative of ['scripts/Start-AtaraxiaGui.ps1', 'tests/run_tests.ps1', 'tests-node/evidence/run.json',
    'projects/private/project.json', 'models/example.gguf', 'runtime/koboldcpp.exe', 'docs/SPECIFICATION.md',
    'configs/koboldcpp-settings.json.tmp', 'assets/branding/ataraxia-logo.png',
    'src/platform/windows/HiddenConsoleLauncher.cs',
    'launcher/AtaraxiaLauncher.cs', 'tools/Build-Ataraxia.ps1', '.github/workflows/node-platform-tests.yml',
    'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'AGENTS.md', '.gitattributes',
    'node_modules/.bin/electron-packager.cmd']) {
    assert.equal(options.ignore(path.join(root, relative)), true, `${relative} must be excluded`);
  }
  for (const relative of ['/models/Gemma-4-E4B-Uncensored.gguf', '/projects/private/project.json',
    '/tests-node/evidence/run.json', '/docs/SPECIFICATION.md', '/AGENTS.md', '/.gitattributes',
    '/configs/koboldcpp-settings.json.tmp', '/assets/branding/ataraxia-logo.png',
    '/node_modules/.bin/electron-packager.cmd']) {
    assert.equal(options.ignore(relative), true, `${relative} must be excluded when Packager passes its root-relative path`);
  }
  assert.equal(options.ignore('/src/electron/main.js'), false, 'Packager root-relative source paths must be included');
});

test('desktop packaging replaces an existing target only when explicit overwrite is enabled', async () => {
  const root = path.resolve('ataraxia-root');
  const outputDirectory = path.join(root, 'dist', 'electron-windows-x64');
  const options = createElectronPackagingOptions({ root, outputDirectory, platform: 'win32', arch: 'x64', overwrite: true });
  assert.equal(options.overwrite, true);
  const script = await readFile(path.resolve('scripts/package-electron.js'), 'utf8');
  assert.match(script, /overwrite:\s*process\.env\.ATARAXIA_PACKAGE_OVERWRITE\s*===\s*'1'/u);
  assert.match(script, /explicitPersistentOverwrite\s*=\s*options\.overwrite\s*&&\s*process\.env\.ATARAXIA_PACKAGED_SMOKE\s*!==\s*'1'[\s\S]{0,100}!process\.env\.ATARAXIA_PACKAGE_OUTPUT_DIRECTORY/u);
  assert.match(script, /ownedSmokeOutput\s*&&\s*!explicitPersistentOverwrite/u,
    '通常配布の上書きは明示フラグ時に許可し、smoke出力は所有markerで保護してください');
});

test('rejects unsupported targets and output paths outside the dedicated distribution directory', () => {
  const root = path.resolve('ataraxia-root');
  assert.throws(() => createElectronPackagingOptions({ root, outputDirectory: path.join(root, 'dist', 'bundle'), platform: 'aix', arch: 'x64' }), /platform/i);
  assert.throws(() => createElectronPackagingOptions({ root, outputDirectory: path.join(root, 'projects'), platform: 'win32', arch: 'x64' }), /dist/i);
  assert.throws(() => createElectronPackagingOptions({ root, outputDirectory: path.join(root, 'dist', 'bundle'), platform: 'win32', arch: 'x64', electronZipDir: 'relative-cache' }), /ZIP cache/i);
});

test('uses an explicitly supplied absolute Electron ZIP cache directory for offline packaging', () => {
  const root = path.resolve('ataraxia-root');
  const cache = path.join(root, 'runtime-cache');
  const options = createElectronPackagingOptions({ root, outputDirectory: path.join(root, 'dist', 'bundle'),
    platform: 'win32', arch: 'x64', electronZipDir: cache });
  assert.equal(options.electronZipDir, cache);
});

test('locates app.asar in each operating system bundle layout', () => {
  const bundle = path.resolve('distribution', 'Ataraxia');
  assert.equal(getElectronPackagedAsarPath(bundle, 'win32'), path.join(bundle, 'resources', 'app.asar'));
  assert.equal(getElectronPackagedAsarPath(bundle, 'linux'), path.join(bundle, 'resources', 'app.asar'));
  assert.equal(getElectronPackagedAsarPath(bundle, 'darwin'), path.join(bundle, 'Ataraxia.app', 'Contents', 'Resources', 'app.asar'));
});
