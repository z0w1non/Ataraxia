import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Electron package selects the application main process entrypoint', async () => {
  const manifest = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
  assert.equal(manifest.main, 'src/electron/bootstrap.js');
  assert.equal(manifest.license, 'MIT');
  assert.equal(manifest.scripts.postinstall, 'install-electron && node scripts/ensure-electron-windows-sandbox-access.js');
  assert.equal(manifest.scripts.test, 'node tests-node/run-test-and-prune.js');
  assert.equal(manifest.scripts['evidence:prune'], 'node tests-node/prune-evidence.js');
  assert.equal(manifest.scripts['evidence:prune:apply'], 'node tests-node/prune-evidence.js --apply');
  assert.equal(manifest.productName, 'Ataraxia');
  assert.equal(manifest.scripts['package:desktop'], 'node scripts/package-electron.js');
  assert.equal(manifest.scripts['diagnostics:collect'], 'node scripts/collect-diagnostics.js');
  assert.equal(manifest.scripts['workflow:diagnose'], 'node scripts/diagnose-workflow.js');
  assert.equal(manifest.scripts['smoke:packaged-electron'], 'node tests-node/run-smoke-and-prune.js run-packaged-electron-smoke.js');
  for (const [name, command] of Object.entries(manifest.scripts).filter(([name]) => name.startsWith('smoke:'))) {
    assert.match(command, /^node tests-node\/run-smoke-and-prune\.js run-[\w-]+\.js$/u, `${name} must prune generated evidence unless CI retains it`);
  }
});

test('the Electron bootstrap logs an application module evaluation failure and exits', async () => {
  const { bootstrapElectronMain } = await import('../../src/electron/bootstrap-runtime.js');
  const calls = [];
  const error = new Error('module evaluation failed');
  const succeeded = await bootstrapElectronMain({
    logger: { write: (...args) => calls.push(['write', ...args]), writeError: (...args) => calls.push(['error', ...args]) },
    processObject: { on: (...args) => calls.push(['on', ...args]) },
    app: { exit: (code) => calls.push(['exit', code]) },
    loadMain: async () => { throw error; },
  });

  assert.equal(succeeded, false);
  assert.equal(calls[0][0], 'on');
  assert.equal(calls.find((call) => call[0] === 'error')[1], 'application-bootstrap-failed');
  assert.equal(calls.find((call) => call[0] === 'error')[2], error);
  assert.deepEqual(calls.at(-1), ['exit', 1]);
});

test('packaged diagnostics command creates and reveals the ZIP without importing the main GUI', async () => {
  const { runDiagnosticsMode } = await import('../../src/electron/diagnostics-mode.js');
  const calls = [];
  const handled = await runDiagnosticsMode({
    argv: ['Ataraxia.exe', '--collect-diagnostics'],
    logDirectory: '/owned/user-data/logs',
    collect: async (options) => { calls.push(['collect', options]); return '/owned/user-data/logs/ataraxia-diagnostics.zip'; },
    shell: { showItemInFolder: (file) => calls.push(['reveal', file]) },
    app: { exit: (code) => calls.push(['exit', code]) },
  });
  assert.equal(handled, true);
  assert.deepEqual(calls, [
    ['collect', { logDirectory: '/owned/user-data/logs' }],
    ['reveal', '/owned/user-data/logs/ataraxia-diagnostics.zip'],
    ['exit', 0],
  ]);
});

test('packaged GUI smoke captures and publishes measured GUI geometry', async () => {
  const runner = await readFile(new URL('../run-packaged-electron-smoke.js', import.meta.url), 'utf8');
  assert.match(runner, /summarizePackagedGuiSmokeOutput\(guiResult\.stdout\)/u);
  assert.match(runner, /packagedGuiEvidence/u);
  assert.match(runner, /run\(process\.execPath,[\s\S]*?\}, true\)/u);
});

test('packaged workflow diagnosis writes a private-data-free report and reveals it without loading the GUI', async () => {
  const { runWorkflowDiagnosisMode } = await import('../../src/electron/workflow-diagnosis-mode.js');
  const calls = [];
  const log = [
    { timestamp: '2026-12-07T11:00:00.000Z', process_id: 22, event: 'workflow-run-started', workflow_run_id: 'run-latest' },
    { timestamp: '2026-12-07T11:00:01.000Z', process_id: 22, event: 'workflow-role-started', workflow_run_id: 'run-latest', role: 'reporter', phase: 'Report' },
    { timestamp: '2026-12-07T11:00:02.000Z', process_id: 22, event: 'workflow-run-completed', workflow_run_id: 'run-latest', final_phase: 'Complete' },
  ].map((record) => JSON.stringify(record)).join('\n');
  const result = await runWorkflowDiagnosisMode({
    argv: ['Ataraxia.exe', '--diagnose-workflow'], logPaths: ['C:/userdata/logs/ataraxia-startup.jsonl'],
    readText: async (file) => { calls.push(['read', file]); return log; },
    writeReport: async (file, report) => calls.push(['write', file, report]),
    shell: { showItemInFolder: (file) => calls.push(['reveal', file]) },
    app: { exit: (code) => calls.push(['exit', code]) },
    now: () => new Date('2026-12-07T12:00:00.000Z'), createReportId: () => 'abcdef0123456789',
  });
  assert.equal(result.diagnosis.workflow_run_id, 'run-latest');
  assert.equal(calls[1][2].generated_utc, '2026-12-07T12:00:00.000Z');
  assert.deepEqual(calls.map((call) => call[0]), ['read', 'write', 'reveal', 'exit']);
  assert.deepEqual(calls.at(-1), ['exit', 0]);
});

test('every packaged smoke lane and the full test suite run in the recurring cross-platform CI gate', async () => {
  const manifest = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
  const workflow = await readFile(new URL('../../.github/workflows/node-platform-tests.yml', import.meta.url), 'utf8');
  assert.match(workflow, /windows-latest/u);
  assert.match(workflow, /macos-latest/u);
  assert.match(workflow, /ubuntu-latest/u);
  assert.match(workflow, /npm test/u);
  assert.match(workflow, /smoke:workspace-embedding-loopback/u);
  assert.match(workflow, /smoke:packaged-electron/u);
  assert.match(workflow, /ATARAXIA_KEEP_TEST_EVIDENCE: '1'/u);
  assert.match(workflow, /windows-legacy-reference/u);
  assert.match(workflow, /run_dual_powershell_tests\.ps1/u);
  assert.match(workflow, /upload-artifact@v4/u);
  assert.match(workflow, /retention-days: 14/u);
  assert.match(workflow, /if: always\(\)/u);
  assert.match(workflow, /xvfb-run[^\n]*smoke:electron-runtime/u);
  assert.match(workflow, /xvfb-run[^\n]*smoke:electron/u);
  assert.match(workflow, /xvfb-run[^\n]*smoke:packaged-electron/u);
  for (const name of Object.keys(manifest.scripts).filter((name) => name.startsWith('smoke:'))) {
    assert.ok(workflow.includes(`npm run ${name}`), `recurring CI must execute ${name}`);
  }
});

test('test wrappers initialize an ignored evidence directory on a clean CI checkout', async () => {
  const ignore = await readFile(new URL('../../.gitignore', import.meta.url), 'utf8');
  const testRunner = await readFile(new URL('../run-test-and-prune.js', import.meta.url), 'utf8');
  const smokeRunner = await readFile(new URL('../run-smoke-and-prune.js', import.meta.url), 'utf8');
  const evidencePruner = await readFile(new URL('../prune-evidence.js', import.meta.url), 'utf8');
  assert.match(testRunner, /await mkdir\(evidenceDirectory, \{ recursive: true \}\)/u);
  assert.match(ignore, /^tests-node\/evidence\/$/mu);
  assert.match(smokeRunner, /await mkdir\(evidenceDirectory, \{ recursive: true \}\)/u);
  assert.doesNotMatch(evidencePruner, /await mkdir\(evidenceDirectory, \{ recursive: true \}\)/u);
});

test('local test and smoke runs prune their generated evidence unless CI explicitly retains it', async () => {
  const testRunner = await readFile(new URL('../run-test-and-prune.js', import.meta.url), 'utf8');
  const smokeRunner = await readFile(new URL('../run-smoke-and-prune.js', import.meta.url), 'utf8');
  for (const runner of [testRunner, smokeRunner]) {
    assert.match(runner, /ATARAXIA_KEEP_TEST_EVIDENCE !== '1'/u);
    assert.match(runner, /rmdir\(evidenceDirectory\)/u);
  }
  assert.match(testRunner, /node-test-.*\.txt/u);
  assert.match(testRunner, /writeFile\(evidencePath/u);
  assert.doesNotMatch(testRunner, /--retain/u);
  assert.doesNotMatch(smokeRunner, /--retain/u);
});

test('ローカル失敗結果は終了時に整理し、CIだけがrun単位証跡を保持する', async () => {
  const smokeRunner = await readFile(new URL('../run-smoke-and-prune.js', import.meta.url), 'utf8');
  const evidencePruner = await readFile(new URL('../prune-evidence.js', import.meta.url), 'utf8');
  const workflow = await readFile(new URL('../../.github/workflows/node-platform-tests.yml', import.meta.url), 'utf8');
  assert.match(smokeRunner, /const pruneArgs = .*'--apply'/u);
  assert.match(smokeRunner, /process\.exitCode = result\.code !== 0 \? result\.code/u);
  assert.match(evidencePruner, /ATARAXIA_KEEP_TEST_EVIDENCE === '1'/u);
  assert.match(workflow, /ATARAXIA_KEEP_TEST_EVIDENCE: '1'/u);
  assert.match(workflow, /upload-artifact@v4/u);
});
