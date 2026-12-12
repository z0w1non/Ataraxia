import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { appendElectronSmokeOutput, buildElectronRuntimeSmokeArguments, buildElectronSmokeArguments, formatElectronSmokeFailure,
  summarizeGuiSmokeFailure } from '../electron-smoke-diagnostics.js';

test('runtime diagnostics keep secure defaults and apply only explicitly requested switches', () => {
  assert.deepEqual(buildElectronRuntimeSmokeArguments('app'), ['--enable-logging=stderr', 'app']);
  assert.deepEqual(buildElectronRuntimeSmokeArguments('app', { disableGpu: true, noSandbox: true, jitless: true }),
    ['--enable-logging=stderr', '--no-sandbox', '--disable-gpu', '--js-flags=--jitless', 'app']);
  assert.deepEqual(buildElectronRuntimeSmokeArguments('app', { jitless: true }),
    ['--enable-logging=stderr', '--js-flags=--jitless', 'app']);
});

test('runtime smoke minimizes its window after recording visibility and restores it for second-instance activation', async () => {
  const source = await readFile(new URL('../run-electron-runtime-smoke.js', import.meta.url), 'utf8');
  assert.match(source, /window\.showInactive\(\);\s*console\.log\(JSON\.stringify\(\{ runtimeSmoke: 'ready',[\s\S]*?window\.minimize\(\);/u,
    '初期Windowの可視結果を保存してから最小化し、待機中にデスクトップを占有しないでください');
  assert.match(source, /if \(window\?\.isMinimized\(\)\) window\.restore\(\);\s*window\?\.show\(\);\s*window\?\.focus\(\);[\s\S]*?second-instance-activated/u,
    '二重起動時は最小化を解除してから可視・focus状態を検査してください');
  assert.match(source, /secondInstanceActivated = activation\?\.visible === true && activation\?\.minimized === false/u,
    '最小化中ではなく二重起動通知後の復元可視性を受入れ条件にしてください');
  assert.match(source, /minimizedDuringIdle = primaryIdle\?\.minimized === true && independentIdle\?\.minimized === true/u,
    'Windows/macOSでは待機中の最小化状態を結果に記録してください');
  assert.match(source, /\['win32', 'darwin'\]\.includes\(process\.platform\) && !minimizedDuringIdle/u,
    '実Window managerがあるWindows/macOSでは最小化失敗を通さないでください');
});

test('GUI smoke keeps the Windows AppContainer sandbox enabled unless diagnostics explicitly override it', () => {
  assert.deepEqual(buildElectronSmokeArguments(['--enable-logging=stderr', '.', '--ataraxia-gui-smoke'], 'win32'),
    ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-logging=stderr', '.', '--ataraxia-gui-smoke']);
  assert.deepEqual(buildElectronSmokeArguments(['--enable-logging=stderr', '.', '--ataraxia-gui-smoke'], 'win32', true),
    ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--no-sandbox', '--enable-logging=stderr', '.', '--ataraxia-gui-smoke']);
  assert.deepEqual(buildElectronSmokeArguments(['--enable-logging=stderr', '.', '--ataraxia-gui-smoke'], 'linux'),
    ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-logging=stderr', '.', '--ataraxia-gui-smoke']);
});

test('GUI smoke enables Chromium fake media device and permission UI only for its explicit test process', () => {
  assert.deepEqual(buildElectronSmokeArguments(['--enable-logging=stderr', '.', '--ataraxia-gui-smoke'], 'win32'),
    ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-logging=stderr', '.', '--ataraxia-gui-smoke']);
  assert.deepEqual(buildElectronSmokeArguments(['--enable-logging=stderr', '.', '--ataraxia-gui-smoke'], 'linux'),
    ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-logging=stderr', '.', '--ataraxia-gui-smoke']);
});

test('keeps both child output streams when reporting an Electron startup failure', () => {
  const detail = formatElectronSmokeFailure({
    code: 7, stdout: 'renderer bootstrap marker', stderr: 'chromium startup marker',
  });
  assert.match(detail, /exited with 7/);
  assert.match(detail, /Child stdout:\nrenderer bootstrap marker/);
  assert.match(detail, /Child stderr:\nchromium startup marker/);
});

test('reports a signal when the child has no exit code and omits empty streams', () => {
  assert.equal(formatElectronSmokeFailure({ code: null, signal: 'SIGABRT' }),
    'Electron GUI smoke exited with SIGABRT.');
});

test('retains Chromium startup diagnostics with the exit status and child streams', () => {
  const detail = formatElectronSmokeFailure({ code: 0x80000003, chromiumLog: 'sandbox initialization diagnostic' });
  assert.match(detail, /exited with 2147483651/);
  assert.match(detail, /Chromium log:\nsandbox initialization diagnostic/);
});

test('retains the application startup log when Electron exits before the GUI smoke starts', () => {
  const detail = formatElectronSmokeFailure({ code: 0x80000003, startupLog: 'application-bootstrap-start' });
  assert.match(detail, /Application startup log:\napplication-bootstrap-start/);
});

test('extracts Reporter continuation diagnostics from application logs on a GUI smoke failure', () => {
  const log = '{"event":"gui-smoke-reporter-continuation-result","initiallyEnabled":false,"remoteAvailable":false}';
  const detail = formatElectronSmokeFailure({ code: 1, startupLog: log });
  assert.match(detail, /Reporter continuation diagnostic:.*"remoteAvailable":false/u);
});

test('extracts conversation translation diagnostics from application logs on a GUI smoke failure', () => {
  const log = JSON.stringify({ event: 'gui-smoke-conversation-translation-result', requestTranslation: { sourceShown: false } });
  const detail = formatElectronSmokeFailure({ code: 1, startupLog: log });
  assert.match(detail, /Conversation translation diagnostic:.*"sourceShown":false/u);
});

test('extracts Markdown DOM acceptance diagnostics from application logs on a GUI smoke failure', () => {
  const log = JSON.stringify({ event: 'gui-smoke-markdown-dom-result', passed: false, scriptCount: 1 });
  const detail = formatElectronSmokeFailure({ code: 1, startupLog: log });
  assert.match(detail, /Conversation Markdown DOM diagnostic:.*"scriptCount":1/u);
});

test('extracts failed interaction names from the structured GUI failure event', () => {
  const log = JSON.stringify({ event: 'gui-smoke-check-failed', details: { failedChecks: {
    modelSettingsSaved: false, sessionCreated: true, modelFieldsPersisted: false,
  } } });
  const detail = formatElectronSmokeFailure({ code: 1, startupLog: log });
  assert.ok(detail.includes('GUI smoke failed checks: modelSettingsSaved, modelFieldsPersisted'));
});

test('keeps Project and Session profile geometry when a GUI acceptance gate fails', () => {
  const log = JSON.stringify({ event: 'gui-smoke-check-failed', details: {
    failedChecks: { projectProfileControlsReachable: false },
    projectProfileLayout: { valid: false, placements: [{ name: 'select', reachable: false, scrollport: { height: 0 } }] },
    sessionProfileLayout: { valid: false, controlsDoNotOverlap: false },
  } });
  const detail = formatElectronSmokeFailure({ code: 1, startupLog: log });
  assert.match(detail, /Project Agent Profile diagnostic:.*"height":0/u);
  assert.match(detail, /Session Agent Profile diagnostic:.*"controlsDoNotOverlap":false/u);
});

test('extracts concise failed interaction names from GUI smoke diagnostics', () => {
  assert.equal(summarizeGuiSmokeFailure('renderer noise\nGUI smoke failed checks: sessionSelection, sessionRename\nstack'),
    'GUI smoke failed checks: sessionSelection, sessionRename');
  assert.equal(summarizeGuiSmokeFailure('Error: Electron GUI smoke exited with 1.\nChild stderr:\nError: locale view did not load\nstack'),
    'Error: locale view did not load');
  assert.equal(summarizeGuiSmokeFailure('Error: locale smoke timed out\nstack'), 'Error: locale smoke timed out');
  assert.equal(summarizeGuiSmokeFailure(''), '');
});

test('extracts the branch-navigation failure reason from the packaged GUI startup log', () => {
  const stderr = `Error: Electron GUI smoke exited with 1.\nApplication startup log:\n${JSON.stringify({
    event: 'gui-smoke-branch-navigation-failed', message: 'dialog did not become visible',
  })}`;
  assert.equal(summarizeGuiSmokeFailure(stderr), 'GUI smoke branch navigation failed: dialog did not become visible');
});

test('extracts the snapshot phase failure reason from the packaged GUI startup log', () => {
  const stderr = `Error: Electron GUI smoke exited with 1.\nApplication startup log:\n${JSON.stringify({
    event: 'gui-smoke-session-snapshot-failed', message: 'checkpoint list did not refresh',
  })}`;
  assert.equal(summarizeGuiSmokeFailure(stderr), 'GUI smoke session snapshot failed: checkpoint list did not refresh');
});

test('keeps a complete GUI result line larger than the former 1 MiB capture limit', () => {
  const output = `{"result":"pass","layoutSamples":[${' '.repeat(2 * 1024 * 1024)}]}`;
  const captured = appendElectronSmokeOutput('', output);
  assert.equal(captured, output);
  assert.ok(captured.includes('"result":"pass"'));
});
