import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { inflateSync } from 'node:zlib';
import { NtExecutable, NtExecutableResource, Resource } from 'resedit';
import { clearWindowsCompanyName } from '../../scripts/windows-version-metadata.js';
import { createElectronPackagingOptions, getElectronPackagedAsarPath, shouldIgnoreElectronPackagePath } from '../../src/platform/electron-packaging.js';

test('Windows配布情報は会社名だけを全言語で空欄にする', () => {
  const executable = NtExecutable.createEmpty(), resources = NtExecutableResource.from(executable);
  const version = Resource.VersionInfo.create({ lang: 1033, fixedInfo: {}, strings: [
    { lang: 1033, codepage: 1200, values: { CompanyName: 'Synthetic', ProductName: 'Ataraxia' } },
    { lang: 1041, codepage: 1200, values: { CompanyName: '合成', ProductName: 'Ataraxia' } }
  ] });
  version.outputToResourceEntries(resources.entries); resources.outputResource(executable);
  const changed = NtExecutableResource.from(NtExecutable.from(clearWindowsCompanyName(executable.generate())));
  const result = Resource.VersionInfo.fromEntries(changed.entries)[0];
  for (const language of result.getAllLanguagesForStringValues()) {
    assert.equal(result.getStringValues(language).CompanyName, '');
    assert.equal(result.getStringValues(language).ProductName, 'Ataraxia');
  }
  assert.equal(result.getAllLanguagesForStringValues().length, 2);
  assert.throws(() => clearWindowsCompanyName(new Uint8Array([1, 2])));
});

test('同梱フォントは台帳の指紋とライセンスを保持し配布対象になる', async () => {
  const root = path.resolve('.'), fonts = path.join(root, 'assets', 'fonts');
  const manifest = JSON.parse(await readFile(path.join(fonts, 'manifest.json'), 'utf8'));
  for (const entry of Object.values(manifest)) {
    assert.ok((await readFile(path.join(root, entry.license), 'utf8')).includes('SIL Open Font License')
      || (await readFile(path.join(root, entry.license), 'utf8')).includes('SIL OPEN FONT LICENSE'));
    assert.equal(shouldIgnoreElectronPackagePath(root, path.join(root, entry.license)), false);
    for (const [name, expected] of Object.entries(entry.files)) {
      const file = path.join(fonts, name);
      assert.equal(createHash('sha256').update(await readFile(file)).digest('hex'), expected);
      assert.equal(shouldIgnoreElectronPackagePath(root, file), false);
    }
  }
});

test('型契約と設定を配布から除き実行時のJavaScriptを保持する', () => {
  const root = path.resolve('synthetic-package-root');
  assert.equal(shouldIgnoreElectronPackagePath(root, path.join(root, 'src/domain/media-capacity-types.ts')), true);
  assert.equal(shouldIgnoreElectronPackagePath(root, path.join(root, 'tsconfig.build.json')), true);
  assert.equal(shouldIgnoreElectronPackagePath(root, path.join(root, 'src/domain/media-capacity.js')), false);
});
import { assertDesktopPackageTarget } from '../../src/application/desktop-package-target.js';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { assertWindowsGuiExecutable } from '../../src/platform/windows-gui-executable.js';
import { createApplicationIconAssets } from '../../scripts/generate-application-icon.js';
import { comparePackageFingerprints } from '../../scripts/verify-desktop-package.js';

test('配布設定は各環境で実行ファイルと同じ階層に置く', () => {
  const bundle = path.resolve('bundle');
});

test('配布指紋は欠落・差異・空の対象を成功にしない', () => {
  const expected = new Map([['src/a.js', 'a'], ['src/b.js', 'b']]);
  assert.deepEqual(comparePackageFingerprints(expected, new Map(expected)), { passed: true, missing: [], changed: [] });
  assert.deepEqual(comparePackageFingerprints(expected, new Map([['src/a.js', 'other']])),
    { passed: false, missing: ['src/b.js'], changed: ['src/a.js'] });
  assert.equal(comparePackageFingerprints(new Map(), new Map()).passed, false);
});

test('Electron downloads use a workspace cache and the installed package checksum', () => {
  const root = path.resolve('ataraxia-root');
  const base = { root, outputDirectory: path.join(root, 'dist', 'bundle'), platform: 'win32', arch: 'x64' };
  const file = 'electron-v45.6.1-win32-x64.zip';
  const hash = 'a'.repeat(64);
  const options = createElectronPackagingOptions({ ...base,
    electronDownload: { version: '45.6.1', checksums: { [file]: hash, other: 'ignored' } } });
  assert.equal(options.electronVersion, '45.6.1');
  assert.equal(options.download.cacheRoot, path.join(root, 'node_modules', '.cache', 'ataraxia-electron'));
  assert.deepEqual(options.download.checksums, { [file]: hash });
  for (const electronDownload of [null, { version: 'invalid', checksums: {} },
    { version: '45.6.1', checksums: { [file]: 'bad' } }]) {
    assert.throws(() => createElectronPackagingOptions({ ...base, electronDownload }), TypeError);
  }
});

test('配布版の著作権表示はLICENSEの著作者と一致する', async () => {
  const root = path.resolve('ataraxia-root');
  const options = createElectronPackagingOptions({ root, outputDirectory: path.join(root, 'dist', 'bundle'),
    platform: 'win32', arch: 'x64' });
  const license = await readFile(new URL('../../LICENSE', import.meta.url), 'utf8');
  assert.ok(license.split(/\r?\n/u).includes(options.appCopyright));
});

test('配布物は依存キャッシュの検証複製を除外し実行依存を維持する', () => {
  const root = path.resolve('ataraxia-root');
  const options = createElectronPackagingOptions({ root, outputDirectory: path.join(root, 'dist', 'bundle'),
    platform: 'win32', arch: 'x64' });
  for (const candidate of ['node_modules/.cache/ataraxia-validation/example.js',
    '/node_modules/.cache/ataraxia-validation/example.js']) {
    assert.equal(options.ignore(candidate.startsWith('/') ? candidate : path.join(root, candidate)), true);
  }
  assert.equal(options.ignore(path.join(root, 'node_modules', 'example', 'index.js')), false);
  for (const name of ['canvas', 'canvas-win32-x64-msvc']) {
    assert.equal(options.ignore(path.join(root, 'node_modules', '@napi-rs', name, 'index.js')), true);
  }
});

test('配布アイコンは暗い背景でも識別できる明るい下地と複数サイズを持つ', async () => {
  const { png, ico, sizes } = createApplicationIconAssets();
  assert.deepEqual(sizes, [16, 24, 32, 48, 64, 128, 256]);
  assert.deepEqual(ico.subarray(0, 4), Buffer.from([0, 0, 1, 0]));
  assert.equal(ico.readUInt16LE(4), sizes.length);
  for (const [index, size] of sizes.entries()) {
    const entry = 6 + index * 16;
    assert.equal(ico[entry], size === 256 ? 0 : size);
    const offset = ico.readUInt32LE(entry + 12);
    const length = ico.readUInt32LE(entry + 8);
    assert.equal(ico.readUInt32BE(offset + 16), size);
    assert.equal(ico.readUInt32BE(offset + 20), size);
    assert.ok(length > 32 && offset + length <= ico.length);
  }
  assert.deepEqual(await readFile('assets/branding/ataraxia-app-icon.png'), png);
  assert.deepEqual(await readFile('assets/branding/ataraxia-app-icon.ico'), ico);
  const compressed = [];
  for (let offset = 8; offset < png.length;) {
    const length = png.readUInt32BE(offset);
    if (png.toString('ascii', offset + 4, offset + 8) === 'IDAT') {
      compressed.push(png.subarray(offset + 8, offset + 8 + length));
    }
    offset += length + 12;
  }
  const pixels = inflateSync(Buffer.concat(compressed));
  const pixel = (x, y) => [...pixels.subarray(y * 1025 + 1 + x * 4, y * 1025 + 5 + x * 4)];
  assert.equal(pixel(0, 0)[3], 0, '角は透明にする');
  const background = pixel(128, 24);
  const foreground = pixel(128, 55);
  assert.equal(background[3], 255);
  assert.equal(foreground[3], 255);
  assert.ok(background.slice(0, 3).every((value, index) => value - foreground[index] >= 150),
    '明るい下地と字形の明度差を保つ');
});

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
  for (const relative of ['config.json', 'src/electron/main.js', 'data/default-user/sysprompt/core.json',
    'assets/branding/ataraxia-app-icon.png', 'licenses/pdfjs-dist-6.5.438-LICENSE.txt', 'docs/THIRD_PARTY_NOTICES.md']) {
    assert.equal(options.ignore(path.join(root, relative)), false, `${relative} must be included`);
  }
  for (const relative of ['scripts/Start-AtaraxiaGui.ps1', 'tests/run_tests.ps1', 'tests-node/evidence/run.json',
    'projects/private/project.json', 'models/example.gguf', 'runtime/koboldcpp.exe', 'docs/SPECIFICATION.md',
    'configs/koboldcpp-settings.json.tmp', 'assets/branding/ataraxia-logo.png',
    'src/platform/windows/HiddenConsoleLauncher.cs', 'src/platform/windows/WindowsSpeech.cs',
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
