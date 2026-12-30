import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const projectUi = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const action = await readFile(new URL('../../src/electron/local-backend-action.js', import.meta.url), 'utf8');
const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
const lifecycle = await readFile(new URL('../../src/electron/gui-smoke-koboldcpp-lifecycle.js', import.meta.url), 'utf8');

test('Electron KoboldCpp start and stop controls expose cancellation while startup readiness is pending', () => {
  const startAction = projectUi.slice(projectUi.indexOf('async function startKoboldCppFromUi()'),
    projectUi.indexOf("koboldcppToggle.addEventListener('click'"));
  assert.match(startAction, /setKoboldCppProcessStatus\('starting'[\s\S]{0,150}await window\.ataraxia\.models\.startKoboldCpp/u);
  assert.match(action, /\['connected', 'starting', 'stop_unconfirmed'\]\.includes\(state\)/u,
    '起動中は同じボタンで停止できるようにしてください');
  assert.match(projectUi, /\+\+koboldcppActionRevision;[\s\S]{0,300}await window\.ataraxia\.models\.stopKoboldCpp/u,
    '停止は保留中の起動結果を無効にしてください');
  assert.match(startAction, /applyKoboldCppProcessStatus\(await window\.ataraxia\.models\.getKoboldCppStatus\(\)\)/u,
    '起動失敗時にはMainの実状態を照会してstop buttonを誤って残さないでください');
  assert.match(action, /toggle\.disabled = stopping/u);
});

test('the visible Windows Electron smoke cancels a pending startup through the stop button', () => {
  const readinessAdapterStart = main.indexOf('waitUntilReady: isGuiSmokeMode()');
  const readinessAdapter = main.slice(readinessAdapterStart, readinessAdapterStart + 800);
  assert.ok(/guiSmokeKoboldCppStartCount\s*!==\s*2[\s\S]{0,500}signal\.addEventListener\('abort'/u.test(readinessAdapter),
    'GUI smokeには停止までreadinessを保留する合成起動を含めてください');
  assert.ok(/processStartupStopEnabled[\s\S]{0,1600}processStop\.click\(\)[\s\S]{0,500}processStartupStoppedVisible/u.test(lifecycle),
    'GUI smokeは起動中の実停止buttonを操作し、停止後の状態を確認してください');
  assert.ok(/koboldcppStartupCancelledVisible:\s*checks\.koboldcppStartupCancelledVisible/u.test(main),
    'GUI smoke結果へ起動取消の受け入れ結果を含めてください');
});

test('Electron startup follows the legacy automatic KoboldCpp acquire-and-start path', () => {
  assert.match(projectUi, /void startKoboldCppFromUi\(\);/u,
    'アプリ起動時に既存のKoboldCpp start操作を実行してください');
  assert.match(main, /ensureInstallation:\s*async\s*\(\{\s*signal\s*\}\s*=\s*\{\}\)\s*=>\s*\{[\s\S]{0,500}installLatest\('auto',\s*\{\s*signal\s*\}\)/u,
    '未導入時は公式release取得Applicationをauto buildで呼び出してください');
  assert.match(main, /getInstallation:\s*inspectKoboldCppInstallation/u,
    '起動サービスは確認済みのインストール参照を使用してください');
  const installationStart = main.indexOf('const inspectKoboldCppInstallationState = async');
  assert.ok(installationStart >= 0);
  const installationBlock = main.slice(installationStart, installationStart + 1600);
  assert.match(installationBlock, /await inspectManagedKoboldCpp\(\{ signal \}\);[\s\S]{0,700}findKoboldCppExecutable/u,
    '台帳欠損時だけ設定済み実行ファイルを検査してください');
  assert.match(installationBlock, /return executablePath \? \{ condition: 'available', installation: \{ assetName: nodePaths\.basename\(executablePath\), executablePath \} \} : state/u,
    'manifest欠損でも設定済みまたは既定directoryの有効な実行ファイルを利用し、両方不在なら導入へ進めてください');
});

test('KoboldCpp起動は設定画面と同じ既定設定フォールバックを使う', () => {
  assert.match(main, /const modelSettings = appConfig\.koboldcpp/u,
    '画面初期化はconfig.json内の統合モデル設定を使ってください');
  assert.match(main, /getSettings:\s*async \(\) => applyKoboldExecutionResources\(structuredClone\(appConfig\.koboldcpp\)/u,
    '起動処理は画面設定と同じconfig内のモデル設定を使ってください');
  const processStart = main.indexOf('const koboldcppProcessService = createKoboldCppProcessApplication(');
  assert.ok(processStart >= 0);
  const processComposition = main.slice(processStart, processStart + 2600);
  assert.match(processComposition, /getSettings:\s*async \(\) => applyKoboldExecutionResources\(structuredClone\(appConfig\.koboldcpp\)/u,
    '起動処理は利用者設定が未作成でも統合済み既定設定を使う必要があります');
  assert.match(processComposition, /resolveApplicationModelsDirectory\(\)/u,
    'モデルdirectoryは一覧と同じ参照元から取得する必要があります');
  assert.match(main, /const koboldBackend = createKoboldCppBackendLifecycle\(\{[\s\S]{0,300}processApplication: koboldcppProcessService/u,
    '既存サービスはバックエンド管理契約を通じて接続してください');
  assert.match(main, /localBackendApplication = mediaResources\.wrapBackend\(router\.raw\)/u);
});

test('管理台帳は導入中の状態を公開し、導入中の重複起動を拒否する', () => {
  const start = main.indexOf('const inspectKoboldCppInstallationState = async');
  const end = main.indexOf('const koboldcppProcessService =', start);
  assert.ok(start >= 0 && end > start);
  const inspection = main.slice(start, end);
  assert.match(inspection, /koboldcppReleaseApplicationCore\.getStatus\(\)\.state/u);
  assert.match(inspection, /\['acquiring', 'verifying', 'installing'\]\.includes\(releaseState\)[\s\S]{0,100}condition: releaseState/u);
  assert.match(inspection, /code: 'BACKEND_OPERATION_PENDING'/u);
});
