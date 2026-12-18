import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('実行停止は専用ボタンから操作し実GUIで基準復元まで確認する', async () => {
  const [html, ui, main] = await Promise.all(['index.html', 'project-ui.js', 'main.js']
    .map((name) => readFile(new URL(`../../src/electron/${name}`, import.meta.url), 'utf8')));
  assert.match(html, /id="conversation-stop"[^>]*type="button"[^>]*hidden/u);
  assert.match(ui, /conversation\.stopWorkflow\(operation\.id\)/u);
  assert.match(ui, /workflowOperation\.id/u);
  assert.match(main, /workflowStopRestoresBaseline/u);
});

test('停止と失敗の実GUIはセッション実行表示の解除と会話操作の復帰を検査する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const stop = main.slice(main.indexOf('let workflowStopRestoresBaseline'), main.indexOf('let failedTurnRecoveryVerified'));
  const failure = main.slice(main.indexOf('let failedTurnRecoveryVerified'), main.indexOf('const requestQueueAutoDispatchGate'));
  for (const flow of [stop, failure]) {
    assert.match(flow, /sessionBusyBeforeFinish/u);
    assert.match(flow, /sessionIndicatorCleared/u);
    assert.match(flow, /composerRestored/u);
  }
  assert.match(stop, /実行を停止し、開始前の状態に戻しました。/u);
  assert.match(stop, /conversation-entries'\)\.getAttribute\('aria-busy'\) === 'false'/u);
  assert.match(stop, /!document\.querySelector\('#conversation-submit'\)\.disabled/u);
  assert.match(stop, /Workflow stop smoke did not start: /u);
  assert.match(failure, /完了できません/u);
});
