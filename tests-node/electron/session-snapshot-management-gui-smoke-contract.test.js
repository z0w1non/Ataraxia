import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('GUI smokeは選択中の合成Sessionで復帰点作成・取消・復元・確認削除まで画面経路を通す', async () => {
  const main = await readFile(path.join(root, 'src/electron/main.js'), 'utf8');
  assert.match(main, /Session復帰点管理/u);
  assert.match(main, /const sessionId = \$\{JSON\.stringify\(sessionResult\.sessionId\)\}/u,
    '直前の分岐smokeで選択されたSessionを使い、最近一覧の順位を変えないでください');
  assert.match(main, /data-manage-session-snapshots/u);
  assert.match(main, /#session-snapshot-create/u);
  assert.match(main, /__ataraxiaGuiSmokeSetValue\('#session-snapshot-name', name\)/u);
  assert.doesNotMatch(main, /nameInput\.value = name/u);
  assert.match(main, /listCheckpoints\(projectName, sessionId\)/u);
  assert.match(main, /getSnapshotStorage\(projectName, sessionId\)/u,
    'cleanup状態はdisabled propertyだけでなくApplicationから返るorphan数と照合してください');
  assert.match(main, /session-snapshot-cleanup-zero-orphans-disabled/u,
    'orphanがない状態でcleanupを無効にする根拠をGUI inspection ledgerへ記録してください');
  assert.match(main, /data-snapshot-action="restore"/u);
  assert.match(main, /restoreCancelPreservedConversation = !confirmation\.open && beforeCancel === afterCancel/u);
  assert.match(main, /sessionSnapshotManagementResult\.restoreConfirmationReopened[\s\S]{0,300}sessionSnapshotManagementResult\.restoredAndRendered/u,
    '復帰確認を再表示し、復元を確定して結果を受け入れgateへ含めてください');
  assert.match(main, /JSON\.stringify\(restoredConversation\.entries\) === JSON\.stringify\(beforeCancelConversation\.entries\)/u,
    'checkpoint復元後に会話entryの読戻しを比較してください');
  assert.match(main, /snapshot dialog close cleanup after restore[\s\S]*?checkpoint restore status update/u,
    '復元完了の画面ステータスが更新されてから受け入れ状態を記録してください');
  assert.match(main, /session-snapshot-confirm-action/u);
  assert.match(main, /session-snapshot-confirm-action'\)\.textContent === 'この復帰点を復元する'/u,
    '実際の日本語操作ラベルを検査してください');
  assert.match(main, /restoredAndRendered/u);
  assert.match(main, /snapshot dialog close cleanup after restore[\s\S]*?data-manage-session-snapshots[\s\S]*?checkpointItemAfterRestore[\s\S]*?data-snapshot-action="delete"/u,
    '復元で閉じた管理dialogを画面から再度開き、接続中の削除コントロールを取り直してください');
  assert.match(main, /data-snapshot-action="delete"/u);
  assert.match(main, /#session-snapshot-confirm-action/u);
  assert.match(main, /sessionSnapshotManagementWorks:/u);
  assert.match(main, /renderedEntries = \[\.\.\.document\.querySelectorAll\('#conversation-entries > li'\)\][\s\S]{0,650}?conversation-markdown-body\[data-quote-primary-body="true"\]/u,
    'Markdown描画後も会話entry種別と本文containerを復帰描画から照合してください');
  assert.match(main, /sessionSnapshotManagement: sessionSnapshotManagementResult/u,
    '構造化smoke結果に復帰点管理の安全な判定値を含めてください');
  assert.match(main, /restoreConversationRendered/u,
    '復元後の会話再描画を結果値へ反映してください');
  assert.match(main, /createSyntheticOrphanBlob/u,
    '所有する合成Sessionにhash検証可能な孤立blobを作る専用Portを注入してください');
  assert.match(main, /orphanCleanupCancelPreserved/u);
  assert.match(main, /未参照blobを削除する/u);
  assert.match(main, /sessionSnapshotManagementResult\.orphanCleanupConfirmed[\s\S]{0,160}sessionSnapshotManagementResult\.orphanCleanupReadback/u,
    'cleanup確認・実削除後の容量再読込を受け入れgateへ含めてください');
});

test('復帰点GUI smokeは保存完了後に一覧IPCを読み、書込み中manifestとの競合を避ける', async () => {
  const main = await readFile(path.join(root, 'src/electron/main.js'), 'utf8');
  const stage = main.indexOf("reportGuiSmokeStage('復帰点作成・復元');");
  const click = main.indexOf("document.querySelector('#session-snapshot-create').click();", stage);
  const saved = main.indexOf("statusElement?.dataset.operationState === 'saved'", click);
  const list = main.indexOf('window.ataraxia.sessions.listCheckpoints(projectName, sessionId)', click);
  assert.ok(stage >= 0 && click > stage && saved > click && list > saved,
    '保存完了statusを確認してからcheckpoints IPCを読み込んでください');
});

test('snapshot cleanupの確認文生成はnullのcheckpointを参照しない', async () => {
  const ui = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  assert.ok(/sessionSnapshotConfirmMessage\.textContent = operation === 'cleanup'[\s\S]{0,600}checkpoint\.checkpoint_name/u.test(ui),
    'cleanup文とcheckpoint操作文を分岐し、null checkpointのプロパティ評価を避けてください');
});

test('復帰点管理は例外本文を表示せず機械判定可能なerror codeを状態へ保持する', async () => {
  const ui = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const catchBlock = ui.slice(ui.indexOf("sessionSnapshotCreateForm.addEventListener('submit'"),
    ui.indexOf("sessionSnapshotCleanup.addEventListener('click'"));
  assert.match(catchBlock, /sessionSnapshotStatus\.dataset\.errorCode = typeof error\?\.code === 'string' \? error\.code : 'UNKNOWN_ERROR'/u,
    '復帰点保存の拒否理由をerror codeだけで合成GUIテストから観測してください');
  assert.match(catchBlock, /sessionSnapshotStatus\.dataset\.operationState = 'failed'/u);
  assert.match(catchBlock, /sessionSnapshotStatus\.dataset\.operationState = 'saved'/u);
  assert.doesNotMatch(catchBlock, /error\?\.message|String\(error\)/u,
    'IPC例外本文をUIまたはsmokeへ漏らさないでください');
});

test('snapshotの削除とcleanup結果は容量を再読込した後にstatusへ表示する', async () => {
  const ui = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  assert.ok(/await refreshSessionSnapshotManagement\(\);\s*sessionSnapshotStatus\.textContent = formatUi`復帰点/u.test(ui),
    'checkpoint削除の成功statusを一覧更新に消されない順序で表示してください');
  assert.ok(/await refreshSessionSnapshotManagement\(\);\s*sessionSnapshotStatus\.textContent = formatUi`未参照データ/u.test(ui),
    '孤立blob cleanupの成功statusを一覧更新に消されない順序で表示してください');
});
