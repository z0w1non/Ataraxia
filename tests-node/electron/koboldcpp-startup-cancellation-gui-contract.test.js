import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const projectUi = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');

test('Electron KoboldCpp start and stop controls expose cancellation while startup readiness is pending', () => {
  const startAction = projectUi.slice(projectUi.indexOf('async function startKoboldCppFromUi()'),
    projectUi.indexOf("koboldcppStart.addEventListener('click'"));
  assert.match(startAction, /koboldcppStop\.disabled\s*=\s*false/u,
    '起動操作はawaitより先に停止操作を有効にしてください');
  assert.match(startAction, /status\.state\s*===\s*'stopped'[\s\S]{0,300}koboldcppStart\.disabled\s*=\s*false/u,
    '起動途中の停止結果で操作状態を停止へ戻してください');
  assert.match(startAction, /applyKoboldCppProcessStatus\(await window\.ataraxia\.models\.getKoboldCppStatus\(\)\)/u,
    '起動失敗時にはMainの実状態を照会してstop buttonを誤って残さないでください');
  assert.match(projectUi, /const starting\s*=\s*status\.state\s*===\s*'starting'[\s\S]{0,300}koboldcppStop\.disabled\s*=\s*!\(running\s*\|\|\s*starting\)/u,
    'status照会も起動中に停止操作を利用可能にしてください');
});

test('the visible Windows Electron smoke cancels a pending startup through the stop button', () => {
  const readinessAdapterStart = main.indexOf('waitUntilReady: isGuiSmokeMode()');
  const readinessAdapter = main.slice(readinessAdapterStart, readinessAdapterStart + 800);
  assert.ok(/guiSmokeKoboldCppStartCount\s*!==\s*2[\s\S]{0,500}signal\.addEventListener\('abort'/u.test(readinessAdapter),
    'GUI smokeには停止までreadinessを保留する合成起動を含めてください');
  assert.ok(/processStartupStopEnabled[\s\S]{0,1600}processStop\.click\(\)[\s\S]{0,500}processStartupStoppedVisible/u.test(main),
    'GUI smokeは起動中の実停止buttonを操作し、停止後の状態を確認してください');
  assert.ok(/koboldcppStartupCancelledVisible:\s*checks\.koboldcppStartupCancelledVisible/u.test(main),
    'GUI smoke結果へ起動取消の受け入れ結果を含めてください');
});

test('Electron startup follows the legacy automatic KoboldCpp acquire-and-start path', () => {
  assert.match(projectUi, /void startKoboldCppFromUi\(\);/u,
    'アプリ起動時に既存のKoboldCpp start操作を実行してください');
  assert.match(main, /ensureInstallation:\s*async\s*\(\{\s*signal\s*\}\s*=\s*\{\}\)\s*=>\s*\{[\s\S]{0,500}installLatest\('auto',\s*\{\s*signal\s*\}\)/u,
    '未導入時は公式release取得Applicationをauto buildで呼び出してください');
  assert.match(main, /if \(error\?\.code === 'ENOENT'\) return null/u,
    'manifest欠損だけを未導入として扱い、破損・I/O失敗は隠さないでください');
});
