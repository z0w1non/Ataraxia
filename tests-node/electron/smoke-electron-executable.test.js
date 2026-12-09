import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { selectSmokeElectronAppRoot, selectSmokeElectronExecutable } from '../../src/electron/smoke-electron-executable.js';

const runtimeSmoke = await readFile(new URL('../run-electron-runtime-smoke.js', import.meta.url), 'utf8');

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
  assert.match(runtimeSmoke, /child = spawn\(require\('electron'\),[\s\S]{0,350}\{\s*cwd:\s*target/u,
    'repoではなくAppContainerアクセスを付与したGUID付きsmoke rootからElectronを起動してください');
});
