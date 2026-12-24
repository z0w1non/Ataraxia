import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
const parseEmbeddedFlow = (flow) => new Function(`return (async () => {${flow.replace(/\$\{JSON\.stringify\([^}]+\)\}/gu, '""')}})`);

test('KoboldCppビルド選択UI smokeは明示4状態を操作して候補表示を確認する', () => {
  const flow = source.match(/const buildDetect = document\.querySelector\('#koboldcpp-build-detect'\)[\s\S]*?(?=const installButton)/u)?.[0] ?? '';
  assert.match(flow, /detectBuildSelection\('auto',\s*''\)/u, '自動判定を実UIから実行してください');
  for (const requested of ['cuda', 'nocuda', 'oldpc']) {
    assert.match(flow, new RegExp(`detectBuildSelection\\('${requested}',\\s*'${requested}'\\)`, 'u'), `${requested}をselectして実UIから判定してください`);
    assert.match(flow, new RegExp(`buildSelection${requested[0].toUpperCase()}${requested.slice(1)}Displayed`, 'u'), `${requested}選択後のstatusを検証してください`);
  }
  assert.match(flow, /koboldcppBuildSelectionsPassed/u, '全候補状態をGUI smokeの合否へ伝播してください');
  assert.match(flow, /const detectBuildSelection = async \(requested, expected\) => \{\s*window\.__ataraxiaGuiSmokeSetValue\(buildRequest, requested\);\s*buildDetect\.click\(\)/u,
    'KoboldCppのビルド選択は実UIへchangeを通知してから判定してください');
  assert.doesNotThrow(() => parseEmbeddedFlow(flow),
    'Electronへ渡す埋め込みJavaScript自体が構文解析できる必要があります');
  const installFlow = source.match(/const installButton = document\.querySelector\('#koboldcpp-install'\)[\s\S]*?(?=const \{ processStartedVisible)/u)?.[0] ?? '';
  assert.match(installFlow, /const expectedAsset = assetName/u);
  assert.match(installFlow, /JSON\.stringify\(uiMessages\.gui_kobold_install_simulated\)/u);
  assert.match(installFlow, /buildStatus\.textContent === expectedStatus/u,
    '翻訳定義と資産名から構成した通知全体を照合してください');
  for (const [requested, asset] of [['cuda', 'koboldcpp.exe'], ['nocuda', 'koboldcpp-nocuda.exe'], ['oldpc', 'koboldcpp-oldpc.exe']]) {
    assert.match(installFlow, new RegExp(`installBuildSelection\\('${requested}',\\s*'${asset}'\\)`, 'u'),
      `${requested}を実際のインストール候補へ接続してください`);
    assert.match(installFlow, new RegExp(`installSelection${requested[0].toUpperCase()}${requested.slice(1)}Displayed`, 'u'),
      `${requested}に対応する公式資産名をGUI statusから検証してください`);
  }
  assert.match(installFlow, /koboldcppInstallSelectionsPassed/u, '明示選択と資産選択の結果をsmoke合否へ伝播してください');
  assert.match(installFlow, /const installBuildSelection = async \(requested, assetName\) => \{\s*window\.__ataraxiaGuiSmokeSetValue\(buildRequest, requested\);\s*installButton\.click\(\)/u,
    'インストール候補のビルド選択も実UIへchangeを通知してください');
  assert.match(installFlow, /installSelectionDiagnostics\[requested\]\s*=\s*\{\s*passed,\s*buttonEnabled:\s*!installButton\.disabled,\s*simulatedStatus:[\s\S]*?expectedAssetShown:[\s\S]*?statusKind,\s*reportedAsset\s*\}/u,
    '選択失敗時に個人情報を含めず状態分類と資産名を記録してください');
  assert.doesNotThrow(() => parseEmbeddedFlow(installFlow),
    'インストール候補の埋め込みJavaScriptも構文解析できる必要があります');
});

test('モデル設定smokeは初期読込期限を後続の保存操作に流用しない', () => {
  const start = source.indexOf('const modelSettingsResult = await mainWindow.webContents.executeJavaScript(`(async () => {');
  const end = source.indexOf("reportGuiSmokeStage('モデル設定');", start);
  const flow = source.slice(start, end);
  assert.match(flow, /const waitForDom = /u, 'DOM状態待機を埋め込み処理へ渡してください');
  assert.match(flow, /await waitForDom\(\(\) => Boolean\(select\?\.options\.length && save && !save\.disabled\), \{ timeoutMs: 8000 \}\)/u,
    '初期読込は表示状態と専用期限で待機してください');
  assert.match(flow, /save\.click\(\);\s*await waitForDom\(\(\) => status\.textContent === [^\n]+\{ timeoutMs: 8000 \}\)/u,
    '設定保存後は専用期限でstatusの変更を待ってください');
  assert.doesNotMatch(flow, /while \(Date\.now\(\) < deadline\)/u,
    '初期読込期限を後続フェーズで再利用しないでください');
  const inventory = flow.slice(flow.indexOf('const waitForModelOption'), flow.indexOf("reportGuiSmokeStage('KoboldCppモデル選択')"));
  assert.doesNotMatch(inventory, /setTimeout\(/u, '一覧の保存状態を固定間隔で照会しないでください');
  assert.match(inventory, /await waitForDom\(\(\) => modelFileStatus\.textContent\.includes/u,
    'モデル一覧の保存結果をDOM状態から確認してください');
});
