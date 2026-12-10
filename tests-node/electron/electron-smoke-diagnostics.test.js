import test from 'node:test';
import assert from 'node:assert/strict';
import { appendElectronSmokeOutput, buildElectronRuntimeSmokeArguments, buildElectronSmokeArguments, formatElectronSmokeFailure,
  summarizeGuiSmokeFailure } from '../electron-smoke-diagnostics.js';

test('runtime diagnostics keep secure defaults and apply only explicitly requested switches', () => {
  assert.deepEqual(buildElectronRuntimeSmokeArguments('app'), ['--enable-logging=stderr', 'app']);
  assert.deepEqual(buildElectronRuntimeSmokeArguments('app', { disableGpu: true, noSandbox: true, jitless: true }),
    ['--enable-logging=stderr', '--no-sandbox', '--disable-gpu', '--js-flags=--jitless', 'app']);
  assert.deepEqual(buildElectronRuntimeSmokeArguments('app', { jitless: true }),
    ['--enable-logging=stderr', '--js-flags=--jitless', 'app']);
});

test('GUI smoke keeps the Windows AppContainer sandbox enabled unless diagnostics explicitly override it', () => {
  assert.deepEqual(buildElectronSmokeArguments(['--enable-logging=stderr', '.', '--ataraxia-gui-smoke'], 'win32'),
    ['--enable-logging=stderr', '.', '--ataraxia-gui-smoke']);
  assert.deepEqual(buildElectronSmokeArguments(['--enable-logging=stderr', '.', '--ataraxia-gui-smoke'], 'win32', true),
    ['--no-sandbox', '--enable-logging=stderr', '.', '--ataraxia-gui-smoke']);
  assert.deepEqual(buildElectronSmokeArguments(['--enable-logging=stderr', '.', '--ataraxia-gui-smoke'], 'linux'),
    ['--enable-logging=stderr', '.', '--ataraxia-gui-smoke']);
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

test('extracts concise failed interaction names from GUI smoke diagnostics', () => {
  assert.equal(summarizeGuiSmokeFailure('renderer noise\nGUI smoke failed checks: sessionSelection, sessionRename\nstack'),
    'GUI smoke failed checks: sessionSelection, sessionRename');
  assert.equal(summarizeGuiSmokeFailure('Error: Electron GUI smoke exited with 1.\nChild stderr:\nError: locale view did not load\nstack'),
    'Error: locale view did not load');
  assert.equal(summarizeGuiSmokeFailure('Error: locale smoke timed out\nstack'), 'Error: locale smoke timed out');
  assert.equal(summarizeGuiSmokeFailure(''), '');
});

test('keeps a complete GUI result line larger than the former 1 MiB capture limit', () => {
  const output = `{"result":"pass","layoutSamples":[${' '.repeat(2 * 1024 * 1024)}]}`;
  const captured = appendElectronSmokeOutput('', output);
  assert.equal(captured, output);
  assert.ok(captured.includes('"result":"pass"'));
});
