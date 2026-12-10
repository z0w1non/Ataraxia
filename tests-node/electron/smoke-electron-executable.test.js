import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { selectSmokeElectronAppRoot, selectSmokeElectronExecutable } from '../../src/electron/smoke-electron-executable.js';

const runtimeSmoke = await readFile(new URL('../run-electron-runtime-smoke.js', import.meta.url), 'utf8');
const guiSmoke = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');

test('GUI smokeは明示指定されたElectron runtimeから実行でき、既定と配布実行を区別する', () => {
  const localRuntime = path.resolve('C:/synthetic/electron.exe');
  const packagedRuntime = path.resolve('C:/synthetic/Ataraxia.exe');
  const developmentRuntime = path.resolve('F:/synthetic/node_modules/electron');
  assert.equal(selectSmokeElectronExecutable({ configuredPath: 'C:/synthetic/electron.exe', developmentRuntime }), localRuntime);
  assert.equal(selectSmokeElectronExecutable({ configuredPath: 'C:/ignored/electron.exe', packagedAppPath: 'C:/synthetic/Ataraxia.exe', developmentRuntime }), packagedRuntime);
  assert.equal(selectSmokeElectronExecutable({ developmentRuntime }), developmentRuntime);
});

test('GUI smokeは合成App rootを指定でき、未指定時はcheckoutを使う', () => {
  const syntheticRoot = path.resolve('C:/synthetic/ataraxia');
  const checkoutRoot = path.resolve('F:/synthetic/ataraxia');
  assert.equal(selectSmokeElectronAppRoot({ configuredRoot: 'C:/synthetic/ataraxia', checkoutRoot }), syntheticRoot);
  assert.equal(selectSmokeElectronAppRoot({ configuredRoot: ' ', checkoutRoot }), checkoutRoot);
});

test('最小runtime smokeはAppContainer向けに許可した合成App rootを作業ディレクトリにする', () => {
  assert.match(runtimeSmoke, /const processHandle = spawn\(require\('electron'\),[\s\S]{0,500}\{\s*cwd:\s*target/u,
    'repoではなくAppContainerアクセスを付与したGUID付きsmoke rootからElectronを起動してください');
  assert.match(runtimeSmoke, /requestElectronSingleInstanceLock/u);
  assert.match(runtimeSmoke, /resolveElectronConfigPath/u);
  assert.match(runtimeSmoke, /runtimeSmoke: 'second-instance-activated'/u);
  assert.match(runtimeSmoke, /const independent = launchElectron\(configPathB, 'independent', '-ConfigPath'\)/u);
  assert.match(runtimeSmoke, /const secondary = launchElectron\(configPathA, 'secondary', '--config'\)/u);
  assert.match(runtimeSmoke, /const primary = launchElectron\(configPathA, 'primary', '--config'\)/u);
});

test('GUI runtime smokeは選択した外部config pathから設定を読み書きする', () => {
  assert.match(guiSmoke, /--config/u);
  assert.match(guiSmoke, /custom-config/u);
  assert.match(guiSmoke, /readFile\(configPath, 'utf8'\)/u);
  assert.match(guiSmoke, /writeFile\(configPath,/u);
});

test('packaged GUI smokeの全子processはGUID所有の合成user-dataを使う', () => {
  assert.match(guiSmoke, /ATARAXIA_PACKAGED_SMOKE:\s*'1'/u,
    'packaged executableへsmoke用user-data rootの利用を明示してください');
  assert.equal((guiSmoke.match(/\.\.\.packagedSmokeEnvironment/gu) ?? []).length, 5,
    '通常GUI、locale、diagnostics、workflow diagnosis、失敗注入の全processへ環境を渡してください');
});
