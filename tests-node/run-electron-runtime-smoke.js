import { randomUUID } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { lstat, mkdir, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { grantWindowsAppContainerAccess } from '../src/platform/electron-windows-sandbox-access.js';
import { appendElectronSmokeOutput, buildElectronRuntimeSmokeArguments } from './electron-smoke-diagnostics.js';

const require = createRequire(import.meta.url);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tempRoot = await realpath(tmpdir());
const owner = randomUUID().replaceAll('-', '');
const target = path.join(tempRoot, `ataraxia-electron-runtime-${owner}`);
const marker = path.join(target, '.ataraxia-test-owner');
const logPath = path.join(target, 'chromium-startup.log');
const evidenceRoot = path.join(repo, 'tests-node', 'evidence');
const sandboxOverride = process.argv.includes('--diagnostic-no-sandbox');
const gpuOverride = process.argv.includes('--diagnostic-disable-gpu');
const jitlessOverride = process.argv.includes('--diagnostic-jitless');
const noSandbox = sandboxOverride;
let primaryChild;
let secondaryChild;
let independentChild;
let primaryExit = null;
let secondaryExit = null;
let independentExit = null;
let stdout = '';
let stderr = '';
let chromiumLog = '';
let visible = false;
let secondInstanceActivated = false;
let minimizedDuringIdle = false;
let secondaryExited = false;
let independentInstanceStarted = false;
let runtimeVersions = null;
let cleanup = false;
let failure = null;

async function assertNoReparseEntries(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    const info = await lstat(entryPath);
    if (info.isSymbolicLink()) throw new Error(`Cleanup refused a linked entry: ${entryPath}`);
    if (info.isDirectory()) await assertNoReparseEntries(entryPath);
  }
}

try {
  await mkdir(target, { recursive: false });
  await writeFile(marker, owner, { encoding: 'utf8', flag: 'wx' });
  await mkdir(path.join(target, 'user-data'), { recursive: false });
  await writeFile(path.join(target, 'package.json'), JSON.stringify({ name: 'ataraxia-electron-runtime-smoke', main: 'main.cjs' }),
    { encoding: 'utf8', flag: 'wx' });
  const configPathA = path.join(target, 'settings-a.json');
  const configPathB = path.join(target, 'settings-b.json');
  const singleInstanceModuleUrl = new URL('../src/electron/single-instance-lock.js', import.meta.url).href;
  const configPathModuleUrl = new URL('../src/electron/config-path.js', import.meta.url).href;
  await writeFile(path.join(target, 'main.cjs'), `
console.log('runtime-smoke:main-entry');
const { app, BrowserWindow } = require('electron');
(async () => {
  const path = require('node:path');
  const userDataRoot = path.join(__dirname, 'user-data');
  const { requestElectronSingleInstanceLock } = await import(${JSON.stringify(singleInstanceModuleUrl)});
  const { resolveElectronConfigPath } = await import(${JSON.stringify(configPathModuleUrl)});
  const configPath = resolveElectronConfigPath({ argv: process.argv, userDataRoot });
  const lock = requestElectronSingleInstanceLock({ app, configPath, userDataRoot });
  if (!lock.acquired) return;
  const role = process.argv.find((argument) => argument.startsWith('--runtime-smoke-role='))?.split('=')[1] ?? 'unknown';
  let window;
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.show();
    window?.focus();
    console.log(JSON.stringify({ runtimeSmoke: 'second-instance-activated', role,
      visible: window?.isVisible(), minimized: window?.isMinimized() }));
    app.quit();
  });
  await app.whenReady();
  console.log('runtime-smoke:app-ready');
  window = new BrowserWindow({ width: 420, height: 240, show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
  console.log('runtime-smoke:window-created');
  await window.loadURL('data:text/html;charset=utf-8,%3Cmeta%20http-equiv%3D%22Content-Security-Policy%22%20content%3D%22default-src%20%27none%27%22%3E%3Ctitle%3ERuntime%20smoke%3C%2Ftitle%3E%3Cmain%3EElectron%20runtime%20ready%3C%2Fmain%3E');
  window.showInactive();
  console.log(JSON.stringify({ runtimeSmoke: 'ready', role, visible: window.isVisible(), versions: process.versions }));
  window.minimize();
  console.log(JSON.stringify({ runtimeSmoke: 'idle-minimized', role, minimized: window.isMinimized() }));
  if (role === 'independent') setTimeout(() => app.quit(), 1200);
  else setTimeout(() => app.quit(), 15000);
})().catch((error) => { console.error(error?.stack ?? String(error)); app.exit(1); });
`, { encoding: 'utf8', flag: 'wx' });
  if (process.platform === 'win32') {
    grantWindowsAppContainerAccess({ platform: process.platform, directory: target, rights: 'RX',
      run: (command, args) => spawnSync(command, args, { encoding: 'utf8', windowsHide: true }) });
    grantWindowsAppContainerAccess({ platform: process.platform, directory: path.join(target, 'user-data'), rights: 'M',
      run: (command, args) => spawnSync(command, args, { encoding: 'utf8', windowsHide: true }) });
  }
  function launchElectron(configPath, role, configSwitch = '--ataraxia-config') {
    const argumentsList = buildElectronRuntimeSmokeArguments(target, {
      noSandbox, disableGpu: gpuOverride, jitless: jitlessOverride,
    });
    argumentsList.push(configSwitch, configPath, `--runtime-smoke-role=${role}`);
    const processHandle = spawn(require('electron'), argumentsList, {
      cwd: target,
      windowsHide: false,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, CHROME_LOG_FILE: logPath },
    });
    processHandle.stdout.setEncoding('utf8').on('data', (chunk) => { stdout = appendElectronSmokeOutput(stdout, chunk); });
    processHandle.stderr.setEncoding('utf8').on('data', (chunk) => { stderr = (stderr + chunk).slice(-32768); });
    const exited = new Promise((resolve, reject) => {
      processHandle.once('error', reject);
      processHandle.once('exit', (code, signal) => resolve({ code, signal }));
    });
    return { processHandle, exited };
  }
  function waitForWindow(role, launch) {
    return new Promise((resolve, reject) => {
      const started = Date.now();
      let settled = false;
      const inspect = () => {
        const ready = stdout.split(/\r?\n/u).some((line) => {
          try { const record = JSON.parse(line); return record?.runtimeSmoke === 'ready' && record.role === role; } catch { return false; }
        });
        if (ready) { settled = true; return resolve(); }
        if (Date.now() - started > 12000) { settled = true; return reject(new Error(`Electron ${role} did not create a window within 12 seconds.`)); }
        setTimeout(inspect, 50);
      };
      launch.exited.then((exit) => {
        if (settled) return;
        if (role === 'primary') primaryExit = exit;
        else if (role === 'independent') independentExit = exit;
        else if (role === 'secondary') secondaryExit = exit;
        settled = true;
        reject(new Error(`Electron ${role} exited before creating its window (code=${exit.code ?? 'null'}, signal=${exit.signal ?? 'null'}).`));
      }, reject);
      inspect();
    });
  }
  const primary = launchElectron(configPathA, 'primary', '--config');
  primaryChild = primary.processHandle;
  await waitForWindow('primary', primary);
  const independent = launchElectron(configPathB, 'independent', '-ConfigPath');
  independentChild = independent.processHandle;
  await waitForWindow('independent', independent);
  const secondary = launchElectron(configPathA, 'secondary', '--config');
  secondaryChild = secondary.processHandle;
  const timeout = setTimeout(() => {
    primaryChild.kill();
    secondaryChild.kill();
  }, 20000);
  try {
    secondaryExit = await secondary.exited;
    secondaryExited = secondaryExit.code === 0;
    independentExit = await independent.exited;
    independentInstanceStarted = independentExit.code === 0;
    primaryExit = await Promise.race([primary.exited, new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Electron primary did not exit after second-instance activation.')), 5000);
      primary.exited.finally(() => clearTimeout(timer));
    })]);
  } finally {
    clearTimeout(timeout);
  }
  try { chromiumLog = (await readFile(logPath, 'utf8')).slice(-32768); }
  catch (error) { if (error?.code !== 'ENOENT') throw error; }
  const records = stdout.split(/\r?\n/u).map((line) => {
    try { return JSON.parse(line); } catch { return null; }
  }).filter(Boolean);
  const result = records.find((line) => line?.runtimeSmoke === 'ready' && line.role === 'primary');
  const independentResult = records.find((line) => line?.runtimeSmoke === 'ready' && line.role === 'independent');
  const activation = records.find((line) => line?.runtimeSmoke === 'second-instance-activated' && line.role === 'primary');
  const primaryIdle = records.find((line) => line?.runtimeSmoke === 'idle-minimized' && line.role === 'primary');
  const independentIdle = records.find((line) => line?.runtimeSmoke === 'idle-minimized' && line.role === 'independent');
  secondInstanceActivated = activation?.visible === true && activation?.minimized === false;
  visible = result?.visible === true && independentResult?.visible === true;
  minimizedDuringIdle = primaryIdle?.minimized === true && independentIdle?.minimized === true;
  runtimeVersions = result?.versions ?? null;
  if (primaryExit.code !== 0 || secondaryExit.code !== 0 || independentExit.code !== 0 || !result
      || !independentResult || !visible || !secondInstanceActivated
      || (['win32', 'darwin'].includes(process.platform) && !minimizedDuringIdle)) {
    throw new Error(`Electron config-specific instance smoke failed (primary=${primaryExit.code ?? primaryExit.signal}, secondary=${secondaryExit.code ?? secondaryExit.signal}, independent=${independentExit.code ?? independentExit.signal}, activated=${secondInstanceActivated}, minimizedDuringIdle=${minimizedDuringIdle}).`);
  }
} catch (error) {
  failure = error;
} finally {
  for (const processHandle of [primaryChild, secondaryChild, independentChild].filter(Boolean)) {
    if (processHandle.exitCode === null && processHandle.signalCode === null) {
      processHandle.kill();
      await new Promise((resolve) => processHandle.once('exit', resolve));
    }
  }
  try {
    const actualTempRoot = await realpath(tmpdir());
    const actualTarget = await realpath(target);
    const relative = path.relative(actualTempRoot, actualTarget);
    const ownerValue = await readFile(marker, 'utf8');
    const rootInfo = await lstat(actualTarget);
    if (actualTempRoot !== tempRoot || relative !== path.basename(target) || ownerValue !== owner
        || !rootInfo.isDirectory() || rootInfo.isSymbolicLink()
        || [primaryChild, secondaryChild, independentChild].some((processHandle) => processHandle
          && processHandle.exitCode === null && processHandle.signalCode === null)) {
      throw new Error(`Cleanup ownership or process-exit check failed; retained path: ${target}`);
    }
    await assertNoReparseEntries(actualTarget);
    if (!chromiumLog) {
      try { chromiumLog = (await readFile(logPath, 'utf8')).slice(-32768); }
      catch (error) { if (error?.code !== 'ENOENT') throw error; }
    }
    await rm(actualTarget, { recursive: true, force: false });
    cleanup = true;
  } catch (error) {
    failure = new AggregateError([failure, error].filter(Boolean), `Runtime smoke cleanup failed; retained path: ${target}`);
  }
}

try {
  await mkdir(evidenceRoot, { recursive: true });
  const evidencePath = path.join(evidenceRoot, `electron-runtime-smoke-${new Date().toISOString().replaceAll(':', '-')}-${owner}.json`);
  await writeFile(evidencePath, `${JSON.stringify({
    generatedAt: new Date().toISOString(),
    passed: !failure && cleanup && visible && secondInstanceActivated && secondaryExited
      && independentInstanceStarted && primaryExit?.code === 0 && independentExit?.code === 0,
    platform: process.platform,
    sandboxOverride,
    noSandbox,
    gpuOverride,
    jitlessOverride,
    electronPath: require('electron'),
    primaryExitCode: primaryExit?.code ?? null,
    primaryExitSignal: primaryExit?.signal ?? null,
    secondaryExitCode: secondaryExit?.code ?? null,
    secondaryExitSignal: secondaryExit?.signal ?? null,
    independentExitCode: independentExit?.code ?? null,
    independentExitSignal: independentExit?.signal ?? null,
    secondInstanceActivated,
    minimizedDuringIdle,
    independentInstanceStarted,
    visibleWindow: visible,
    temporaryDataCleanup: cleanup,
    stdout,
    stderr,
    chromiumLog,
    failure: failure?.message ?? null,
  }, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
  console.log(`Evidence: ${evidencePath}`);
} catch (error) {
  failure = new AggregateError([failure, error].filter(Boolean), `Could not preserve runtime smoke evidence: ${error.message}`);
}

if (failure) {
  console.error(failure);
  process.exitCode = 1;
}
console.log(`Runtime smoke result: ${JSON.stringify({
  passed: !failure && cleanup && visible && secondInstanceActivated && secondaryExited
    && independentInstanceStarted && primaryExit?.code === 0 && independentExit?.code === 0,
  platform: process.platform,
  electron: runtimeVersions?.electron ?? null,
  node: runtimeVersions?.node ?? null,
  chromium: runtimeVersions?.chrome ?? null,
  primaryExitCode: primaryExit?.code ?? null,
  secondaryExitCode: secondaryExit?.code ?? null,
  independentExitCode: independentExit?.code ?? null,
  visibleWindow: visible,
  secondInstanceActivated,
  minimizedDuringIdle,
  independentInstanceStarted,
  temporaryDataCleanup: cleanup,
  failure: failure?.message ?? null,
})}`);
