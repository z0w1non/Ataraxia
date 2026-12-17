import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('送信前に再描画後の選択と履歴読込を待ち、失敗時に操作ごとの結果を残す', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const probe = source.slice(source.indexOf('const sessionSwitchGate ='), source.indexOf('const stopGate ='));
  assert.match(probe, /originalSelectionReady/u);
  assert.match(probe, /#conversation-entries[\s\S]{0,120}aria-busy/u);
  assert.match(probe, /sessionSwitchProbeDiagnostics/u);
});

test('GUI smoke pauses a real workflow, switches Session, preserves draft and restores the source', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(source.includes('guiSmokeWorkflowGate'), '合成Roleを制御可能な待機点で停止してください');
  assert.ok(source.includes('sessionSwitchDuringWorkflow'), 'Session切替中Workflowの結果を合否へ含めてください');
  assert.ok(source.includes('submit.click()') && source.includes('data-session-select') && source.includes('aria-pressed'),
    '表示されたSession選択buttonを使い、非同期中に別Sessionへ移動してください');
  assert.ok(source.includes('Draft for alternate session during workflow'),
    '実行中に選択したSessionで下書きを入力し、保持を確認してください');
  assert.ok(/sessionSwitchDuringWorkflow:\s*conversationResult\.sessionSwitchDuringWorkflow/u.test(source),
    '結果をGUI smoke出力へ含めてください');
  assert.ok(/sessionSwitchDuringWorkflow:\s*checks\.sessionSwitchDuringWorkflow/u.test(source),
    '結果をGUI smoke合否へ含めてください');
});

test('Session切替smokeはaria-pressedだけで復帰完了とせずComposerと状態表示の消去まで待つ', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const workflowCompletion = source.match(/const sourceRestoredDeadline = Date\.now\(\) \+ 5000;[\s\S]*?const sourceRestoredWithoutSubmittedDraft/u)?.[0] ?? '';
  assert.match(workflowCompletion, /input\.value !== ''/u);
  assert.match(workflowCompletion, /input\.disabled/u);
  assert.match(workflowCompletion, /#workflow-status[\s\S]{0,120}aria-busy/u);
  assert.ok(workflowCompletion.includes("document.querySelector('#workflow-status')?.textContent !== ''"),
    '別Session表示中に完了したWorkflowの一時statusを復帰後に遡及表示しないこと');
  const followUpCompletion = source.match(/const restored = await waitFor\([\s\S]*?const retryEnabled = Boolean\([\s\S]*?\);/u)?.[0] ?? '';
  assert.match(followUpCompletion, /#project-status/u);
  assert.match(followUpCompletion, /retry\.disabled/u);
  assert.match(followUpCompletion, /buttonFor\(targetId\)\?\.disabled/u);
});

test('GUI smokeはSession一覧の再描画後に対象ボタンを取り直して選択状態を読む', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const mediaSwitch = source.slice(source.indexOf('const switched = await mainWindow.webContents.executeJavaScript', source.indexOf('const mediaSessionSwitchGate')),
    source.indexOf('mediaSessionSwitchGate.release()'));
  const followUpSwitch = source.slice(source.indexOf('const switched = await mainWindow.webContents.executeJavaScript', source.indexOf('const followUpSessionSwitchGate')),
    source.indexOf('followUpSessionSwitchGate.release()'));
  assert.match(mediaSwitch, /buttonFor\(targetId\)\?\.getAttribute\('aria-pressed'\)/u);
  assert.match(followUpSwitch, /buttonFor\(targetId\)\?\.getAttribute\('aria-pressed'\)/u);
});
