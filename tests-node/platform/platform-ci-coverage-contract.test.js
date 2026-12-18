import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const workflowPath = new URL('../../.github/workflows/node-platform-tests.yml', import.meta.url);
const packagePath = new URL('../../package.json', import.meta.url);
const packageLockPath = new URL('../../package-lock.json', import.meta.url);

test('Windows専用コンソール継承検査はWindows CIで実行する', async () => {
  const [workflow, manifest] = await Promise.all([
    readFile(workflowPath, 'utf8'), readFile(packagePath, 'utf8').then(JSON.parse),
  ]);
  assert.equal(manifest.scripts['integration:windows-hidden-console'], 'node tests-node/run-windows-hidden-console-smoke.js');
  const step = workflow.split(/\n      - name: /u).find((entry) => entry.includes('npm run integration:windows-hidden-console')) ?? '';
  assert.match(step, /runner\.os == 'Windows'/u);
  assert.match(step, /timeout-minutes:\s*2/u);
});

test('POSIX端末分離検査をmacOSとLinuxのCIに登録する', async () => {
  const [workflow, manifest] = await Promise.all([
    readFile(workflowPath, 'utf8'), readFile(packagePath, 'utf8').then(JSON.parse),
  ]);
  assert.equal(manifest.scripts['integration:posix-background-terminal'], 'node tests-node/run-posix-terminal-smoke.js');
  const step = workflow.split(/\n      - name: /u).find((entry) => entry.includes('npm run integration:posix-background-terminal')) ?? '';
  assert.match(step, /runner\.os != 'Windows'/u);
  assert.match(step, /id: posix_terminal/u);
});

test('CIジョブ名でOSとNode版を区別できる', async () => {
  const workflow = await readFile(workflowPath, 'utf8');
  assert.match(workflow, /name: Repeated platform tests \(\$\{\{ matrix\.os \}\}, Node \$\{\{ matrix\.node-version \}\}\)/u);
});

test('全platform CIはpackage.jsonのsmokeを漏れなく反復しGUI証跡を保存する', async () => {
  const [workflow, packageJson, packageLock, migrationTraceability] = await Promise.all([
    readFile(workflowPath, 'utf8'),
    readFile(packagePath, 'utf8').then(JSON.parse),
    readFile(packageLockPath, 'utf8').then(JSON.parse),
    readFile(new URL('../../docs/NODEJS_MIGRATION_TRACEABILITY.md', import.meta.url), 'utf8'),
  ]);
  const smokeScripts = Object.keys(packageJson.scripts).filter((name) => name.startsWith('smoke:'));
  const workflowSmokeScripts = new Set(
    [...workflow.matchAll(/npm run (smoke:[a-z0-9:-]+)/gu)].map((match) => match[1]),
  );
  const missing = smokeScripts.filter((name) => !workflowSmokeScripts.has(name));

  assert.deepEqual(missing, [], '追加済みsmoke scriptはすべてplatform CIへ登録してください');
  assert.match(workflow, /windows-latest/u, 'Windows laneを維持してください');
  assert.match(workflow, /macos-latest/u, 'macOS laneを維持してください');
  assert.match(workflow, /ubuntu-latest/u, 'Linux laneを維持してください');
  assert.match(workflow, /node-version:[\s\S]*?22\.x[\s\S]*?24\.x/u,
    'CLIのNode 22系とElectron同梱Node 24系を各OSで反復してください');
  assert.match(migrationTraceability, /Node 22\.x・24\.xのWindows・macOS・Linux matrix/u,
    '移行台帳へ実際のCI Node.js major matrixを記録してください');
  assert.equal(packageJson.engines?.node, '>=22', 'standalone CLIの最小Node.js majorを宣言してください');
  assert.equal(packageLock.packages['']?.engines?.node, packageJson.engines.node,
    'lockfileのroot engine条件をpackage.jsonと同期してください');
  assert.match(workflow, /xvfb-run[^\n]*npm run smoke:electron-runtime/u,
    'Linux Electron runtime smokeは仮想displayで起動してください');
  assert.match(workflow, /xvfb-run[^\n]*npm run smoke:electron\s*$/mu,
    'Linux GUI smokeは仮想displayで起動してください');
  assert.match(workflow, /xvfb-run[^\n]*npm run smoke:packaged-electron/u,
    'Linux packaged GUI smokeは仮想displayで起動してください');
  assert.match(workflow, /ATARAXIA_KEEP_TEST_EVIDENCE:\s*'1'/u,
    'CI job中はテスト結果をArtifactへ渡すため証跡を保持してください');
  assert.match(workflow, /uses:\s*actions\/upload-artifact@v7(?:\.\d+){0,2}[\s\S]*?retention-days:\s*14/u,
    '反復実行の結果を期限付きArtifactとして提出してください');
});

test('CIのNode test、GUI smoke、package smoke、旧基盤laneに工程別上限を設定する', async () => {
  const workflow = await readFile(workflowPath, 'utf8');
  assert.match(workflow, /node-tests:[\s\S]*?timeout-minutes:\s*30/u,
    'platform job全体が30分以内に終わる上限を設定してください');
  const step = (id) => workflow.split(/\n      - name: /u).find((entry) => new RegExp(`^        id: ${id}$`, 'mu').test(entry)) ?? '';
  assert.match(step('regular'), /run: npm run test:all\s+timeout-minutes:\s*5/u,
    '全件Node suiteと証拠整理に5分の工程上限を設定してください');
  assert.match(step('links'), /run: npm run test:all:links\s+timeout-minutes:\s*1/u,
    '権限境界のtestを通常契約suiteから分離したままCIで反復してください');
  assert.match(step('command'), /run: npm run smoke:command\s+timeout-minutes:\s*4/u,
    '全suiteを実行するcommand smokeと証拠整理を待つ上限を設定してください');
  assert.match(workflow, /- name: Install locked dependencies\s+run: npm ci\s+timeout-minutes:\s*10/u,
    '依存導入にも有限の工程上限を設定してください');
  for (const [id, command, minutes] of [
    ['visible_gui_desktop', 'npm run smoke:electron', 6], ['visible_gui_linux', 'npm run smoke:electron', 6],
    ['packaged_desktop', 'npm run smoke:packaged-electron', 7], ['packaged_linux', 'npm run smoke:packaged-electron', 7],
  ]) {
    assert.ok(step(id).includes(command), id);
    assert.match(step(id), new RegExp(`timeout-minutes:\\s*${minutes}\\b`, 'u'), id);
    if (id.endsWith('linux')) assert.match(step(id), /run: xvfb-run/u);
  }
  assert.match(workflow, /- name: Upload this run's repeated test results\s+if: always\(\)\s+uses: actions\/upload-artifact@v7(?:\.\d+){0,2}[\s\S]*?timeout-minutes:\s*5/u,
    '結果提出にも有限の工程上限を設定してください');
  assert.match(workflow, /- name: Run PowerShell 7 migration reference suite\s+run: pwsh[\s\S]*?tests\\run_tests\.ps1\s+timeout-minutes:\s*20/u,
    '移行参照suiteだけをPowerShell 7で実行し、20分以内に制限してください');
});

test('platform CIはNode 24対応Actionを使い旧Node runtime警告を避ける', async () => {
  const workflow = await readFile(workflowPath, 'utf8');
  assert.match(workflow, /uses:\s*actions\/checkout@v7(?:\.\d+){0,2}/u);
  assert.match(workflow, /uses:\s*actions\/setup-node@v7(?:\.\d+){0,2}/u);
  assert.match(workflow, /uses:\s*actions\/upload-artifact@v7(?:\.\d+){0,2}/u);
  assert.doesNotMatch(workflow, /uses:\s*actions\/(?:checkout|setup-node|upload-artifact)@v[1-6](?:\.[0-9]+){0,2}(?:\s|$)/u);
});

test('全OSの継続CIはElectron同梱Nodeで全Node suiteを反復する', async () => {
  const [workflow, packageJson, runner] = await Promise.all([
    readFile(workflowPath, 'utf8'),
    readFile(packagePath, 'utf8').then(JSON.parse),
    readFile(new URL('../run-electron-node-suite.js', import.meta.url), 'utf8'),
  ]);
  assert.equal(packageJson.scripts['test:electron-node'], 'node tests-node/run-electron-node-suite.js');
  const systemSuite = workflow.indexOf('run: npm run test:all');
  const electronSuite = workflow.indexOf('run: npm run test:electron-node');
  assert.ok(systemSuite >= 0 && electronSuite > systemSuite,
    'Electron runtime suite must run after the system Node suite on every matrix OS/version');
  assert.match(workflow.slice(electronSuite - 120, electronSuite + 120), /timeout-minutes:\s*5/u,
    'Electron runtime test step must allow five minutes in CI');
  assert.match(runner, /ELECTRON_RUN_AS_NODE:\s*'1'/u);
  assert.match(runner, /--test-reporter=tap/u);
  assert.match(runner, /endsWith\('\.test\.js'\)/u,
    'the Electron suite must discover all current Node test files');
  assert.match(runner, /BATCH_SIZE\s*=\s*40/u,
    'Electron test arguments must be split below Windows command-line limits');
  assert.match(runner, /SUITE_TIMEOUT_MS\s*=\s*120_000/u);
  assert.match(runner, /PRUNE_TIMEOUT_MS\s*=\s*2_500/u);
  assert.match(runner, /createSmokeChildRunner/u,
    'timeouts must stop the Electron test process tree');
  assert.match(runner, /electron-node-test-/u);
  assert.match(runner, /electron_version:\s*electronPackage\.version/u);
  assert.match(runner, /node_version:\s*runtimeNodeVersion/u);
  assert.match(runner, /await writeFile\(evidencePath/u,
    'CI ArtifactへElectron/Node runtimeとsuite結果を再監査できるJSON証跡を含めてください');
  assert.match(runner, /prune-evidence\.js/u,
    'ローカルではElectron suiteの一時証跡を終了時に整理してください');
});
