import { readConfigurationSection } from './configuration-fixture.js';
import { randomUUID } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
import { extractSharedHoverTiming, extractSharedHoverCounts, summarizeGuiCheckEvidence, systemBusyFraction } from './test-infrastructure/test-performance-observation.js';
import { performanceContext, readSystemCpuTimes, savePerformanceRecord, readResourceSnapshot, summarizeResourceObservation } from './test-infrastructure/test-performance-store.js';
import { tmpdir } from 'node:os';
import { createInterface } from 'node:readline';
import { createGuiWaitTraceManifest, summarizeGuiWaitTrace } from '../scripts/gui-wait-trace-manifest.js';
import { getGuiSmokeDirectoryName, isOwnedCompactSmokeTemporaryRoot } from '../src/platform/gui-smoke-directory.js';
import path from 'node:path';
import { lstat, mkdir, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { buildWindowsSmokeSupport } from './support/windows-smoke-support.js';
import { appendElectronSmokeOutput, buildElectronSmokeArguments, formatElectronSmokeFailure, summarizeColdStartEvents } from './electron-smoke-diagnostics.js';
import { readCompleteSmokeJson } from './support/read-complete-smoke-json.js';
import { createChatGptSmokeZip } from './fixtures/stored-zip.js';
import { assessDialogLayoutSamples, assessLayoutSamples, assessMinimumSmokeWindows, assessOpenedDialogSamples, assessSearchInputLayouts, assessZoomSessionRow } from './electron/layout-audit.js';
import { createGuiSmokeConsoleSummary, createGuiSmokeSummary } from './electron/gui-smoke-report.js';
import { selectSmokeElectronAppRoot, selectSmokeElectronExecutable } from '../src/electron/smoke-electron-executable.js';
import { grantWindowsAppContainerAccess } from '../src/platform/electron-windows-sandbox-access.js';
import { createNodePathAdapter } from '../src/platform/node-path-adapter.js';
import { assessWindowsStandardUserToken } from './electron/windows-standard-user-attestation.js';
import { readUiSourceFingerprint } from '../scripts/audit-ui-design.js';
import { assessInteractionMeasurements, assessGuiResourceUsage } from '../src/electron/gui-smoke-interaction-measurements.js';
import { assessHiddenEnglishSettingsLayout } from '../src/electron/gui-smoke-settings-tab-layout.js';

const require = createRequire(import.meta.url);
const nodePaths = createNodePathAdapter().pathApi;
const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const observationStarted = performance.now();
const observationDate = new Date().toISOString();
const systemBefore = readSystemCpuTimes();
const resourcesBefore = readResourceSnapshot();
const sandboxOverride = process.argv.includes('--diagnostic-no-sandbox');
const gpuOverride = process.argv.includes('--diagnostic-disable-gpu');
const smokeAppRoot = selectSmokeElectronAppRoot({ configuredRoot: process.env.ATARAXIA_SMOKE_APP_ROOT,
  checkoutRoot: repositoryRoot, pathApi: nodePaths });
const uiSourceFingerprintStart = await readUiSourceFingerprint(repositoryRoot);
const temporaryRoot = await realpath(tmpdir());
const ownerId = randomUUID().replaceAll('-', '');
const shortDirectory = isOwnedCompactSmokeTemporaryRoot(temporaryRoot);
const directoryName = getGuiSmokeDirectoryName(ownerId, { compact: true, ownedTemporaryRoot: shortDirectory });
const targetDirectory = path.join(temporaryRoot, directoryName);
const ownerMarkerPath = path.join(targetDirectory, '.ataraxia-test-owner');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');
let child;
let localeChild;
let startupFailureChild;
let coldStartChild;
let coldStartResult;
let coldRelaunchExited = true;
let configResetChild;
let configResetRelaunchExited = true;
const settingsInteractionEvidence = [];
let configResetMarkerName = 'config-reset-smoke-marker.json';
let failure;
let smokeTimedOut = false;
let result;
let guiCheckCounts = null;
let localeSmokeResult;
let childExit;
let temporaryDataCleanup = false;
let childStdout = '';
let childStderr = '';
let startupLog = '';
let chromiumLog = '';
let electronExecutable = '';
let electronArguments = [];
let electronChildPid = null;
let standardUserToken = null;
const layoutPreviewPaths = [];
let packagedDiagnosticsBundle = false;
let packagedWorkflowDiagnosis = false;
let startupFailureExitCode;
let startupFailureLogged = false;
let startupFailureLog = '';
let startupFailureDefaultPathUsed = false;
let startupFailureLogPath = '';
let customConfigPath;
let customConfigLoaded = false;
let defaultConfigUntouched = false;
let waitManifest;
const waitTraceLines = [];
let waitTraceOverflow = false;
const chromiumLogPath = path.join(targetDirectory, 'chromium-startup.log');
const guiSmokeOverallTimeoutMs = 220_000;

async function assertNoReparseEntries(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    const metadata = await lstat(entryPath);
    if (metadata.isSymbolicLink()) throw new Error(`Cleanup refused a reparse entry: ${entryPath}`);
    if (metadata.isDirectory()) await assertNoReparseEntries(entryPath);
  }
}

try {
  await mkdir(targetDirectory, { recursive: false });
  await writeFile(ownerMarkerPath, ownerId, { encoding: 'utf8', flag: 'wx' });
  if (process.env.ATARAXIA_GUI_WAIT_TRACE === '1') {
    waitManifest = await createGuiWaitTraceManifest(repositoryRoot);
    await writeFile(path.join(targetDirectory, 'gui-wait-manifest.json'), JSON.stringify(waitManifest), { flag: 'wx' });
  }
  const userDataDirectory = path.join(targetDirectory, 'user-data');
  await mkdir(userDataDirectory, { recursive: false });
  const customConfigDirectory = path.join(userDataDirectory, 'custom-config');
  await mkdir(customConfigDirectory, { recursive: false });
  customConfigPath = path.join(customConfigDirectory, 'ataraxia.json');
  const initialConfig = JSON.parse(await readFile(path.join(smokeAppRoot, 'config.json'), 'utf8'));
  const chatGptZipPath = path.join(targetDirectory, 'chatgpt-export.zip');
  await writeFile(chatGptZipPath, createChatGptSmokeZip(), { flag: 'wx' });
  const modelSettings = initialConfig.koboldcpp;
  for (const key of ['model_directories', 'transcription_model_directories', 'embedding_model_directories']) {
    modelSettings.paths[key] = [path.join(userDataDirectory, 'models')];
  }
  modelSettings.paths.transcription_model_file = 'missing-whisper.bin';
  modelSettings.paths.embedding_model_file = 'missing-embedding.gguf';
  const defaultProfile = modelSettings.connection_profiles[0];
  defaultProfile.local_backend = 'llama-cpp';
  defaultProfile.input_media_types = ['image', 'audio'];
  modelSettings.connection_profiles.push({
    ...defaultProfile,
    id: 'smoke-alt',
    name: '合成スモーク用接続',
    host: 'localhost',
    port: 5002,
  });
  await writeFile(customConfigPath, `${JSON.stringify(initialConfig, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
  await writeFile(path.join(userDataDirectory, 'agent-profiles.json'),
    '{\n  "schema_version": 1,\n  "profiles":', { encoding: 'utf8', flag: 'wx' });
  const packagedAppPath = process.env.ATARAXIA_PACKAGED_APP_PATH;
  const packagedSmokeEnvironment = { ATARAXIA_SMOKE_COMPACT_ROOT: '1', ATARAXIA_SMOKE_SHORT_DIRECTORY: shortDirectory ? '1' : '0',
    ...(packagedAppPath ? { ATARAXIA_PACKAGED_SMOKE: '1' } : {}) };
  const developmentRuntime = packagedAppPath ? undefined : require('electron');
  electronExecutable = selectSmokeElectronExecutable({ packagedAppPath,
    configuredPath: process.env.ATARAXIA_ELECTRON_BINARY, developmentRuntime, pathApi: nodePaths });
  if (process.platform === 'win32') {
    for (const directory of [targetDirectory, userDataDirectory]) {
      const rights = directory === userDataDirectory ? 'M' : 'RX';
      grantWindowsAppContainerAccess({ platform: process.platform, directory, rights,
        run: (command, args) => spawnSync(command, args, { encoding: 'utf8', windowsHide: true }) });
    }
  }
  electronArguments = buildElectronSmokeArguments(packagedAppPath
    ? ['--enable-logging=stderr', '--ataraxia-gui-smoke', ownerId]
    : ['--enable-logging=stderr', '.', '--ataraxia-gui-smoke', ownerId], process.platform, sandboxOverride, gpuOverride);
  electronArguments.push('--config', customConfigPath);
  const coldConfigPath = path.join(customConfigDirectory, 'cold-start-config.json');
  const coldConfig = structuredClone(initialConfig);
  coldConfig.koboldcpp.active_connection_profile_id = 'smoke-alt';
  await writeFile(coldConfigPath, JSON.stringify(coldConfig), { encoding: 'utf8', flag: 'wx' });
  const coldProjectRoot = path.join(userDataDirectory, 'projects');
  try { await lstat(coldProjectRoot); throw new Error('Cold-start project root must not exist before launch.'); }
  catch (error) { if (error?.code !== 'ENOENT') throw error; }
  coldRelaunchExited = false;
  coldStartChild = spawn(electronExecutable, [...electronArguments.slice(0, -2), '--ataraxia-cold-start-smoke', '--config', coldConfigPath], {
    cwd: smokeAppRoot, windowsHide: false, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...packagedSmokeEnvironment, CHROME_LOG_FILE: chromiumLogPath },
  });
  let coldOutput = '';
  let coldError = '';
  coldStartChild.stdout.setEncoding('utf8').on('data', (chunk) => { coldOutput = (coldOutput + chunk).slice(-32768); });
  coldStartChild.stderr.setEncoding('utf8').on('data', (chunk) => { coldError = (coldError + chunk).slice(-32768); });
  const coldExit = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { smokeTimedOut = true; coldStartChild.kill(); reject(new Error('Cold-start GUI smoke timed out.')); }, 45000);
    coldStartChild.once('error', (error) => { clearTimeout(timeout); reject(error); });
    coldStartChild.once('exit', (code, signal) => { clearTimeout(timeout); resolve({ code, signal }); });
  });
  if (coldExit.code !== 0) {
    let events = [];
    try {
      const log = await readFile(path.join(userDataDirectory, 'logs', 'ataraxia-startup.jsonl'), 'utf8');
      events = summarizeColdStartEvents(log, coldStartChild.pid);
    } catch {}
    console.error('GUI cold-start diagnostic: ' + JSON.stringify({ exitCode: coldExit.code, events }));
    throw new Error(`Cold-start GUI smoke failed (${coldExit.code}): ${coldError} ${coldOutput}`);
  }
  const coldResultPath = path.join(targetDirectory, 'cold-start-relaunch-result.json');
  const relaunchDeadline = Date.now() + 45000;
  coldStartResult = await readCompleteSmokeJson(coldResultPath, { timeoutMs: relaunchDeadline - Date.now() });
  if (!Number.isSafeInteger(coldStartResult?.processId) || coldStartResult.processId <= 0
      || coldStartResult.processId === coldStartChild.pid) throw new Error('Cold-start relaunch did not produce a distinct process result.');
  while (Date.now() < relaunchDeadline) {
    try { process.kill(coldStartResult.processId, 0); }
    catch (error) {
      if (error.code === 'ESRCH') { coldRelaunchExited = true; break; }
      if (error.code !== 'EPERM') throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!coldRelaunchExited) throw new Error('Cold-start relaunched process exit could not be confirmed.');
  const structuredRestartResult = await readCompleteSmokeJson(
    path.join(targetDirectory, 'structured-state-restart-result.json'),
    { timeoutMs: Math.max(1, relaunchDeadline - Date.now()) },
  );
  if (structuredRestartResult.structuredStateRestartVerified !== true
      || !Number.isSafeInteger(structuredRestartResult.processId)
      || structuredRestartResult.processId === coldStartResult.processId
      || structuredRestartResult.processId === coldStartChild.pid) {
    throw new Error('Structured state restart contract failed.');
  }
  let structuredRestartExited = false;
  while (Date.now() < relaunchDeadline) {
    try { process.kill(structuredRestartResult.processId, 0); }
    catch (error) {
      if (error.code === 'ESRCH') { structuredRestartExited = true; break; }
      if (error.code !== 'EPERM') throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!structuredRestartExited) throw new Error('Structured state restart process exit could not be confirmed.');
  coldStartResult.structuredStateRestartVerified = true;
  if (!coldStartResult.coldStartSavedModelVerified || !coldStartResult.coldStartNoProjectsVerified
      || !coldStartResult.coldStartStartupParametersVerified
      || !coldStartResult.coldStartPanelSurfaceVerified
      || !coldStartResult.coldStartWindowReadyVerified || !coldStartResult.coldStartRelaunchVerified
      || !coldStartResult.coldStartSplashVerified || !coldStartResult.coldStartCloseGuardVerified) throw new Error('Cold-start GUI contract failed.');
  try {
    const projectEntries = await readdir(coldProjectRoot);
    if (projectEntries.length) throw new Error('Cold-start GUI created a project unexpectedly.');
  } catch (error) { if (error?.code !== 'ENOENT') throw error; }

  for (const english of [false, true]) {
    const resetStem = english ? 'config-reset-english-smoke' : 'config-reset-smoke';
    configResetMarkerName = `${resetStem}-marker.json`;
    const resetConfigPath = path.join(customConfigDirectory, `${resetStem}.json`);
    const defaults = JSON.parse(await readFile(path.join(smokeAppRoot, 'config.json'), 'utf8'));
    const resetConfig = english ? { ...defaults, interface_language: 'English' } : defaults;
    await writeFile(resetConfigPath, JSON.stringify(resetConfig), { encoding: 'utf8', flag: 'wx' });
    configResetRelaunchExited = false;
    configResetChild = spawn(electronExecutable, [...electronArguments.slice(0, -2), english ? '--ataraxia-config-reset-english-smoke' : '--ataraxia-config-reset-smoke', '--config', resetConfigPath], {
      cwd: smokeAppRoot, windowsHide: false, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...packagedSmokeEnvironment, CHROME_LOG_FILE: chromiumLogPath },
    });
    let resetOutput = '';
    configResetChild.stdout.setEncoding('utf8').on('data', (chunk) => { resetOutput = (resetOutput + chunk).slice(-32768); });
    configResetChild.stderr.setEncoding('utf8').on('data', (chunk) => { resetOutput = (resetOutput + chunk).slice(-32768); });
    const resetExit = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { smokeTimedOut = true; configResetChild.kill(); reject(new Error('Configuration reset GUI smoke timed out.')); }, 45000);
      configResetChild.once('error', (error) => { clearTimeout(timeout); reject(error); });
      configResetChild.once('exit', (code) => { clearTimeout(timeout); resolve(code); });
    });
    if (resetExit !== 0) throw new Error(`Configuration reset GUI smoke failed (${resetExit}): ${resetOutput}`);
    const resetResultPath = path.join(targetDirectory, `${resetStem}-result.json`);
    const resetDeadline = Date.now() + 45000;
    const resetResult = await readCompleteSmokeJson(resetResultPath, { timeoutMs: resetDeadline - Date.now() });
    if (!Number.isSafeInteger(resetResult?.processId) || resetResult.processId <= 0 || resetResult.processId === configResetChild.pid
        || !['cancelled', 'failureVerified', 'settingsSaveFailureVerified', 'localizedVerified', 'defaultsPersisted', 'defaultsDisplayed', 'coreRestored'].every((key) => resetResult[key] === true)) {
      throw new Error('Configuration reset did not verify defaults in a distinct process.');
    }
    settingsInteractionEvidence.push({ locale: english ? 'en' : 'ja',
      ...Object.fromEntries(['cancelled', 'failureVerified', 'settingsSaveFailureVerified', 'localizedVerified',
        'defaultsPersisted', 'defaultsDisplayed', 'coreRestored'].map((key) => [key, resetResult[key] === true])) });
    while (Date.now() < resetDeadline) {
      try { process.kill(resetResult.processId, 0); }
      catch (error) { if (error.code === 'ESRCH') { configResetRelaunchExited = true; break; } if (error.code !== 'EPERM') throw error; }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (!configResetRelaunchExited) throw new Error('Configuration reset relaunched process exit could not be confirmed.');
  }
  child = spawn(electronExecutable, electronArguments, {
    cwd: smokeAppRoot,
    windowsHide: false,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...packagedSmokeEnvironment, CHROME_LOG_FILE: chromiumLogPath,
      ATARAXIA_GUI_SMOKE_TRACE: '1', ATARAXIA_SMOKE_CHATGPT_ZIP: chatGptZipPath },
  });
  electronChildPid = child.pid ?? null;
  if (process.env.ATARAXIA_REQUIRE_STANDARD_USER_SMOKE === '1') {
    if (process.platform !== 'win32' || !electronChildPid) throw new Error('Windows GUI process token is unavailable.');
    const observation = spawnSync(buildWindowsSmokeSupport(), ['token', String(electronChildPid)],
    { encoding: 'utf8', windowsHide: true, timeout: 15000 });
    if (observation.status !== 0) throw new Error(`Windows GUI token inspection failed: ${observation.error?.message ?? observation.stderr}`);
    standardUserToken = JSON.parse(observation.stdout);
    if (!assessWindowsStandardUserToken(standardUserToken, electronChildPid, electronExecutable)) {
      throw new Error(`Windows GUI process is not a standard interactive user: ${JSON.stringify(standardUserToken)}`);
    }
    console.log(`WINDOWS_STANDARD_USER_TOKEN:${JSON.stringify(standardUserToken)}`);
  }

  child.stdout.setEncoding('utf8').on('data', (chunk) => {
    childStdout = appendElectronSmokeOutput(childStdout, chunk);
    if (process.env.ATARAXIA_STREAM_GUI_SMOKE_TRACE === '1'
        && process.env.ATARAXIA_SUPPRESS_GUI_TRACE_OUTPUT !== '1') process.stdout.write(chunk);
  });
  if (waitManifest) {
    const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
    lines.on('line', (line) => {
      if (!line.startsWith('GUI_WAIT_TRACE_HIT:')) return;
      if (waitTraceLines.length >= 5000 || line.length > 1024 * 1024) waitTraceOverflow = true;
      else waitTraceLines.push(line);
    });
  }
  child.stderr.setEncoding('utf8').on('data', (chunk) => { childStderr = (childStderr + chunk).slice(-32768); });

  childExit = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      smokeTimedOut = true;
      child.kill();
      reject(new Error(`Electron GUI smoke exceeded ${guiSmokeOverallTimeoutMs / 1000} seconds.\nstdout:\n${childStdout}\nstderr:\n${childStderr}`));
    }, guiSmokeOverallTimeoutMs);
    child.once('error', (error) => { clearTimeout(timeout); reject(error); });
    child.once('exit', (code, signal) => {
      clearTimeout(timeout);
      resolve({ code, signal });
    });
  });
  try { chromiumLog = (await readFile(chromiumLogPath, 'utf8')).slice(-32768); }
  catch (error) { if (error?.code !== 'ENOENT') throw error; }
  try {
    startupLog = (await readFile(path.join(userDataDirectory, 'logs', 'ataraxia-startup.jsonl'), 'utf8')).slice(-262144);
  } catch (error) { if (error?.code !== 'ENOENT') throw error; }

  if (childExit.code !== 0) {
    throw new Error(formatElectronSmokeFailure({
      code: childExit.code, signal: childExit.signal, stdout: childStdout, stderr: childStderr, startupLog, chromiumLog,
    }));
  }
  const resultLine = childStdout.split(/\r?\n/).find((line) => line.includes('"result":"pass"'));
  if (!resultLine) throw new Error(`Electron did not return a GUI smoke result.\n${childStdout}\n${childStderr}`);
  if (process.env.ATARAXIA_MEASURE_PANEL_RENDERING === '1') {
    const panelMeasurementLine = childStdout.split(/\r?\n/u).find((line) => line.startsWith('GUI_PANEL_FRAME_MEASUREMENT:'));
    if (!panelMeasurementLine) throw new Error('描画計測の結果がありません。');
    console.log(panelMeasurementLine);
  }
  result = JSON.parse(resultLine);
  const interactionLine = childStdout.split(/\r?\n/u).find((line) => line.startsWith('GUI_INTERACTION_MEASUREMENTS:'));
  if (!interactionLine) throw new Error('GUI操作の測定結果がありません。');
  const interactionMeasurements = JSON.parse(interactionLine.slice('GUI_INTERACTION_MEASUREMENTS:'.length));
  if (!assessInteractionMeasurements(interactionMeasurements)) throw new Error('GUI操作の測定結果が不完全です。');
  console.log(interactionLine);
  const resourceLine = childStdout.split(/\r?\n/u).find((line) => line.startsWith('GUI_INTERACTION_RESOURCES:'));
  if (!resourceLine || !assessGuiResourceUsage(JSON.parse(resourceLine.slice('GUI_INTERACTION_RESOURCES:'.length)))) {
    throw new Error('GUI資源の測定結果がありません、または不完全です。');
  }
  console.log(resourceLine);
  const configPath = customConfigPath;
  let smokeConfig;
  try {
    smokeConfig = JSON.parse(await readFile(configPath, 'utf8'));
    customConfigLoaded = true;
  }
  catch (error) {
    throw new Error(`Selected GUI smoke config could not be loaded: ${error.message}`, { cause: error });
  }
  try { await lstat(path.join(userDataDirectory, 'config.json')); }
  catch (error) { if (error?.code === 'ENOENT') defaultConfigUntouched = true; else throw error; }
  smokeConfig.interface_language = 'English';
  await writeFile(configPath, JSON.stringify(smokeConfig), { encoding: 'utf8' });
  localeChild = spawn(electronExecutable, [...electronArguments, '--ataraxia-hidden-ui-smoke', '--ataraxia-hidden-locale-zoom'], {
    cwd: smokeAppRoot, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...packagedSmokeEnvironment, CHROME_LOG_FILE: chromiumLogPath },
  });
  let hiddenZoomOutput = '';
  let hiddenZoomErrors = '';
  localeChild.stdout.setEncoding('utf8').on('data', (chunk) => { hiddenZoomOutput = appendElectronSmokeOutput(hiddenZoomOutput, chunk); });
  localeChild.stderr.setEncoding('utf8').on('data', (chunk) => { hiddenZoomErrors = (hiddenZoomErrors + chunk).slice(-32768); });
  const hiddenZoomExit = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { smokeTimedOut = true; localeChild.kill(); reject(new Error('Hidden English layout smoke timed out.')); }, 150000);
    localeChild.once('error', (error) => { clearTimeout(timeout); reject(error); });
    localeChild.once('exit', (code, signal) => { clearTimeout(timeout); resolve({ code, signal }); });
  });
  const hiddenZoomLine = hiddenZoomOutput.split(/\r?\n/u).find((line) => line.startsWith('GUI_HIDDEN_LOCALE_ZOOM_RESULT:'));
  if (hiddenZoomExit.code !== 0 || !hiddenZoomLine) {
    throw new Error(`Hidden English zoom failed: ${hiddenZoomExit.code}\n${hiddenZoomOutput}\n${hiddenZoomErrors}`);
  }
  const hiddenZoomResult = JSON.parse(hiddenZoomLine.slice('GUI_HIDDEN_LOCALE_ZOOM_RESULT:'.length));
  if (!assessHiddenEnglishSettingsLayout(hiddenZoomResult)) {
    throw new Error('Hidden English zoom evidence is incomplete.');
  }
  const hiddenLocaleZoom = hiddenZoomResult.zoomEvaluation;
  const localeArguments = [...electronArguments, '--ataraxia-locale-smoke'];
  const localeStartedAt = performance.now();
  localeChild = spawn(electronExecutable, localeArguments, {
    cwd: smokeAppRoot,
    windowsHide: false,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...packagedSmokeEnvironment, CHROME_LOG_FILE: chromiumLogPath,
      ...(waitManifest ? { ATARAXIA_SMOKE_CHATGPT_ZIP: chatGptZipPath } : {}) },
  });
  if (waitManifest) {
    const lines = createInterface({ input: localeChild.stdout, crlfDelay: Infinity });
    lines.on('line', (line) => {
      if (!line.startsWith('GUI_WAIT_TRACE_HIT:')) return;
      if (waitTraceLines.length >= 5000 || line.length > 1024 * 1024) waitTraceOverflow = true;
      else waitTraceLines.push(line);
    });
  }
  let localeStdout = '';
  let localeStderr = '';
  localeChild.stdout.setEncoding('utf8').on('data', (chunk) => { localeStdout = appendElectronSmokeOutput(localeStdout, chunk); });
  localeChild.stderr.setEncoding('utf8').on('data', (chunk) => { localeStderr = (localeStderr + chunk).slice(-32768); });
  const localeExit = await new Promise((resolve, reject) => {
    let localeTimedOut = false;
    const timeout = setTimeout(() => {
      smokeTimedOut = true;
      localeTimedOut = true;
      const localeStages = localeStdout.split(/\r?\n/u).filter((line) => line.startsWith('GUI locale stage:')).slice(-12);
      process.stderr.write('English locale stages: ' + (localeStages.join(' | ') || '段階記録なし') + '\n');
      localeChild.kill();
      void readFile(path.join(userDataDirectory, 'logs', 'ataraxia-startup.jsonl'), 'utf8')
        .catch(() => '').then((log) => reject(new Error(`Electron English locale smoke exceeded 75 seconds.\nstdout:\n${localeStdout}\nstderr:\n${localeStderr}\nstages:\n${log.split(/\r?\n/u).filter((line) => line.includes('gui-locale-smoke-stage')).slice(-12).join('\n')}`)));
    }, 75000);
    localeChild.once('error', (error) => { if (localeTimedOut) return; clearTimeout(timeout); reject(error); });
    localeChild.once('exit', (code, signal) => { if (localeTimedOut) return; clearTimeout(timeout); resolve({ code, signal }); });
  });
  if (localeExit.code !== 0 || localeExit.signal) {
    const localeCause = localeStderr.split(/\r?\n/u).find((line) => line.startsWith('Electron English locale smoke failed:'));
    throw new Error(`Electron English locale smoke failed (exit=${localeExit.code}, signal=${localeExit.signal ?? 'none'}). ${localeCause ?? ''}\n${localeStdout}\n${localeStderr}`);
  }
  const localeLine = localeStdout.split(/\r?\n/u).find((line) => line.startsWith('GUI_LOCALE_SMOKE_RESULT:'));
  if (!localeLine) throw new Error(`Electron English locale smoke returned no result.\n${localeStdout}\n${localeStderr}`);
  localeSmokeResult = JSON.parse(localeLine.slice('GUI_LOCALE_SMOKE_RESULT:'.length));
  localeSmokeResult.zoomEvaluation = hiddenLocaleZoom;
  localeSmokeResult.settingsLayoutVariants = hiddenZoomResult.settingsLayoutVariants;
  localeSmokeResult.elapsedMs = Math.max(0, Math.round(performance.now() - localeStartedAt));
  if (localeSmokeResult.passed !== true) {
    throw new Error(`Electron English locale interaction checks failed: ${JSON.stringify(localeSmokeResult.localeOperations ?? {})}`);
  }
  if (localeSmokeResult.projectDeletionChecksPassed !== true) {
    throw new Error(`Electron Project deletion checks failed: ${JSON.stringify(localeSmokeResult.projectDeletion)}`);
  }
  for (const [name, passed] of Object.entries(localeSmokeResult.projectDeletionChecks ?? {})) result[name] = passed;
  result.projectDeletionUiEvidence = localeSmokeResult.projectDeletion;
  result.projectDeletionChecksPassed = localeSmokeResult.projectDeletionChecksPassed;
  const zoomSessionRowEvaluation = assessZoomSessionRow(localeSmokeResult.zoomEvaluation);
  localeSmokeResult.zoomSessionRowEvaluation = zoomSessionRowEvaluation;
  if (!zoomSessionRowEvaluation.valid) {
    throw new Error(`200 percent zoom Session row layout is invalid: ${zoomSessionRowEvaluation.failures.join('; ')}`);
  }
  result.englishLocaleSmoke = localeSmokeResult;
  if (process.env.ATARAXIA_KEEP_TEST_EVIDENCE === '1') {
    await mkdir(evidenceDirectory, { recursive: true });
    for (const name of ['minimum-collapsed', 'minimum-session-actions', 'minimum', 'minimum-settings']) {
      const previewName = `electron-layout-${ownerId}-${name}.png`;
      const previewPath = path.join(evidenceDirectory, previewName);
      await writeFile(previewPath, await readFile(path.join(targetDirectory, `layout-${name}.png`)), { flag: 'wx' });
      await writeFile(`${previewPath}.owner`, ownerId, { encoding: 'utf8', flag: 'wx' });
      layoutPreviewPaths.push(previewPath);
    }
  }
  if (!assessMinimumSmokeWindows(result.layoutSamples)) throw new Error('GUI layout probes must use only the minimum Window size.');
  result.layoutEvaluation = assessLayoutSamples(result.layoutSamples);
  if (!result.layoutEvaluation.valid) {
    process.stdout.write(`GUI_LAYOUT_FAILURES:${JSON.stringify(result.layoutEvaluation.failures)}\n`);
    const failedLayoutSamples = result.layoutSamples.filter((sample) => result.layoutEvaluation.failures
      .some((failure) => failure.startsWith(`${sample.name} layout`))).map((sample) => ({ name: sample.name,
      viewport: sample.viewport, composer: sample.elements?.composer, composerRules: sample.layoutRules?.composer }));
    throw new Error(`Electron GUI layout is invalid: ${result.layoutEvaluation.failures.join('; ')}. Samples: ${JSON.stringify(failedLayoutSamples)}`);
  }
  result.searchInputLayoutEvaluation = assessSearchInputLayouts(result.layoutSamples);
  if (!result.searchInputLayoutEvaluation.valid) {
    const searchSamples = result.layoutSamples.map((sample) => ({ name: sample.name,
      viewport: sample.viewport, searchInputs: sample.searchInputs }));
    throw new Error(`Electron search input layout is invalid: ${result.searchInputLayoutEvaluation.failures.join('; ')}. Samples: ${JSON.stringify(searchSamples)}`);
  }
  result.dialogLayoutEvaluation = assessDialogLayoutSamples(result.dialogLayoutSamples);
  if (!result.dialogLayoutEvaluation.valid) {
    throw new Error(`Electron dialog layout is invalid: ${result.dialogLayoutEvaluation.failures.join('; ')}`);
  }
  result.dialogOpenLayoutEvaluation = assessOpenedDialogSamples(result.dialogOpenSamples, 10, result.expectedDialogIds);
  if (!result.dialogOpenLayoutEvaluation.valid) {
    const failedDialogIds = new Set(result.dialogOpenLayoutEvaluation.failures
      .map((failure) => failure.match(/^(.+?) open layout/u)?.[1]).filter(Boolean));
    const failedSamples = result.dialogOpenSamples.filter((sample) => failedDialogIds.has(sample.dialogId)
      && sample?.viewport?.width <= 480 && sample?.viewport?.height <= 300)
      .slice(0, 20).map((sample) => ({ dialogId: sample.dialogId, viewport: sample.viewport,
        dialog: sample.dialog?.rect, scroll: sample.dialog?.scroll,
        controls: (sample.controls ?? []).map((control) => ({ tag: control.tag, rect: control.rect,
          scrollAncestors: control.scrollAncestors })) }));
    throw new Error(`Opened Electron dialog layout is invalid: ${result.dialogOpenLayoutEvaluation.failures.join('; ')}. Geometry: ${JSON.stringify(failedSamples)}`);
  }
  result.zoomDialogOpenSamples = result.zoomedDialogProbe.samples ?? [];
  result.zoomDialogOpenLayoutEvaluation = assessOpenedDialogSamples(
    result.zoomDialogOpenSamples, 10, result.expectedDialogIds);
  if (!result.zoomDialogOpenLayoutEvaluation.valid) {
    const failedDialogIds = new Set(result.zoomDialogOpenLayoutEvaluation.failures
      .map((failure) => failure.match(/^(.+?) open layout/u)?.[1]).filter(Boolean));
    const failedSamples = result.zoomDialogOpenSamples.filter((sample) => failedDialogIds.has(sample.dialogId))
      .slice(0, 20).map((sample) => ({ dialogId: sample.dialogId, viewport: sample.viewport,
        dialog: sample.dialog?.rect, scroll: sample.dialog?.scroll,
        controls: (sample.controls ?? []).map((control) => ({ tag: control.tag, rect: control.rect,
          scrollAncestors: control.scrollAncestors })) }));
    throw new Error(`High-zoom Electron dialog layout is invalid: ${result.zoomDialogOpenLayoutEvaluation.failures.join('; ')}. Geometry: ${JSON.stringify(failedSamples)}`);
  }

  const diagnosticArguments = packagedAppPath
    ? ['--enable-logging=stderr', '--ataraxia-gui-smoke', ownerId, '--collect-diagnostics']
    : ['--enable-logging=stderr', '.', '--ataraxia-gui-smoke', ownerId, '--collect-diagnostics'];
  const diagnosticProcess = await new Promise((resolve, reject) => {
    const processHandle = spawn(electronExecutable, diagnosticArguments, {
      cwd: smokeAppRoot, windowsHide: false, stdio: 'inherit',
      env: { ...process.env, ...packagedSmokeEnvironment, CHROME_LOG_FILE: chromiumLogPath },
    });
    processHandle.once('error', reject);
    processHandle.once('close', (code, signal) => resolve({ code: code ?? 1, signal }));
  });
  if (diagnosticProcess.signal || diagnosticProcess.code !== 0) {
    throw new Error(`Electron diagnostics command failed (exit=${diagnosticProcess.code}, signal=${diagnosticProcess.signal ?? 'none'}).`);
  }
  const logDirectory = path.join(userDataDirectory, 'logs');
  const bundleName = (await readdir(logDirectory)).find((name) => /^ataraxia-diagnostics-.+\.zip$/u.test(name));
  if (!bundleName) throw new Error('Packaged diagnostics command did not create a ZIP archive.');
  const bundle = await readFile(path.join(logDirectory, bundleName));
  if (bundle.readUInt32LE(0) !== 0x04034b50 || !bundle.includes(Buffer.from('diagnostics-manifest.json'))
      || !bundle.includes(Buffer.from('ataraxia-startup.jsonl')) || !bundle.includes(Buffer.from('application-start'))) {
    throw new Error('Packaged diagnostics ZIP did not contain the startup log and manifest.');
  }
  packagedDiagnosticsBundle = true;

  const workflowDiagnosisArguments = packagedAppPath
    ? ['--enable-logging=stderr', '--ataraxia-gui-smoke', ownerId, '--diagnose-workflow']
    : ['--enable-logging=stderr', '.', '--ataraxia-gui-smoke', ownerId, '--diagnose-workflow'];
  const workflowLogDirectory = path.join(userDataDirectory, 'logs');
  await mkdir(workflowLogDirectory, { recursive: true });
  const unifiedLogPath = path.join(workflowLogDirectory, 'ataraxia-startup.jsonl');
  await writeFile(unifiedLogPath,
    `${JSON.stringify({ timestamp: new Date().toISOString(), event: 'application-bootstrap-start' })}\n`, { encoding: 'utf8' });
  const legacyWorkflowEvents = [
    { timestamp_utc: '2026-12-07T00:00:00.000Z', process_id: 1200, event: 'gui_request_received', data: {} },
    { timestamp_utc: '2026-12-07T00:00:01.000Z', process_id: 1200, event: 'gui_agent_process_started', data: { process_id: 4242 } },
    { timestamp_utc: '2026-12-07T00:00:02.000Z', process_id: 4242, event: 'agent_runner_started', data: {} },
    { timestamp_utc: '2026-12-07T00:00:03.000Z', process_id: 4242, event: 'agent_role_invocation_started', data: { role: 'researcher' } },
    { timestamp_utc: '2026-12-07T00:00:04.000Z', process_id: 4242, event: 'agent_role_invocation_completed', data: { role: 'researcher' } },
    { timestamp_utc: '2026-12-07T00:00:05.000Z', process_id: 4242, event: 'agent_runner_finished', data: { final_phase: 'Complete' } },
  ];
  await writeFile(unifiedLogPath, `${legacyWorkflowEvents.map((event) => JSON.stringify(event)).join('\n')}\n`,
    { encoding: 'utf8', flag: 'a' });
  const workflowDiagnosisProcess = await new Promise((resolve, reject) => {
    const processHandle = spawn(electronExecutable, workflowDiagnosisArguments, {
      cwd: smokeAppRoot, windowsHide: false, stdio: 'inherit',
      env: { ...process.env, ...packagedSmokeEnvironment, CHROME_LOG_FILE: chromiumLogPath, ATARAXIA_SUPPRESS_DIAGNOSTIC_REVEAL: '1' },
    });
    processHandle.once('error', reject);
    processHandle.once('close', (code, signal) => resolve({ code: code ?? 1, signal }));
  });
  if (workflowDiagnosisProcess.signal || workflowDiagnosisProcess.code !== 0) {
    throw new Error(`Electron workflow diagnosis command failed (exit=${workflowDiagnosisProcess.code}, signal=${workflowDiagnosisProcess.signal ?? 'none'}).`);
  }
  const diagnosisName = (await readdir(workflowLogDirectory)).find((name) => /^ataraxia-workflow-diagnosis-.+\.json$/u.test(name));
  if (!diagnosisName) throw new Error('Packaged workflow diagnosis did not create a report.');
  const diagnosis = JSON.parse(await readFile(path.join(workflowLogDirectory, diagnosisName), 'utf8'));
  if (diagnosis.log_path !== unifiedLogPath || diagnosis.agent_process_id !== 4242
      || !Array.isArray(diagnosis.roles_started) || diagnosis.roles_started.join(',') !== 'researcher'
      || diagnosis.invalid_line_count !== 0) throw new Error('Packaged workflow diagnosis did not summarize events from the unified JSONL.');
  packagedWorkflowDiagnosis = true;

  const startupFailureConfigDirectory = path.join(userDataDirectory, 'startup-failure-config-directory');
  await mkdir(startupFailureConfigDirectory, { recursive: false });
  startupFailureDefaultPathUsed = process.platform === 'win32';
  startupFailureLogPath = path.join(userDataDirectory, 'logs', 'ataraxia-startup.jsonl');
  await mkdir(path.dirname(startupFailureLogPath), { recursive: true });
  await writeFile(startupFailureLogPath,
    `${JSON.stringify({ timestamp: new Date().toISOString(), event: 'startup-failure-sentinel' })}\n`,
    { encoding: 'utf8', flag: 'a' });
  const startupLogBeforeFailure = await readFile(startupFailureLogPath, 'utf8');
  const startupFailureArguments = buildElectronSmokeArguments(packagedAppPath
    ? ['--enable-logging=stderr', '--ataraxia-gui-smoke', ownerId]
    : ['--enable-logging=stderr', '.', '--ataraxia-gui-smoke', ownerId],
  process.platform, sandboxOverride, gpuOverride);
  startupFailureArguments.push('--config', startupFailureConfigDirectory);
  let startupFailureStdout = '';
  let startupFailureStderr = '';
  startupFailureChild = spawn(electronExecutable, startupFailureArguments, {
    cwd: smokeAppRoot,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...packagedSmokeEnvironment,
      CHROME_LOG_FILE: chromiumLogPath },
  });
  startupFailureChild.stdout.setEncoding('utf8').on('data', (chunk) => { startupFailureStdout = appendElectronSmokeOutput(startupFailureStdout, chunk); });
  startupFailureChild.stderr.setEncoding('utf8').on('data', (chunk) => { startupFailureStderr = (startupFailureStderr + chunk).slice(-32768); });
  const startupFailureExit = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      smokeTimedOut = true;
      startupFailureChild.kill();
      reject(new Error(`Electron startup failure smoke exceeded 30 seconds.\nstdout:\n${startupFailureStdout}\nstderr:\n${startupFailureStderr}`));
    }, 30000);
    startupFailureChild.once('error', (error) => { clearTimeout(timeout); reject(error); });
    startupFailureChild.once('exit', (code, signal) => { clearTimeout(timeout); resolve({ code, signal }); });
  });
  startupFailureExitCode = startupFailureExit.code;
  if (startupFailureExit.signal) throw new Error(`Electron startup failure smoke terminated by ${startupFailureExit.signal}.`);
  if (startupFailureExitCode !== 1) throw new Error(`Electron startup failure returned an unexpected exit code: ${startupFailureExitCode}.`);
  const startupLogAfterFailure = await readFile(startupFailureLogPath, 'utf8');
  if (!startupLogAfterFailure.startsWith(startupLogBeforeFailure)) {
    throw new Error('Electron startup failure smoke rewrote the existing startup log.');
  }
  startupFailureLog = startupLogAfterFailure.slice(startupLogBeforeFailure.length);
  const startupFailureEvents = startupFailureLog.split(/\r?\n/u).filter(Boolean).map((line) => {
    try { return JSON.parse(line); } catch { return null; }
  }).filter(Boolean).map((record) => record.event);
  startupFailureLogged = startupFailureEvents.includes('application-start-failed')
    && !startupFailureEvents.includes('main-window-created');
  if (!startupFailureLogged) {
    throw new Error(`Electron startup failure was not logged before window creation (exit=${startupFailureExitCode}, events=${startupFailureEvents.join(',')}).`);
  }
} catch (error) {
  failure = error;
} finally {
  if (coldStartChild && coldStartChild.exitCode === null && coldStartChild.signalCode === null) {
    coldStartChild.kill();
    await new Promise((resolve) => coldStartChild.once('exit', resolve));
  }
  if (configResetChild && configResetChild.exitCode === null && configResetChild.signalCode === null) {
    configResetChild.kill();
    await new Promise((resolve) => configResetChild.once('exit', resolve));
  }
  if (!configResetRelaunchExited) {
    try { await lstat(path.join(targetDirectory, configResetMarkerName)); }
    catch (error) { if (error.code === 'ENOENT') configResetRelaunchExited = true; else throw error; }
  }
  if (!coldRelaunchExited) {
    try { await lstat(path.join(targetDirectory, 'cold-start-relaunch-marker.json')); }
    catch (error) { if (error.code === 'ENOENT') coldRelaunchExited = true; else throw error; }
  }
  if (child && child.exitCode === null && child.signalCode === null) {
    child.kill();
    await new Promise((resolve) => child.once('exit', resolve));
  }
  if (localeChild && localeChild.exitCode === null && localeChild.signalCode === null) {
    localeChild.kill();
    await new Promise((resolve) => localeChild.once('exit', resolve));
  }
  if (startupFailureChild && startupFailureChild.exitCode === null && startupFailureChild.signalCode === null) {
    startupFailureChild.kill();
    await new Promise((resolve) => startupFailureChild.once('exit', resolve));
  }

  try {
    const actualTempRoot = await realpath(tmpdir());
    const actualTarget = await realpath(targetDirectory);
    const relative = path.relative(actualTempRoot, actualTarget);
    const markerId = await readFile(ownerMarkerPath, 'utf8');
    const directoryInfo = await lstat(actualTarget);
    const childExited = (!child || child.exitCode !== null || child.signalCode !== null) && configResetRelaunchExited
      && coldRelaunchExited
      && (!coldStartChild || coldStartChild.exitCode !== null || coldStartChild.signalCode !== null)
      && (!localeChild || localeChild.exitCode !== null || localeChild.signalCode !== null)
      && (!startupFailureChild || startupFailureChild.exitCode !== null || startupFailureChild.signalCode !== null);
    if (!childExited || actualTempRoot !== temporaryRoot || relative !== path.basename(targetDirectory)
        || path.basename(actualTarget) !== directoryName || (shortDirectory && !isOwnedCompactSmokeTemporaryRoot(actualTempRoot))
        || markerId !== ownerId || !directoryInfo.isDirectory() || directoryInfo.isSymbolicLink()) {
      throw new Error(`Cleanup ownership or process-exit check failed; retained: ${targetDirectory}`);
    }
    await assertNoReparseEntries(actualTarget);
    try {
      startupLog = await readFile(path.join(actualTarget, 'user-data', 'logs', 'ataraxia-startup.jsonl'), 'utf8');
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
    if (!chromiumLog) {
      try { chromiumLog = (await readFile(chromiumLogPath, 'utf8')).slice(-32768); }
      catch (error) { if (error?.code !== 'ENOENT') throw error; }
    }
    await rm(actualTarget, { recursive: true, force: false });
    temporaryDataCleanup = true;
  } catch (cleanupError) {
    failure = new AggregateError([failure, cleanupError].filter(Boolean),
      `Electron GUI smoke cleanup failed; inspect retained path: ${targetDirectory}`);
  }
}

try {
  if (!failure && result?.result === 'pass' && localeSmokeResult?.passed === true) {
    const smokeSummary = createGuiSmokeSummary(result);
    const sourceCoverage = smokeSummary.operationCoverage;
    const crossLocaleCoverage = smokeSummary.crossLocaleOperationCoverage;
    const sourceGaps = (result.operationCoverage?.controls ?? []).filter((control) => control.operationState !== 'detached'
      && !(control.events ?? []).some((event) => ['click', 'input', 'change'].includes(event))
      && (control.inspections?.length ?? 0) === 0);
    if (sourceCoverage?.unverifiedCurrentControlCount !== 0) {
      const ids = sourceGaps.map((control) => control.id ?? control.key ?? control.tag);
      failure = new Error(`GUI smoke has unverified source controls: ${ids.join(', ') || 'coverage summary mismatch'}.`);
    } else if (result.englishLocaleSmoke?.operationCoverage?.unverifiedVisibleEnabledControlCount !== 0) {
      failure = new Error('GUI smoke has unverified visible controls in the English locale.');
    } else if ((crossLocaleCoverage?.unverifiedInteractiveStableControlCount
        ?? crossLocaleCoverage?.unoperatedInteractiveStableControlCount) !== 0
      || (crossLocaleCoverage?.unverifiedUnkeyedControlCount
        ?? crossLocaleCoverage?.unoperatedUnkeyedControlCount) !== 0 || crossLocaleCoverage?.ambiguousStableKeyCount !== 0) {
      failure = new Error(`GUI smoke has unresolved cross-locale controls: stable=${crossLocaleCoverage?.unverifiedInteractiveStableControlCount
        ?? crossLocaleCoverage?.unoperatedInteractiveStableControlCount ?? 'unknown'} [${crossLocaleCoverage?.unverifiedInteractiveStableKeys?.join(', ')
        ?? crossLocaleCoverage?.unoperatedInteractiveStableKeys?.join(', ') ?? ''}], unkeyed=${crossLocaleCoverage?.unverifiedUnkeyedControlCount
        ?? crossLocaleCoverage?.unoperatedUnkeyedControlCount ?? 'unknown'}, ambiguous=${crossLocaleCoverage?.ambiguousStableKeyCount ?? 'unknown'}.`);
    }
  }
  const uiSourceFingerprintEnd = await readUiSourceFingerprint(repositoryRoot);
  if (uiSourceFingerprintEnd !== uiSourceFingerprintStart) {
    const changedSource = new Error('GUI source changed during smoke execution; evidence must be collected again.');
    failure = failure ? new AggregateError([failure, changedSource], changedSource.message) : changedSource;
  }
  await mkdir(evidenceDirectory, { recursive: true });
  const evidencePath = path.join(evidenceDirectory, `electron-gui-smoke-${new Date().toISOString().replaceAll(':', '-')}-${ownerId}.json`);
  const evidenceReport = {
    schemaVersion: 1,
    uiEvidenceOrigin: path.resolve(smokeAppRoot) === repositoryRoot ? 'source' : 'packaged',
    uiSourceFingerprintStart,
    uiSourceFingerprintEnd,
    settingsInteractionEvidence,
    generatedAt: new Date().toISOString(),
    passed: !failure && result?.result === 'pass' && coldStartResult?.coldStartSavedModelVerified === true
      && coldStartResult?.coldStartStartupParametersVerified === true
      && coldStartResult?.coldStartNoProjectsVerified === true && localeSmokeResult?.passed === true && startupFailureLogged
      && packagedDiagnosticsBundle && packagedWorkflowDiagnosis && temporaryDataCleanup
      && customConfigLoaded && defaultConfigUntouched,
    packagedDiagnosticsBundle,
    coldStartSavedModelVerified: coldStartResult?.coldStartSavedModelVerified ?? false,
    coldStartStartupParametersVerified: coldStartResult?.coldStartStartupParametersVerified ?? false,
    coldStartNoProjectsVerified: coldStartResult?.coldStartNoProjectsVerified ?? false,
    coldStartWindowReadyVerified: coldStartResult?.coldStartWindowReadyVerified ?? false,
    coldStartRelaunchVerified: coldStartResult?.coldStartRelaunchVerified ?? false,
    coldStartSplashVerified: coldStartResult?.coldStartSplashVerified ?? false,
    coldStartCloseGuardVerified: coldStartResult?.coldStartCloseGuardVerified ?? false,
    packagedWorkflowDiagnosis,
    startupFailureLogged,
    startupFailureExitCode: startupFailureExitCode ?? null,
    startupFailureDefaultPathUsed,
    startupFailureLogPath,
    startupFailureLog,
    selectedConfigPath: customConfigPath,
    selectedConfigLoaded: customConfigLoaded,
    defaultConfigUntouched,
    operationCoverage: result ? createGuiSmokeSummary(result).operationCoverage : null,
    crossLocaleOperationCoverage: result ? createGuiSmokeSummary(result).crossLocaleOperationCoverage : null,
    englishLocaleOperationCoverage: result?.englishLocaleSmoke?.operationCoverage
      ? createGuiSmokeSummary({ result: 'pass', englishLocaleSmoke: result.englishLocaleSmoke }).englishLocale.operationCoverage
      : null,
    operation: '表示中のRendererからテーマ、MCP設定保存・tools/list・個別承認付きtools/call・OAuth接続・拒否・中止・未検証結果表示、作業プロフィール管理・カード/Skills取込・既定・セッション選択、Quick Request、Prompt Manager取込・共通プロンプト履歴、回答改訂、補完候補の編集・取消・下書き追加、会話翻訳・読み上げ・一時/サイドチャット・export/import、複数会話選択、モデル本体・音声認識・Embeddingモデル選択と共有フォルダー制約・永続化、プリセットCRUD/外部JSON reviewと取込・検索、Project/Session、コマンド規則・承認、Fake Role Workflow、永続化を確認する。さらにEnglish interface_languageで実Windowの静的/動的表示と最小幅配置を確認する',
    roleExecutionPort: result?.roleExecutionPort ?? null,
    runtime: result ? {
      platform: result.platform,
      electron: result.electronVersion,
      node: result.nodeVersion,
      chromium: result.chromiumVersion,
    } : null,
    electronLaunchContext: {
      runnerExecutable: process.execPath,
      runnerVersion: process.version,
      runnerPid: process.pid,
      runnerParentPid: process.ppid,
      runnerWorkingDirectory: process.cwd(),
      runnerLifecycle: process.env.npm_lifecycle_event ?? null,
      nodeOptionsPresent: Boolean(process.env.NODE_OPTIONS),
      electronRunAsNode: process.env.ELECTRON_RUN_AS_NODE === '1',
      electronExecutable,
      electronArguments,
      electronChildPid,
      electronExitCode: childExit?.code ?? null,
      electronExitSignal: childExit?.signal ?? null,
      startupLogCaptured: Boolean(startupLog),
      chromiumLogCaptured: Boolean(chromiumLog),
    },
    observed: result ? {
      englishLocaleSmoke: result.englishLocaleSmoke,
      jsonRepairCancelShown: result.jsonRepairCancelShown,
      jsonRepairCancelPreservedOriginal: result.jsonRepairCancelPreservedOriginal,
      jsonRepairApprovalShown: result.jsonRepairApprovalShown,
      jsonRepairProposalExplained: result.jsonRepairProposalExplained,
      jsonRepairAppliedAndReloaded: result.jsonRepairAppliedAndReloaded,
      jsonRepairBackupPreservedOriginal: result.jsonRepairBackupPreservedOriginal,
      jsonRepairCompletionAnnounced: result.jsonRepairCompletionAnnounced,
      conversationImported: result.conversationImported,
      importedCandidateTranscriptOnly: result.importedCandidateTranscriptOnly,
      chatGptZipImported: result.chatGptZipImported,
      chatGptZipCancelShown: result.chatGptZipCancelShown,
      chatGptZipCancelPreservedSessions: result.chatGptZipCancelPreservedSessions,
      chatGptZipChoiceShown: result.chatGptZipChoiceShown,
      chatGptZipChoiceSelected: result.chatGptZipChoiceSelected,
      chatGptZipImportedSessionId: result.chatGptZipImportedSessionId,
      settingsToggleKeyboard: result.settingsToggleKeyboard,
      sessionSearchKeyboard: result.sessionSearchKeyboard,
      composerFocusKeyboard: result.composerFocusKeyboard,
      markdownKeyboardShortcuts: result.markdownKeyboardShortcuts,
      ctrlEnterKeyboardSubmit: result.ctrlEnterKeyboardSubmit,
      emojiPickerAccessibleAndNonSending: result.emojiPickerAccessibleAndNonSending,
      emojiPickerClosePreservesDraftAndFocus: result.emojiPickerClosePreservesDraftAndFocus,
      followUpSuggestionsOperation: result.followUpSuggestionsOperation,
      newSessionDraftCancelPreserved: result.newSessionDraftCancelPreserved,
      newSessionKeyboardCreated: result.newSessionKeyboardCreated,
      windowVisible: result.visible,
      layoutPreviewPaths,
      layoutSamples: result.layoutSamples,
      sharedHoverLayouts: result.sharedHoverLayouts,
      longProjectLabelLayout: result.longProjectLabelLayout,
      longSessionLabel: result.longSessionLabel,
      settingsTabLayout: result.settingsTabLayout,
      settingsTabLayoutEnglish: localeSmokeResult?.settingsTabLayout,
      settingsLayoutVariants: result.settingsLayoutVariants,
      settingsLayoutVariantsEnglish: localeSmokeResult?.settingsLayoutVariants,
      contextMenuLayouts: result.contextMenuLayouts,
      dialogTextLayout: { expectedIds: result.expectedDialogIds,
        samples: result.dialogOpenSamples.map(({ dialogId, viewport, textLayout }) => ({ dialogId, viewport, textLayout })),
        zoomSamples: result.zoomDialogOpenSamples.map(({ dialogId, viewport, textLayout }) => ({ dialogId, viewport, textLayout })),
        scrollSamples: result.dialogScrollTextSamples },
      layoutEvaluation: result.layoutEvaluation,
      searchInputLayoutEvaluation: result.searchInputLayoutEvaluation,
      dialogLayoutSamples: result.dialogLayoutSamples,
      dialogLayoutEvaluation: result.dialogLayoutEvaluation,
      zoomEvaluation: localeSmokeResult?.zoomEvaluation,
      zoomSessionRowEvaluation: localeSmokeResult?.zoomSessionRowEvaluation,
      projectRowRendered: result.rowRendered,
      inputCleared: result.inputCleared,
      focusReturned: result.inputFocused,
      statusAnnounced: result.statusLive,
      preloadBridgeAvailable: result.bridgeReady,
      themeSelectionSaved: result.themeSelectionSaved,
      themeRendered: result.themeRendered,
      themeSelectionPersisted: result.themeSelectionPersisted,
      displaySettingsSaved: result.displaySettingsSaved,
      settingsSearchWorks: result.settingsSearchWorks,
      settingsSearchMcpTokenOpened: result.settingsSearchMcpTokenOpened,
      settingsSearchGenericTokenDisambiguated: result.settingsSearchGenericTokenDisambiguated,
      settingsSearchConnectionProfileOpened: result.settingsSearchConnectionProfileOpened,
      settingsSearchLabelRoutesPassed: result.settingsSearchLabelRoutesPassed,
      settingsSearchLabelRoutes: result.settingsSearchLabelRoutes,
      settingsSearchScrollRestored: result.settingsSearchScrollRestored,
      settingsSearchInitialScrollTop: result.settingsSearchInitialScrollTop,
      settingsSearchFinalScrollTop: result.settingsSearchFinalScrollTop,
      settingsSearchTargetsReachable: result.settingsSearchTargetsReachable,
      settingsSearchPlacements: result.settingsSearchPlacements,
      sessionSearchKeyboard: result.sessionSearchKeyboard,
      newSessionCancelStayedInSettings: result.newSessionCancelStayedInSettings,
      mcpBearerSavedInVisibleUi: result.mcpBearerSavedInVisibleUi,
      mcpBearerEncryptedWithoutPlaintext: result.mcpBearerEncryptedWithoutPlaintext,
      mcpBearerDeletedInVisibleUi: result.mcpBearerDeletedInVisibleUi,
      mcpOAuthAuthorizationPageOpened: result.mcpOAuthAuthorizationPageOpened,
      mcpOAuthCallbackValidated: result.mcpOAuthCallbackValidated,
      mcpOAuthConnectedInVisibleUi: result.mcpOAuthConnectedInVisibleUi,
      mcpOAuthEncryptedWithoutPlaintext: result.mcpOAuthEncryptedWithoutPlaintext,
      mcpOAuthDisconnectDialogShown: result.mcpOAuthDisconnectDialogShown,
      mcpOAuthDisconnectCancelPreservedGrant: result.mcpOAuthDisconnectCancelPreservedGrant,
      mcpOAuthRefreshAndAccessRevoked: result.mcpOAuthRefreshAndAccessRevoked,
      mcpOAuthDisconnectedInVisibleUi: result.mcpOAuthDisconnectedInVisibleUi,
      mcpOAuthEncryptedCredentialDeleted: result.mcpOAuthEncryptedCredentialDeleted,
      openApiSettingsSaved: result.openApiSettingsSaved,
      openApiServerSwitchClearedStaleState: result.openApiServerSwitchClearedStaleState,
      openApiCredentialIsolatedByServer: result.openApiCredentialIsolatedByServer,
      openApiRediscoveredOnOriginalServer: result.openApiRediscoveredOnOriginalServer,
      visibleControlsHaveAccessibleNames: result.visibleControlsHaveAccessibleNames,
      accessibleNameAudit: result.accessibleNameAudit,
      visibleTextContrastPasses: result.visibleTextContrastPasses,
      colorContrastAudit: result.colorContrastAudit,
      openApiRequiredFieldRejected: result.openApiRequiredFieldRejected,
      openApiOperationsDiscovered: result.openApiOperationsDiscovered,
      openApiCredentialSavedInVisibleUi: result.openApiCredentialSavedInVisibleUi,
      openApiCredentialEncryptedWithoutPlaintext: result.openApiCredentialEncryptedWithoutPlaintext,
      openApiCredentialSent: result.openApiCredentialSent,
      openApiResultDisplayed: result.openApiResultDisplayed,
      openApiResultInsertedOnlyAfterSelection: result.openApiResultInsertedOnlyAfterSelection,
      openApiResultDidNotSendConversation: result.openApiResultDidNotSendConversation,
      openApiCredentialDeleteDialogSafe: result.openApiCredentialDeleteDialogSafe,
      openApiCredentialDeletedInVisibleUi: result.openApiCredentialDeletedInVisibleUi,
      webSettingsSaved: result.webSettingsSaved,
      webSearchResultsDisplayed: result.webSearchResultsDisplayed,
      webPageReadAllowedForSingleSelection: result.webPageReadAllowedForSingleSelection,
      webPagePreviewedAndExplicitlyInserted: result.webPagePreviewedAndExplicitlyInserted,
      webPageInsertionDidNotSendConversation: result.webPageInsertionDidNotSendConversation,
      webSearchReferencesInsertedExplicitly: result.webSearchReferencesInsertedExplicitly,
      webSearchReferenceInsertionDidNotSendConversation: result.webSearchReferenceInsertionDidNotSendConversation,
      mediaCaptionPromptForwarded: result.mediaCaptionPromptForwarded,
      transcriptionLanguageForwarded: result.transcriptionLanguageForwarded,
      coreWorkflowSettingUpdated: result.coreWorkflowSettingUpdated,
      projectRenamed: result.projectRenamed,
      projectDefaultReferenceUpdated: result.projectDefaultReferenceUpdated,
      projectDeleteDialogOpened: result.projectDeleteDialogOpened,
      projectDeleteTargetUnselected: result.projectDeleteTargetUnselected,
      projectDeleteTargetAndIrreversibilityExplained: result.projectDeleteTargetAndIrreversibilityExplained,
      projectDeleteCancelFocused: result.projectDeleteCancelFocused,
      projectDeleteDialogGeometryValid: result.projectDeleteDialogGeometryValid,
      projectDeleteCancelPreservedProjectAndSession: result.projectDeleteCancelPreservedProjectAndSession,
      projectDeleteCancelRestoredFocus: result.projectDeleteCancelRestoredFocus,
      projectDeleteConfirmationRefocusedCancel: result.projectDeleteConfirmationRefocusedCancel,
      projectDeletedOnlyTarget: result.projectDeletedOnlyTarget,
      projectDeletePreservedOtherProjectSession: result.projectDeletePreservedOtherProjectSession,
      projectDeleteSuccessAnnounced: result.projectDeleteSuccessAnnounced,
      projectDeleteUiEvidence: result.projectDeleteUiEvidence,
      renameFocusReturned: result.renameFocusReturned,
      renameEscapeCancelled: result.renameEscapeCancelled,
      sessionCreated: result.sessionCreated,
      sessionSelected: result.sessionSelected,
      sessionTagsUpdated: result.sessionTagsUpdated,
      projectNameSearchHidesUnmatched: result.projectNameSearchHidesUnmatched,
      projectNameSearchShowsMatch: result.projectNameSearchShowsMatch,
      sessionTitleSearchShowsMatch: result.sessionTitleSearchShowsMatch,
      sessionTitleSearchHidesUnmatched: result.sessionTitleSearchHidesUnmatched,
      promptPresetReviewShown: result.promptPresetReviewShown,
      promptPresetCancelPreservedCatalog: result.promptPresetCancelPreservedCatalog,
      promptPresetSaveConfirmedInUi: result.promptPresetSaveConfirmedInUi,
      promptPresetReviewedContentSaved: result.promptPresetReviewedContentSaved,
      promptPresetSessionTargetPreviewed: result.promptPresetSessionTargetPreviewed,
      mstyPromptReviewShown: result.mstyPromptReviewShown,
      mstyPromptCancelPreservedCatalog: result.mstyPromptCancelPreservedCatalog,
      mstyPromptSaveConfirmedInUi: result.mstyPromptSaveConfirmedInUi,
      mstyPromptSystemPersisted: result.mstyPromptSystemPersisted,
      knowledgeNoteEditPreviewShown: result.knowledgeNoteEditPreviewShown,
      knowledgeNoteEditCancelPreserved: result.knowledgeNoteEditCancelPreserved,
      knowledgeNoteImportPreviewShown: result.knowledgeNoteImportPreviewShown,
      knowledgeNoteSavedInUi: result.knowledgeNoteSavedInUi,
      knowledgeNotePersisted: result.knowledgeNotePersisted,
      knowledgeWorldInfoPreviewShown: result.knowledgeWorldInfoPreviewShown,
      knowledgeWorldInfoPersisted: result.knowledgeWorldInfoPersisted,
      knowledgeCharacterCardJsonPreviewShown: result.knowledgeCharacterCardJsonPreviewShown,
      knowledgeCharacterCardJsonCancelPreserved: result.knowledgeCharacterCardJsonCancelPreserved,
      knowledgeCharacterCardJsonPersisted: result.knowledgeCharacterCardJsonPersisted,
      knowledgePdfPreviewShown: result.knowledgePdfPreviewShown,
      knowledgePdfPersisted: result.knowledgePdfPersisted,
      knowledgeCharacterBookPreviewShown: result.knowledgeCharacterBookPreviewShown,
      knowledgeCharacterBookPersisted: result.knowledgeCharacterBookPersisted,
      mstyQuickRequestPersisted: result.mstyQuickRequestPersisted,
      mstyQuickRequestInsertedWithoutSending: result.mstyQuickRequestInsertedWithoutSending,
      mstyRefinementPersisted: result.mstyRefinementPersisted,
      promptPresetPersistedComponentIds: result.promptPresetPersistedComponentIds,
      quickRequestImportPreviewShown: result.quickRequestImportPreviewShown,
      quickRequestImportCancelPreservedCatalog: result.quickRequestImportCancelPreservedCatalog,
      quickRequestPersisted: result.quickRequestPersisted,
      quickRequestPersistedAfterProjectRename: result.quickRequestPersistedAfterProjectRename,
      quickRequestPickerOpened: result.quickRequestPickerOpened,
      quickRequestVariableDialogOpened: result.quickRequestVariableDialogOpened,
      quickRequestVariableCancelPreservedDraft: result.quickRequestVariableCancelPreservedDraft,
      quickRequestDraftInsertedWithoutSending: result.quickRequestDraftInsertedWithoutSending,
      personalMemoryManagementSaved: result.personalMemoryManagementSaved,
      personalMemoryManagementCancelPreserved: result.personalMemoryManagementCancelPreserved,
      personalMemoryCancelFocusReturned: result.personalMemoryCancelFocusReturned,
      personalMemoryCandidateFound: result.personalMemoryCandidateFound,
      personalMemoryCancelPreservedDraft: result.personalMemoryCancelPreservedDraft,
      personalMemoryInsertedWithoutSending: result.personalMemoryInsertedWithoutSending,
      personalMemoryCatalogPersisted: result.personalMemoryCatalogPersisted,
      agentProfileCatalogSaved: result.agentProfileCatalogSaved,
      structuredStateAccepted: result.structuredStateAccepted,
      agentProfileCancelPreservedCatalog: result.agentProfileCancelPreservedCatalog,
      projectProfileControlsReachable: result.projectProfileControlsReachable,
      projectProfileLayoutValid: result.projectProfileLayoutValid,
      projectProfileLayout: result.projectProfileLayout,
      projectAgentProfileInitiallyHidden: result.projectAgentProfileInitiallyHidden,
      sessionProfileControlsReachable: result.sessionProfileControlsReachable,
      sessionProfileLayoutValid: result.sessionProfileLayoutValid,
      sessionProfileLayout: result.sessionProfileLayout,
      projectAgentProfileSaved: result.projectAgentProfileSaved,
      sessionProfileSelected: result.sessionProfileSelected,
      sessionProfileNoneSuppressesDefault: result.sessionProfileNoneSuppressesDefault,
      sessionProfileInheritsProjectDefault: result.sessionProfileInheritsProjectDefault,
      agentProfilePromptReachedWorkflow: result.agentProfilePromptReachedWorkflow,
      cardImportExcludedFieldsShown: result.cardImportExcludedFieldsShown,
      cardImportCancelPreservedCatalog: result.cardImportCancelPreservedCatalog,
      cardImportSaved: result.cardImportSaved,
      skillsImportSummaryShown: result.skillsImportSummaryShown,
      skillImportSaved: result.skillImportSaved,
      responseRefinementDialogOpened: result.responseRefinementDialogOpened,
      responseRefinementCancelFocused: result.responseRefinementCancelFocused,
      responseRefinementCancelledWithoutSave: result.responseRefinementCancelledWithoutSave,
      responseRefinementPreviewShown: result.responseRefinementPreviewShown,
      conversationTranslationVisible: result.conversationTranslationVisible,
      translationRequestUsedLocalCompletion: result.translationRequestUsedLocalCompletion,
      temporaryChatVisible: result.temporaryChatVisible,
      sideChatVisible: result.sideChatVisible,
      temporaryChatPreservedConversation: result.temporaryChatPreservedConversation,
      temporaryChatPreservedSessionState: result.temporaryChatPreservedSessionState,
      temporaryChatDidNotStartWorkflow: result.temporaryChatDidNotStartWorkflow,
      temporaryChatContextReachedLocalModel: result.temporaryChatContextReachedLocalModel,
      promptVersionVisible: result.promptVersionVisible,
      promptVersionSaved: result.promptVersionSaved,
      promptVersionRestored: result.promptVersionRestored,
      promptVersionPersisted: result.promptVersionPersisted,
      projectPromptVersionVisible: result.projectPromptVersionVisible,
      projectPromptVersionSaved: result.projectPromptVersionSaved,
      projectPromptVersionRestored: result.projectPromptVersionRestored,
      projectPromptVersionPersisted: result.projectPromptVersionPersisted,
      narrationActionsRendered: result.narrationActionsRendered,
      narrationVoiceCount: result.narrationVoiceCount,
      narrationStarted: result.narrationStarted,
      narrationStopped: result.narrationStopped,
      responseRefinementSaved: result.responseRefinementSaved,
      responseCandidateSelectionRestored: result.responseCandidateSelectionRestored,
      modelComparisonCandidatesSaved: result.modelComparisonCandidatesSaved,
      modelComparisonCancelPreservedState: result.modelComparisonCancelPreservedState,
      modelComparisonSnapshotSelectedAndRestored: result.modelComparisonSnapshotSelectedAndRestored,
      modelComparisonOriginalReselected: result.modelComparisonOriginalReselected,
      responseRefinementPreservedReporter: result.responseRefinementPreservedReporter,
      responseRefinementSnapshotReferencePersisted: result.responseRefinementSnapshotReferencePersisted,
      conversationExportCopied: result.conversationExportCopied,
      conversationExportFileSaved: result.conversationExportFileSaved,
      conversationExportAllFileFormatsSaved: result.conversationExportAllFileFormatsSaved,
      conversationExportSaveFileResults: result.conversationExportSaveFileResults,
      conversationExportSaveCancelled: result.conversationExportSaveCancelled,
      conversationExportFormatResults: result.conversationExportFormatResults,
      conversationImported: result.conversationImported,
      chatGptZipImported: result.chatGptZipImported,
      chatGptZipCancelShown: result.chatGptZipCancelShown,
      chatGptZipCancelPreservedSessions: result.chatGptZipCancelPreservedSessions,
      chatGptZipChoiceShown: result.chatGptZipChoiceShown,
      chatGptZipChoiceSelected: result.chatGptZipChoiceSelected,
      chatGptZipImportedSessionId: result.chatGptZipImportedSessionId,
      conversationImportChoiceShown: result.conversationImportChoiceShown,
      conversationImportChoiceSelected: result.conversationImportChoiceSelected,
      importedSessionId: result.importedSessionId,
      importedSessionTags: result.importedSessionTags,
      importedSessionPinned: result.importedSessionPinned,
      importedSessionArchived: result.importedSessionArchived,
      selectedSessionRetained: result.selectedSessionRetained,
      branchSessionCreated: result.branchSessionCreated,
      commandPolicyLoadedAndSaved: result.commandPolicyLoadedAndSaved,
      commandPolicyPersisted: result.commandPolicyPersisted,
      modelSettingsLoaded: result.modelSettingsLoaded,
      modelInventoryLoaded: result.modelInventoryLoaded,
      mainInventorySelectionSaved: result.mainInventorySelectionSaved,
      transcriptionInventorySelectionSaved: result.transcriptionInventorySelectionSaved,
      embeddingInventorySelectionSaved: result.embeddingInventorySelectionSaved,
      embeddingInventoryClearSaved: result.embeddingInventoryClearSaved,
      embeddingInventoryRestored: result.embeddingInventoryRestored,
      modelInventoryRefreshWorked: result.modelInventoryRefreshWorked,
      modelSettingsSaved: result.modelSettingsSaved,
      koboldcppMainModelSelected: result.koboldcppModelFileSelected,
      koboldcppTranscriptionModelSelected: result.koboldcppTranscriptionModelSelected,
      koboldcppEmbeddingModelSelected: result.koboldcppEmbeddingModelSelected,
      koboldcppMainModelPersisted: result.koboldcppModelFilePersisted,
      koboldcppTranscriptionModelPersisted: result.koboldcppTranscriptionModelPersisted,
      koboldcppEmbeddingModelPersisted: result.koboldcppEmbeddingModelPersisted,
      modelParameterPresetsLoaded: result.modelParameterPresetsLoaded,
      modelParameterPresetApplied: result.modelParameterPresetApplied,
      modelParameterPresetCreated: result.modelParameterPresetCreated,
      modelParameterPresetSaved: result.modelParameterPresetSaved,
      modelParameterPresetRenamed: result.modelParameterPresetRenamed,
      modelParameterPresetDeleteDialogOpened: result.modelParameterPresetDeleteDialogOpened,
      modelParameterPresetDeleteCancelFocused: result.modelParameterPresetDeleteCancelFocused,
      modelParameterPresetDeleteCancelled: result.modelParameterPresetDeleteCancelled,
      modelParameterPresetDeleted: result.modelParameterPresetDeleted,
      modelParameterPresetDeleteFallbackApplied: result.modelParameterPresetDeleteFallbackApplied,
      modelParameterPresetImportDialogOpened: result.modelParameterPresetImportDialogOpened,
      modelParameterPresetImportCancelFocused: result.modelParameterPresetImportCancelFocused,
      modelParameterPresetImportCancelled: result.modelParameterPresetImportCancelled,
      modelParameterPresetImported: result.modelParameterPresetImported,
      modelParameterPresetImportBlockedWhileDirty: result.modelParameterPresetImportBlockedWhileDirty,
      modelProfileSwitched: result.modelProfileSwitched,
      modelProfileCrud: result.modelProfileCrud,
      modelProfileEndpointPathsRoundTrip: result.modelProfileEndpointPathsRoundTrip,
      modelProfileEndpointFieldsLayout: result.modelProfileEndpointFieldsLayout,
      modelProfileEndpointFieldsGeometry: result.modelProfileEndpointFieldsGeometry,
      modelProfileCreated: result.modelProfileCreated,
      modelProfileEdited: result.modelProfileEdited,
      modelProfileEditStatus: result.modelProfileEditStatus,
      modelProfileDeleteEnabled: result.modelProfileDeleteEnabled,
      modelProfileDeleteDialogOpened: result.modelProfileDeleteDialogOpened,
      modelProfileDeleteCancelFocused: result.modelProfileDeleteCancelFocused,
      modelProfileDeleteCancelled: result.modelProfileDeleteCancelled,
      modelProfileDeleted: result.modelProfileDeleted,
      modelProfilesPersisted: result.modelProfilesPersisted,
      modelSettingsPersisted: result.modelSettingsPersisted,
      commandApprovalSaved: result.commandApprovalSaved,
      commandApprovalInvalidatedByPolicyChange: result.commandApprovalInvalidated,
      commandApprovalPersisted: result.commandApprovalPersisted,
      conversationSaved: result.conversationSaved,
      explicitReferenceSelected: result.explicitReferenceSelected,
      explicitReferencePersisted: result.explicitReferencePersisted,
      explicitReferenceRendered: result.explicitReferenceRendered,
      explicitReferenceComposerCleared: result.explicitReferenceComposerCleared,
      explicitReferenceReachedRole: result.explicitReferenceReachedRole,
      workspaceMediaSelected: result.workspaceMediaSelected,
      workspaceMediaPersisted: result.workspaceMediaPersisted,
      workspaceMediaRendered: result.workspaceMediaRendered,
      workspaceMediaComposerCleared: result.workspaceMediaComposerCleared,
      workspaceMediaReachedRole: result.workspaceMediaReachedRole,
      workflowExecuted: result.workflowExecuted,
      reporterAnswerSaved: result.reporterAnswerSaved,
      workspaceArtifactPreviewReadback: result.workspaceArtifactPreviewReadback,
      responseCandidateFavoriteSaved: result.responseCandidateFavoriteSaved,
      responseCandidateFavoriteFocusReturned: result.responseCandidateFavoriteFocusReturned,
      roleResultsRendered: result.roleResultsRendered,
      conversationWorkflowCollapsed: result.conversationWorkflowCollapsed,
      importedSessionSelectedAndRendered: result.importedSessionSelectedAndRendered,
      conversationRendered: result.conversationRendered,
      expandedComposerOperation: result.expandedComposerOperation,
      textComparisonOperation: result.textComparisonOperation,
      promptAutocompleteOperation: result.promptAutocompleteOperation,
      followUpSuggestionsOperation: result.followUpSuggestionsOperation,
      promptAutocompleteRequestSafe: result.promptAutocompleteRequestSafe,
      conversationInputCleared: result.conversationInputCleared,
      conversationFocusReturned: result.conversationFocusReturned,
      sessionPreservedAfterProjectRename: result.sessionPreservedAfterProjectRename,
      sessionWorkspaceRelativePath: result.sessionWorkspaceRelativePath,
      projectPersistedAndReloaded: result.persisted,
    } : null,
    childExitCode: childExit?.code ?? null,
    temporaryDataCleanup,
    failureType: failure?.name ?? null,
    failureDetail: failure?.message ?? null,
    childStdout,
    childStderr,
    startupLog,
    chromiumLog,
  };
  const evidenceSource = `${JSON.stringify(evidenceReport, null, 2)}\n`;
  await writeFile(evidencePath, evidenceSource, { encoding: 'utf8', flag: 'wx' });
  if (!failure && !(result?.result === 'pass' && temporaryDataCleanup && customConfigLoaded
      && defaultConfigUntouched && startupFailureLogged)) {
    failure = new Error('Electron GUI smoke failed: incomplete acceptance conditions ' + JSON.stringify({
      result: result?.result ?? null, temporaryDataCleanup, customConfigLoaded, defaultConfigUntouched, startupFailureLogged,
    }));
  }
  if (!failure && result?.result === 'pass' && temporaryDataCleanup && customConfigLoaded && defaultConfigUntouched
      && startupFailureLogged) {
    result.startupFailureLogged = startupFailureLogged;
    result.coldStartSavedModelVerified = coldStartResult?.coldStartSavedModelVerified === true;
    result.configResetVerified = configResetRelaunchExited;
    if (!result.configResetVerified) throw new Error('設定初期化後の再起動を確認できませんでした。');
    result.coldStartNoProjectsVerified = coldStartResult?.coldStartNoProjectsVerified === true;
    result.coldStartWindowReadyVerified = coldStartResult?.coldStartWindowReadyVerified === true;
    result.coldStartRelaunchVerified = coldStartResult?.coldStartRelaunchVerified === true && coldRelaunchExited;
    result.coldStartSplashVerified = coldStartResult?.coldStartSplashVerified === true;
    result.coldStartCloseGuardVerified = coldStartResult?.coldStartCloseGuardVerified === true;
    result.structuredStateRestartVerified = coldStartResult?.structuredStateRestartVerified === true;
    result.startupFailureExitCode = startupFailureExitCode;
    result.startupFailureDefaultPathUsed = startupFailureDefaultPathUsed;
    result.startupFailureLogPath = startupFailureLogPath;
    const summary = createGuiSmokeSummary(result);
    guiCheckCounts = summarizeGuiCheckEvidence(summary.checks);
    if (summary.checks.failed.some(name => name.startsWith('sessionProfile'))) {
      console.error('GUI smoke profile layout diagnostics:' + JSON.stringify({
        reachable: result.sessionProfileControlsReachable, layout: result.sessionProfileLayout,
        none: result.sessionProfileNoneSuppressesDefault
      }));
    }
    if (summary.checks.failed.length > 0) {
      throw new Error(`GUI smoke failed required checks: ${summary.checks.failed.join(', ')}`);
    }
    if (summary.sessionHoverPreview !== true) {
      throw new Error(`GUI smoke session hover preview gate failed: ${JSON.stringify({
        passed: result.sessionHoverPreviewPassed === true,
        details: result.sessionHoverPreviewDetails ?? null,
      })}`);
    }
    if (summary.projectSessionRowHover !== true) {
      throw new Error(`GUI smoke row hover gate failed: ${JSON.stringify(result.projectSessionRowHoverDetails ?? null)}`);
    }
    if (summary.sharedHoverLayouts !== true) throw new Error('Shared hover layout evidence is incomplete.');
    if (summary.conversationQuoteInsertion !== true) {
      throw new Error(`GUI smoke conversation quote gate failed: ${JSON.stringify({
        passed: result.conversationQuotePassed === true,
        details: result.conversationQuoteDetails ?? null,
      })}`);
    }
    if (summary.conversationMarkdownRendering !== true) {
      throw new Error('GUI smoke conversation Markdown gate failed.');
    }
    console.log(`Conversation Markdown rendering gate: ${summary.conversationMarkdownRendering}`);
    summary.selectedConfigLoaded = customConfigLoaded;
    summary.defaultConfigUntouched = defaultConfigUntouched;
    const consoleSummary = process.env.ATARAXIA_STREAM_GUI_SMOKE_TRACE === '1'
      ? summary : createGuiSmokeConsoleSummary(summary);
    if (process.env.ATARAXIA_SAVE_UI_RENDER_EVIDENCE === '1') {
      const { assessUiRenderEvidence, saveUiRenderEvidence } = await import('../scripts/audit-ui-render-evidence.js');
      assessUiRenderEvidence(evidenceReport, uiSourceFingerprintEnd);
      const saved = await saveUiRenderEvidence(evidenceReport, evidenceSource, repositoryRoot);
      console.log(`UI_RENDER_EVIDENCE:${saved}`);
    }
    // 途中の Chromium 出力が改行で終わらない場合も結果行を独立させる。
    console.log('\nPASS: ' + JSON.stringify(consoleSummary));
    if (process.env.ATARAXIA_STREAM_GUI_SMOKE_TRACE === '1') {
      console.log(`PROFILE_LAYOUT: ${JSON.stringify(summary.modelProfileEndpointFields)}`);
    }
    console.log(`Evidence: ${evidencePath}`);
  }
} catch (evidenceError) {
  failure = new AggregateError([failure, evidenceError].filter(Boolean),
    `Could not preserve GUI smoke evidence: ${evidenceError.message}`);
}

if (failure) {
  if (childExit && childExit.code !== 0) {
    failure = new Error(formatElectronSmokeFailure({ code: childExit.code, signal: childExit.signal,
      stdout: childStdout, stderr: childStderr, startupLog, chromiumLog }), { cause: failure });
  }
  console.error(failure);
  process.exitCode = 1;
}

if (waitManifest && !failure && result?.result === 'pass' && temporaryDataCleanup && process.exitCode !== 1) {
  const current = await createGuiWaitTraceManifest(repositoryRoot);
  if (current.populationSha256 !== waitManifest.populationSha256 || current.filesSha256 !== waitManifest.filesSha256
      || waitTraceOverflow) throw new Error('GUI待機診断中に対象が変更されたか、出力が上限を超えました。');
  const trace = summarizeGuiWaitTrace(waitTraceLines.join('\n'), waitManifest);
  if (trace.dropped || !trace.observedKeys.length) throw new Error('GUI待機診断の観測が不完全です。');
  const directory = path.join(repositoryRoot, 'runtime', 'gui-wait-traces');
  await mkdir(directory, { recursive: true });
  if (await realpath(directory) !== directory) throw new Error('GUI待機診断の出力先が不正です。');
  const report = path.join(directory, 'trace-' + randomUUID() + '.json');
  await writeFile(report, JSON.stringify({ ...trace, smokePassed: true, platform: process.platform,
    node: process.version, recordedAt: new Date().toISOString() }), { flag: 'wx' });
  console.log('GUI_WAIT_TRACE_RESULT:' + JSON.stringify({ report, observed: trace.observedKeys.length,
    unobserved: trace.unobservedLocations }));
}

const observationElapsed = Math.round(performance.now() - observationStarted);
const performanceRecordId = await savePerformanceRecord(repositoryRoot, {
  schema_version: 1, recorded_at: observationDate,
  context: performanceContext('gui-visible:all', process.env.ATARAXIA_PACKAGED_SMOKE === '1'
    ? 'electron-visible-packaged' : 'electron-visible-source'),
  checkout_ui_sha256: uiSourceFingerprintStart,
  status: failure || result?.result !== 'pass' ? 'failed' : 'passed',
  elapsed_ms: observationElapsed,
  system_busy_fraction: systemBusyFraction(systemBefore, readSystemCpuTimes()),
  resources: summarizeResourceObservation(resourcesBefore, readResourceSnapshot()),
  timed_out: smokeTimedOut,
  files: guiCheckCounts ? [{ file: 'gui/required-checks', elapsed_ms: observationElapsed,
    count: guiCheckCounts.tests, passed: guiCheckCounts.fail === 0 }] : [],
  counts: guiCheckCounts, details: extractSharedHoverTiming(result), shared_hover_counts: extractSharedHoverCounts(result),
});
if (!performanceRecordId) process.exitCode = 1;

