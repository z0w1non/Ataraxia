import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const runner = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');
const report = await readFile(new URL('./gui-smoke-report.js', import.meta.url), 'utf8');
const packagedSummary = await readFile(new URL('./packaged-gui-smoke-summary.js', import.meta.url), 'utf8');
const packagedRunner = await readFile(new URL('../run-packaged-electron-smoke.js', import.meta.url), 'utf8');

test('Electron GUI smokeは配布実行可能ファイルの起動失敗を合成設定で注入する', () => {
  assert.match(runner, /startupFailureConfigDirectory/u,
    '設定pathにdirectoryを指定して設定読込失敗を再現してください');
  assert.match(runner, /application-start-failed/u,
    'startup failure eventを実ログで検査してください');
  assert.match(runner, /main-window-created/u,
    '失敗前にmain windowが生成されないことを確認してください');
  assert.match(runner, /startupFailureLogged/u,
    '起動失敗の記録をGUI smoke受入れ結果へ含めてください');
  assert.match(runner, /startupFailureExitCode/u,
    '失敗を注入したprocessの終了状態を証拠に含めてください');
  assert.match(runner, /startupFailureExitCode !== 1/u,
    '起動失敗を終了コード1としてGUI smokeの受け入れ条件にしてください');
  assert.match(report, /startupFailureLogged:\s*result\.startupFailureLogged/u,
    '失敗イベントの判定を提出用GUI smoke summaryへ含めてください');
  assert.match(report, /startupFailureExitCode:\s*Number\.isInteger\(result\.startupFailureExitCode\)/u,
    '起動失敗processの終了コードを提出用summaryへ含めてください');
  assert.match(packagedSummary, /summary\.startupFailureLogged === true && summary\.startupFailureExitCode === 1/u,
    '配布版smokeの最終証拠でも起動失敗ログと非ゼロ終了を必須にしてください');
  assert.match(packagedSummary, /summary\.startupFailureDefaultPathUsed === true && typeof summary\.startupFailureLogPath === 'string'/u,
    'Windows配布smokeは通常ログ経路と出力先pathを証拠化してください');
  assert.match(packagedRunner, /startupFailureLogPath: packagedGuiEvidence\.startupFailureLogPath/u,
    '配布版smokeの提出JSONへ実際に確認したlog pathを転送してください');
});

test('起動失敗smokeは隔離した利用者データのログへ実際に記録する', () => {
  assert.match(runner, /let startupFailureDefaultPathUsed = false;/u,
    'startup pathの証跡はGUI smokeの証拠生成scopeから参照できる変数として保持してください');
  assert.doesNotMatch(runner, /startupFailureUsesDefaultPath/u,
    'ブロック内変数を後続の証拠生成から参照しないでください');
  assert.match(runner, /startupFailureLogPath = path\.join\(userDataDirectory, 'logs'/u,
    '失敗時のログも合成領域から読み取ってください');
  assert.match(runner, /startupFailureArguments = [\s\S]*?'--ataraxia-gui-smoke', ownerId/u,
    '起動失敗の子processにも所有マーカー付きの隔離領域を指定してください');
});
