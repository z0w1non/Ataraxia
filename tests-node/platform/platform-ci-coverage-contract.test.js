import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const workflowPath = new URL('../../.github/workflows/node-platform-tests.yml', import.meta.url);
const packagePath = new URL('../../package.json', import.meta.url);

test('全platform CIはpackage.jsonのsmokeを漏れなく反復しGUI証跡を保存する', async () => {
  const [workflow, packageJson] = await Promise.all([
    readFile(workflowPath, 'utf8'),
    readFile(packagePath, 'utf8').then(JSON.parse),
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
  assert.match(workflow, /node-version:[\s\S]*?22\.x/u, '固定Node majorのmatrixを維持してください');
  assert.match(workflow, /xvfb-run[^\n]*npm run smoke:electron-runtime/u,
    'Linux Electron runtime smokeは仮想displayで起動してください');
  assert.match(workflow, /xvfb-run[^\n]*npm run smoke:electron\s*$/mu,
    'Linux GUI smokeは仮想displayで起動してください');
  assert.match(workflow, /xvfb-run[^\n]*npm run smoke:packaged-electron/u,
    'Linux packaged GUI smokeは仮想displayで起動してください');
  assert.match(workflow, /ATARAXIA_KEEP_TEST_EVIDENCE:\s*'1'/u,
    'CI job中はテスト結果をArtifactへ渡すため証跡を保持してください');
  assert.match(workflow, /uses:\s*actions\/upload-artifact@v4[\s\S]*?retention-days:\s*14/u,
    '反復実行の結果を期限付きArtifactとして提出してください');
});

test('CIのNode test、GUI smoke、package smoke、旧基盤laneに工程別上限を設定する', async () => {
  const workflow = await readFile(workflowPath, 'utf8');
  assert.match(workflow, /node-tests:[\s\S]*?timeout-minutes:\s*30/u,
    'platform job全体が30分以内に終わる上限を設定してください');
  assert.match(workflow, /- name: Run platform-independent contracts\s+run: npm test\s+timeout-minutes:\s*5/u,
    '全決定的suiteを5分以内に判定してください');
  assert.match(workflow, /- name: Install locked dependencies\s+run: npm ci\s+timeout-minutes:\s*10/u,
    '依存導入にも有限の工程上限を設定してください');
  assert.match(workflow, /- name: Exercise Electron GUI workflow in the platform desktop\s+if: runner\.os != 'Linux'\s+run: npm run smoke:electron\s+timeout-minutes:\s*5/u,
    'GUI smokeのCI待機を工程単位で制限してください');
  assert.match(workflow, /- name: Exercise Electron GUI workflow under a virtual display\s+if: runner\.os == 'Linux'\s+run: xvfb-run[^\n]+\s+timeout-minutes:\s*5/u,
    'Linux GUI smokeにも同じ工程上限を適用してください');
  assert.match(workflow, /- name: Package and launch the Electron application\s+if: runner\.os != 'Linux'\s+run: npm run smoke:packaged-electron\s+timeout-minutes:\s*10/u,
    'package buildと起動の上限を10分以内にしてください');
  assert.match(workflow, /- name: Package and launch the Electron application under a virtual display\s+if: runner\.os == 'Linux'\s+run: xvfb-run[^\n]+\s+timeout-minutes:\s*10/u,
    'Linux package smokeにも同じ工程上限を適用してください');
  assert.match(workflow, /- name: Upload this run's repeated test results\s+if: always\(\)\s+uses: actions\/upload-artifact@v4[\s\S]*?timeout-minutes:\s*5/u,
    '結果提出にも有限の工程上限を設定してください');
  assert.match(workflow, /- name: Run PowerShell 7 and Windows PowerShell 5\.1 reference lanes\s+run: pwsh[\s\S]*?timeout-minutes:\s*20/u,
    '移行参照laneの上限を20分以内にしてください');
});
