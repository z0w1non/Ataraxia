import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { findMissingPackagedRuntimeDependencies, findMissingPackagedEntryPoints } from './packaged-runtime-dependencies.js';

test('配布依存はパッケージ定義と実行コードの両方を必要とする', () => {
  const dependencies = { 'example-package': '1.0.0', '@scope/reader': '2.0.0' };
  const entries = ['node_modules/example-package/package.json', 'node_modules/example-package/index.js',
    'node_modules/@scope/reader/package.json'];
  assert.deepEqual(findMissingPackagedRuntimeDependencies(dependencies, entries), ['@scope/reader']);
  assert.deepEqual(findMissingPackagedRuntimeDependencies(dependencies, [...entries, 'node_modules/@scope/reader/lib/index.mjs']), []);
  assert.deepEqual(findMissingPackagedRuntimeDependencies(dependencies, entries.slice(1)), ['@scope/reader', 'example-package']);
});

test('配布依存のmainとimport・requireの公開入口を照合する', () => {
  const manifests = { example: { main: 'lib/main.cjs', exports: { '.': {
    import: { types: './types.d.ts', default: './src/main.js' }, require: './lib/main.cjs',
  } } } };
  const entries = ['node_modules/example/lib/main.cjs'];
  assert.deepEqual(findMissingPackagedEntryPoints(manifests, entries), ['example:src/main.js']);
  assert.deepEqual(findMissingPackagedEntryPoints(manifests, [...entries, 'node_modules/example/src/main.js']), []);
  assert.deepEqual(findMissingPackagedEntryPoints({ example: { main: '../outside.js' } }, entries), ['example:../outside.js']);
});
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';

test('可視検証は独立方針を経由し他の検証は既存入口を使う', async () => {
  const { scripts } = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
  const expected = {
    'test:ui': 'node tests-node/run-ui-tests.js',
    'test:ui:changed': 'node tests-node/run-ui-tests.js --changed',
    'test:profile:gui': 'node scripts/profile-gui-tests.js',
    'smoke:electron': 'node scripts/run-visual-test.js smoke:electron',
    'smoke:electron-runtime': 'node scripts/run-visual-test.js smoke:electron-runtime',
    'smoke:electron:hidden': 'node tests-node/run-smoke-and-prune.js run-electron-hidden-ui-smoke.js',
    'smoke:electron-safe-storage': 'node tests-node/run-smoke-and-prune.js run-electron-safe-storage-smoke.js',
    'smoke:packaged-electron': 'node scripts/run-visual-test.js smoke:packaged-electron',
    'integration:native-picker': 'node scripts/run-visual-test.js integration:native-picker',
    'integration:native-confirmation': 'node scripts/run-visual-test.js integration:native-confirmation',
  };
  for (const [name, command] of Object.entries(expected)) assert.equal(scripts[name], command, name);
  assert.ok(!Object.keys(scripts).some((name) => name.endsWith(':wsb')));
  assert.ok(!Object.values(scripts).some((command) => command.includes('run-gui-sandbox.js')));
  const profiler = await readFile(new URL('../../scripts/profile-test-resources.js', import.meta.url), 'utf8');
  assert.doesNotMatch(profiler, /run-gui-sandbox\.js/u);
  const guiProfiler = await readFile(new URL('../../scripts/profile-gui-tests.js', import.meta.url), 'utf8');
  assert.doesNotMatch(guiProfiler, /nodeTestConcurrencyArguments/u);
});

test('Electron package selects the application main process entrypoint', async () => {
  const manifest = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
  assert.equal(manifest.main, 'src/electron/bootstrap.js');
  assert.equal(manifest.license, 'MIT');
  assert.equal(manifest.scripts.postinstall, 'install-electron && node scripts/ensure-electron-windows-sandbox-access.js && node scripts/build-react-runtime.js');
  for (const hook of ['prestart', 'pretest:ui', 'presmoke:electron', 'presmoke:electron:hidden']) {
    assert.equal(manifest.scripts[hook], 'node scripts/build-react-runtime.js');
  }
  assert.equal(manifest.scripts.test, 'node tests-node/run-test-and-prune.js');
  assert.equal(manifest.scripts['evidence:prune'], 'node tests-node/prune-evidence.js');
  assert.equal(manifest.scripts['evidence:prune:apply'], 'node tests-node/prune-evidence.js --apply');
  assert.equal(manifest.productName, 'Ataraxia');
  assert.equal(manifest.scripts['package:desktop'], 'node scripts/package-electron.js');
  assert.equal(manifest.scripts['diagnostics:collect'], 'node scripts/collect-diagnostics.js');
  assert.equal(manifest.scripts['workflow:diagnose'], 'node scripts/diagnose-workflow.js');
  assert.equal(manifest.scripts['smoke:packaged-electron'], 'node scripts/run-visual-test.js smoke:packaged-electron');
  for (const [name, command] of Object.entries(manifest.scripts).filter(([name]) => name.startsWith('smoke:'))) {
    assert.match(command, /^(?:node tests-node\/run-smoke-and-prune\.js run-[\w-]+\.js|node scripts\/run-visual-test\.js [\w:-]+)$/u, `${name} must use a managed smoke runner`);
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

test('the Electron entrypoint records module load failures before importing product modules', async () => {
  const bootstrap = await readFile(new URL('../../src/electron/bootstrap.js', import.meta.url), 'utf8');
  const staticApplicationImports = [...bootstrap.matchAll(/^import\s+.+?\s+from\s+['"](\.\.?\/[^'"]+)['"];?$/gmu)];
  assert.deepEqual(staticApplicationImports.map((match) => match[1]), [
    '../platform/early-startup-failure-log.js',
  ], 'Node標準APIだけを使う早期障害ログ以外の製品moduleを静的importしないでください');
  assert.match(bootstrap, /writeEarlyStartupFailure/u,
    '通常ロガーを読み込めない起動初期例外に同期fallback logを使ってください');
  assert.match(bootstrap, /catch\s*\(error\)[\s\S]{0,500}writeEarlyStartupFailure[\s\S]{0,300}app\.exit\(1\)/u,
    '製品module読込失敗をログに出して非ゼロ終了してください');
});

test('ordinary Electron startup acquires the native lock before importing the GUI and keeps diagnostic commands independent', async () => {
  const bootstrap = await readFile(new URL('../../src/electron/bootstrap.js', import.meta.url), 'utf8');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const lockPosition = bootstrap.indexOf('requestElectronSingleInstanceLock({ app, configPath: applicationConfigPath');
  const mainImportPosition = bootstrap.indexOf("await import('./main.js')");
  assert.ok(lockPosition >= 0 && mainImportPosition > lockPosition,
    '二重起動lockを取得できた後にだけGUI entryをimportしてください');
  assert.ok(bootstrap.indexOf("process.argv.includes('--diagnose-workflow')") < lockPosition);
  assert.ok(bootstrap.indexOf("process.argv.includes('--collect-diagnostics')") < lockPosition);
  assert.match(bootstrap, /const isolatedGuiSmoke = process\.argv\.includes\('--ataraxia-gui-smoke'\)/u,
    '隔離されたGUI smokeはテスト専用user dataを使うため既存の製品instance lockに依存させないでください');
  assert.match(bootstrap, /if \(isolatedGuiSmoke\) app\.setPath\('userData', userDataRoot\);[\s\S]{0,260}requestElectronSingleInstanceLock\(\{ app, configPath: applicationConfigPath,\s*userDataRoot,\s*platform: process\.platform \}\)/u,
    'GUI smokeも隔離したuser dataを基準に単一起動lockを取得してください');
  assert.doesNotMatch(bootstrap, /diagnosticMode:\s*isolatedGuiSmoke/u,
    'GUI smokeをlock未取得のまま起動してlifecycleに終了させないでください');
  assert.match(bootstrap, /if \(!lock\.acquired && !lock\.skipped\)[\s\S]*?application-secondary-instance-exit[\s\S]*?return;/u);
  assert.match(bootstrap, /application-single-instance-lock-result[\s\S]{0,260}lock_path_is_directory[\s\S]{0,260}lock_path_matches_user_data/u,
    '起動診断は単一起動lockの結果とパス状態を記録してください');
  assert.match(bootstrap, /resolveElectronConfigPath\(\{ argv: process\.argv, userDataRoot/u);
  assert.match(main, /fileSystem\.readJson\(applicationConfigPath\)/u);
  assert.doesNotMatch(main, /migrateKoboldCppConfig/u);
  assert.match(main, /writeJsonAtomically\(applicationConfigPath,/u);
  assert.doesNotMatch(main, /path\.join\(userDataRoot, 'config\.json'\)/u,
    '外部指定された設定pathの読込・保存をuserData既定pathへ戻さないでください');
  assert.match(main, /const configurationRoot = nodePaths.dirname\(applicationConfigPath\)/u);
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

test('diagnostic CLI injects the host Node Path Adapter into bundle collection', async () => {
  const bootstrap = await readFile(new URL('../../src/electron/bootstrap.js', import.meta.url), 'utf8');
  assert.match(bootstrap, /import\('\.\.\/platform\/node-path-adapter\.js'\)/u);
  assert.match(bootstrap, /paths = createNodePathAdapter\(\);[\s\S]{0,60}pathApi = paths\.pathApi/u);
  assert.match(bootstrap, /collect:\s*\(options\)\s*=>\s*collectDiagnosticBundle\(\{\s*\.\.\.options,[\s\S]{0,100}pathApi\s*\}/u);
});

test('packaged GUI smoke captures and publishes measured GUI geometry', async () => {
  const runner = await readFile(new URL('../run-packaged-electron-smoke.js', import.meta.url), 'utf8');
  assert.match(runner, /summarizePackagedGuiSmokeOutput\(guiResult\.stdout\)/u);
  assert.match(runner, /packagedGuiEvidence/u);
  assert.match(runner, /ATARAXIA_GUI_SMOKE_TRACE:\s*'1'/u,
    '配布版GUI smokeは段階名を出力して停止位置を追跡できるようにしてください');
  assert.match(runner, /run\(process\.execPath,[\s\S]*?captureOutput:\s*true/u);
  assert.doesNotMatch(runner, /process\.(?:stdout|stderr)\.write\(chunk\)/u,
    '子GUIの全診断JSONを端末へ複製せず、集約した結果と失敗診断だけを出力してください');
  assert.match(runner, /const packagedGuiSummary\s*=\s*\{[\s\S]*?layoutSamples:[\s\S]*?openedDialogs:[\s\S]*?zoomedDialogs:/u,
    '配布smokeの標準出力はレイアウト・dialogの検査件数と要約へ圧縮してください');
  assert.match(runner, /packagedGuiEvidence:\s*packagedGuiSummary/u,
    '検査済みの配布GUI結果を簡潔な構造化要約として提出してください');
});

test('packaged smoke bounds build and GUI waits and terminates timed-out process trees', async () => {
  const runner = await readFile(new URL('../run-packaged-electron-smoke.js', import.meta.url), 'utf8');
  assert.match(runner, /PACKAGING_TIMEOUT_MS\s*=\s*45_000/u);
  assert.match(runner, /PACKAGED_GUI_TIMEOUT_MS\s*=\s*270_000/u);
  assert.match(runner, /createProcessTreeTerminator/u);
  assert.match(runner, /detached:\s*process\.platform\s*!==\s*'win32'/u);
  assert.match(runner, /timedOut/u);
  assert.match(runner, /terminateProcessTree\(child/u);
  assert.match(runner, /timeoutMs:\s*PACKAGING_TIMEOUT_MS/u);
  assert.match(runner, /timeoutMs:\s*PACKAGED_GUI_TIMEOUT_MS/u);
  assert.match(runner, /PACKAGED_GUI_TIMEOUT_MS \* \(process\.env\.ATARAXIA_GUI_SANDBOX_GUEST === '1' \? 7 \/ 6 : 1\)/u);
  assert.match(runner, /entryPath === ownerMarkerPath/u);
  assert.match(runner, /await rm\(ownerMarkerPath\)/u);
  assert.match(runner, /timed out after/u);
  assert.match(runner, /packagingElapsedMs:\s*packageResult\.elapsedMs/u);
  assert.match(runner, /guiElapsedMs:\s*guiResult\.elapsedMs/u);
  assert.match(runner, /englishLocaleElapsedMs:\s*packagedGuiEvidence\.englishLocale\.elapsedMs/u);
});

test('packaged GUI failure prints only the last bounded smoke stage checkpoints', async () => {
  const runner = await readFile(new URL('../run-packaged-electron-smoke.js', import.meta.url), 'utf8');
  assert.match(runner, /ATARAXIA_STREAM_GUI_SMOKE_TRACE:\s*'1'/u,
    '内側GUI runnerからstage markerだけを受け取り、配布失敗時に停止位置を表示してください');
  assert.match(runner, /const failedStages = guiResult\.stdout\.split\(\/\\r\?\\n\/u\)/u);
  assert.ok(runner.includes("/^GUI (?:smoke|locale) stage:/u.test(line)).slice(-12)"));
  assert.ok(runner.includes(".slice(-12);\n  if (guiResult.timedOut)"));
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
    paths: createNodePathAdapter(),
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
  assert.doesNotMatch(workflow, /(?:macos|ubuntu)-latest/u);
  assert.match(workflow, /npm run test:all/u);
  assert.match(workflow, /npm run test:all:links/u);
  assert.match(workflow, /smoke:workspace-embedding-loopback/u);
  assert.match(workflow, /smoke:packaged-electron/u);
  assert.match(workflow, /ATARAXIA_KEEP_TEST_EVIDENCE: '1'/u);
  assert.doesNotMatch(workflow, /windows-legacy-reference|run_tests\.ps1/u);
  assert.match(workflow, /upload-artifact@v7/u);
  assert.match(workflow, /retention-days: 14/u);
  assert.match(workflow, /if: always\(\)/u);
  assert.match(workflow, /run: npm run smoke:electron-runtime/u);
  assert.match(workflow, /run: npm run smoke:electron(?:\r?\n)/u);
  assert.match(workflow, /run: npm run smoke:packaged-electron/u);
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

test('通常Nodeテストsuiteは有限の期限でprocess treeを停止し、timeoutを失敗として記録する', async () => {
  const testRunner = await readFile(new URL('../run-test-and-prune.js', import.meta.url), 'utf8');
  assert.match(testRunner, /createSmokeChildRunner/u);
  const { resolveNodeTestSuiteTimeout } = await import('../node-test-execution-partitions.js');
  assert.equal(resolveNodeTestSuiteTimeout({ suiteIds: ['domain'] }), 20_000);
  assert.match(testRunner, /EVIDENCE_PRUNE_TIMEOUT_MS\s*=\s*2_500\s*;/u);
  assert.equal(resolveNodeTestSuiteTimeout({ suiteIds: ['all'] }), 120_000);
  assert.match(testRunner, /timeoutMs:\s*Math\.max\(1, testSuiteTimeoutMs - Math\.round\(performance\.now\(\) - executionStarted\)\)/u,
    '起動と処理の経過時間を含む有限の期限を使う');
  assert.match(testRunner, /# elapsed_ms:\s*\$\{testElapsedMs \?\? 'unknown'\}/u);
  assert.match(testRunner, /NODE_SUITE_TIMING:[\s\S]{0,140}elapsed_ms:\s*testElapsedMs/u);
  assert.match(testRunner, /EVIDENCE_PRUNE_TIMING:[\s\S]{0,160}elapsed_ms:\s*pruneResult\.elapsedMs/u);
  assert.match(testRunner, /timedOut/u);
  assert.match(testRunner, /terminateProcessTree|createSmokeChildRunner/u);
});

test('local test and smoke runs prune their generated evidence unless CI explicitly retains it', async () => {
  const testRunner = await readFile(new URL('../run-test-and-prune.js', import.meta.url), 'utf8');
  const smokeRunner = await readFile(new URL('../run-smoke-and-prune.js', import.meta.url), 'utf8');
  const pruner = await readFile(new URL('../prune-evidence.js', import.meta.url), 'utf8');
  for (const runner of [testRunner, smokeRunner]) {
    assert.match(runner, /prune-evidence\.js[^\n]*'--apply'/u);
    assert.doesNotMatch(runner, /rmdir\(evidenceDirectory\)/u);
  }
  assert.match(pruner, /ATARAXIA_KEEP_TEST_EVIDENCE === '1'/u);
  assert.match(pruner, /unlink\(targetPath\)/u);
  assert.doesNotMatch(pruner, /rmdir\(evidenceDirectory\)/u);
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
  assert.match(smokeRunner, /process\.exitCode = process\.exitCode \|\| \(result\.code !== 0 \? result\.code/u);
  assert.match(evidencePruner, /ATARAXIA_KEEP_TEST_EVIDENCE === '1'/u);
  assert.match(workflow, /ATARAXIA_KEEP_TEST_EVIDENCE: '1'/u);
  assert.match(workflow, /upload-artifact@v7/u);
});
