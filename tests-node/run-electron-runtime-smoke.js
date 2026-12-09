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
let child;
let exit = null;
let stdout = '';
let stderr = '';
let chromiumLog = '';
let visible = false;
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
  await writeFile(path.join(target, 'main.cjs'), `
const { app, BrowserWindow } = require('electron');
app.setPath('userData', require('node:path').join(__dirname, 'user-data'));
app.whenReady().then(async () => {
  const window = new BrowserWindow({ width: 420, height: 240, show: true, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
  await window.loadURL('data:text/html;charset=utf-8,%3Cmeta%20http-equiv%3D%22Content-Security-Policy%22%20content%3D%22default-src%20%27none%27%22%3E%3Ctitle%3ERuntime%20smoke%3C%2Ftitle%3E%3Cmain%3EElectron%20runtime%20ready%3C%2Fmain%3E');
  console.log(JSON.stringify({ runtimeSmoke: 'ready', visible: window.isVisible(), versions: process.versions }));
  setTimeout(() => app.quit(), 300);
}).catch((error) => { console.error(error?.stack ?? String(error)); app.exit(1); });
`, { encoding: 'utf8', flag: 'wx' });
  if (process.platform === 'win32') {
    grantWindowsAppContainerAccess({ platform: process.platform, directory: target, rights: 'RX',
      run: (command, args) => spawnSync(command, args, { encoding: 'utf8', windowsHide: true }) });
    grantWindowsAppContainerAccess({ platform: process.platform, directory: path.join(target, 'user-data'), rights: 'M',
      run: (command, args) => spawnSync(command, args, { encoding: 'utf8', windowsHide: true }) });
  }
  child = spawn(require('electron'), buildElectronRuntimeSmokeArguments(target, {
    noSandbox, disableGpu: gpuOverride, jitless: jitlessOverride,
  }), {
    cwd: target,
    windowsHide: false,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, CHROME_LOG_FILE: logPath },
  });
  child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout = appendElectronSmokeOutput(stdout, chunk); });
  child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr = (stderr + chunk).slice(-32768); });
  exit = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { child.kill(); reject(new Error('Electron runtime smoke exceeded 20 seconds.')); }, 20_000);
    child.once('error', (error) => { clearTimeout(timer); reject(error); });
    child.once('exit', (code, signal) => { clearTimeout(timer); resolve({ code, signal }); });
  });
  try { chromiumLog = (await readFile(logPath, 'utf8')).slice(-32768); }
  catch (error) { if (error?.code !== 'ENOENT') throw error; }
  const result = stdout.split(/\r?\n/u).map((line) => {
    try { return JSON.parse(line); } catch { return null; }
  }).find((line) => line?.runtimeSmoke === 'ready');
  visible = result?.visible === true;
  if (exit.code !== 0 || !result || !visible) {
    throw new Error(`Electron minimal runtime did not reach a visible window (exit=${exit.code ?? exit.signal}).`);
  }
} catch (error) {
  failure = error;
} finally {
  if (child && child.exitCode === null && child.signalCode === null) {
    child.kill();
    await new Promise((resolve) => child.once('exit', resolve));
  }
  try {
    const actualTempRoot = await realpath(tmpdir());
    const actualTarget = await realpath(target);
    const relative = path.relative(actualTempRoot, actualTarget);
    const ownerValue = await readFile(marker, 'utf8');
    const rootInfo = await lstat(actualTarget);
    if (actualTempRoot !== tempRoot || relative !== path.basename(target) || ownerValue !== owner
        || !rootInfo.isDirectory() || rootInfo.isSymbolicLink()
        || (child && child.exitCode === null && child.signalCode === null)) {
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
    passed: !failure && cleanup && visible && exit?.code === 0,
    platform: process.platform,
    sandboxOverride,
    noSandbox,
    gpuOverride,
    jitlessOverride,
    electronPath: require('electron'),
    exitCode: exit?.code ?? null,
    exitSignal: exit?.signal ?? null,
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
