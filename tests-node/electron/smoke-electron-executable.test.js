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

test('GUI smoke runtime/root normalization uses the injected Node Path Adapter', () => {
  const calls = [];
  const pathApi = { resolve(value) { calls.push(value); return `resolved:${value}`; } };
  assert.equal(selectSmokeElectronExecutable({ configuredPath: 'runtime/electron', pathApi }), 'resolved:runtime/electron');
  assert.equal(selectSmokeElectronAppRoot({ configuredRoot: 'checkout', pathApi }), 'resolved:checkout');
  assert.deepEqual(calls, ['runtime/electron', 'checkout']);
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
  assert.match(runtimeSmoke, /launch\.exited\.then\(\(exit\) =>/u,
    '起動直後の終了コードとsignalを回収して診断証拠へ含めてください');
  assert.match(runtimeSmoke, /exited before creating its window \(code=\$\{exit\.code/u,
    '起動失敗時にElectronの終了コードを表示してください');
});

test('runtime smokeは実表示を維持しながら初期Windowでforegroundを奪わない', () => {
  assert.match(runtimeSmoke, /new BrowserWindow\(\{[^}]*show:\s*false/u,
    'runtimeの実Windowは自動的にforegroundへ出さず、初期非表示で作成してください');
  assert.match(runtimeSmoke, /window\.showInactive\(\)/u,
    '表示状態を実検査しつつ初期表示で利用者のfocusを奪わないでください');
  assert.match(runtimeSmoke, /window\?\.focus\(\)/u,
    '単一instance再利用時のfocus復帰検査は維持してください');
  assert.match(runtimeSmoke, /runtime-smoke:main-entry/u,
    'Electronがsmoke Mainに到達したか記録してください');
  assert.match(runtimeSmoke, /runtime-smoke:app-ready/u,
    'Electron app readiness前後を識別してください');
  assert.match(runtimeSmoke, /runtime-smoke:window-created/u,
    'BrowserWindow構築段階を記録してください');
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
  assert.equal((guiSmoke.match(/\.\.\.packagedSmokeEnvironment/gu) ?? []).length, 8,
    'cold start、設定初期化、通常GUI、非表示locale zoom、locale、diagnostics、workflow diagnosisへ環境を渡してください');
  assert.match(guiSmoke, /spawn\(electronExecutable, \[\.\.\.electronArguments, '--ataraxia-hidden-ui-smoke', '--ataraxia-hidden-locale-zoom'\][\s\S]{0,250}\.\.\.packagedSmokeEnvironment/u);
  assert.match(guiSmoke, /for \(const english of \[false, true\]\)/u);
  assert.match(guiSmoke, /configResetChild = spawn\(electronExecutable, \[\.\.\.electronArguments\.slice\(0, -2\), english \? '--ataraxia-config-reset-english-smoke' : '--ataraxia-config-reset-smoke', '--config', resetConfigPath\]/u);
  assert.match(guiSmoke, /startupFailureChild = spawn\([\s\S]*?\.\.\.packagedSmokeEnvironment/u,
    '起動失敗の子processにも配布スモークの隔離設定を渡してください');
});
