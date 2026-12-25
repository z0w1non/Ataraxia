import test from 'node:test';
import { readFile as readSource } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [html, renderer, smoke, css, locale] = await Promise.all([
  readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8'),
  readFile(new URL('../../locales/electron-ui-static-en.json', import.meta.url), 'utf8'),
]);

test('Workflow状態は選択Sessionに結び付いたライブstatusとaria-busyで公開する', () => {
  assert.match(html, /<p id="workflow-status" role="status" aria-live="polite" aria-atomic="true"><\/p>/u,
    '共通Toastへ送るWorkflow通知を用意してください');
  assert.match(renderer, /const workflowStatus = document\.querySelector\('#workflow-status'\);/u);
  assert.match(renderer, /conversationForm\.setAttribute\('aria-busy', String\(sessionIsRunning\)\)/u,
    '選択中SessionのWorkflow実行状態を会話フォームのaria-busyへ反映してください');
  assert.match(renderer, /setPersistentOperationFeedback\(workflowStatus, sessionIsRunning \? translate\('Workflowを実行しています。依頼欄から順番待ちへ追加できます。'\) : ''\)/u,
    '選択Sessionの実行状態を復元してください');
  assert.match(renderer, /translate\('Workflowを実行しています。依頼欄から順番待ちへ追加できます。'\)/u);
  assert.match(css, /#workflow-status\s*\{[^}]*color:\s*var\(--secondary-text/u,
    '状態文言はテーマの意味色で表示してください');
  assert.match(css, /#workflow-status:empty\s*\{[^}]*display:\s*none/u,
    '状態がないときは余分な空領域を作らないでください');
  const translations = JSON.parse(locale);
  assert.equal(translations['Workflowを実行しています。依頼欄から順番待ちへ追加できます。'],
    'Workflow is running. Add requests to the queue from the request field.');
  assert.equal(translations['Workflowを完了できませんでした。接続設定と会話状態を確認してください。'],
    'Workflow could not be completed. Check the connection settings and conversation state.');
  assert.match(smoke, /workflowProgressDuringSessionSwitch/u,
    '遅延Workflow smokeで実行中表示とSession間の分離を検証してください');
  assert.match(smoke, /sourceWorkflowStatusLayoutValid/u,
    '実WindowのToast・Composer・viewport矩形からWorkflow通知の配置を評価してください');
});

test('Workflow完了・失敗statusは送信元Sessionが表示中のときだけ出す', () => {
  const submit = renderer.match(/conversationForm\.addEventListener\('submit',[\s\S]*?\n\}\);/u)?.[0] ?? '';
  assert.match(submit, /if \(isSelectedSession\(submittedSession\)\) workflowStatus\.textContent = translate\('Workflowが完了しました。'\)/u,
    '完了後のstatusを現在選択中のSessionへ誤表示しないでください');
  assert.ok(/if \(isSelectedSession\(submittedSession\)\)\s*\{[\s\S]*?setPersistentOperationFeedback\(workflowStatus, formatSnapshotCapacityFailure\(error\)\s*\?\? translate\('Workflowを完了できませんでした。接続設定と会話状態を確認してください。'\)\)/u.test(submit),
    '失敗statusと書式引数を送信元Sessionへ関連付けてください');
  assert.match(smoke, /workflowProgressDuringSessionSwitch/u,
    '完了後のstatus分離を可視GUI smokeの合否へ含めてください');
  assert.match(smoke, /workflowStatusLayout: conversationResult\.workflowStatusLayout/u,
    '実配置値をGUI smokeの最終証跡へ含めてください');
});

test('別SessionでWorkflowが完了した結果は、後から送信元へ戻ってもstatusとして再通知しない', () => {
  const sourceRestored = smoke.match(/const sourceRestoredWithoutSubmittedDraft =([\s\S]*?);/u)?.[1] ?? '';
  assert.ok(sourceRestored && /workflow-status[\s\S]{0,80}textContent === ''/u.test(sourceRestored),
    '会話結果を再読込して送信元へ戻った後、完了時に見ていなかったstatusを遡及表示しないでください');
});
test('切替スモークは独立した進捗通知を確認する', async () => {
  const main = await readSource(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const probe = main.slice(main.indexOf('const sessionSwitchGate ='), main.indexOf('const stopGate ='));
  assert.doesNotMatch(probe, /project-status.*workflow-status|project-status.*=== workflowStatus\.textContent/u);
  assert.match(probe, /workflowStatus\?\.textContent/u);
});
