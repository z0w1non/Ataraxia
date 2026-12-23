import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('復帰点と孤立データの待機はDOM通知と非同期読取を共有する', async () => {
  for (const name of ['gui-smoke-session-snapshot.js', 'gui-smoke-orphan-cleanup.js']) {
    const source = await readFile(path.join(root, 'src/electron', name), 'utf8');
    assert.match(source, /await waitForState\(predicate, Boolean/u);
    assert.match(source, /MutationObserver/u);
    assert.doesNotMatch(source, /setTimeout\(resolve, 20\)/u);
  }
  const main = await readFile(path.join(root, 'src/electron/main.js'), 'utf8');
  assert.equal((main.match(/inspectSessionSnapshotRoundTrip\.toString\(\)[^\n]*waitForGuiSmokeState\.toString\(\)/gu) ?? []).length, 2);
  assert.equal((main.match(/inspectOrphanCleanup\.toString\(\)[^\n]*waitForGuiSmokeState\.toString\(\)/gu) ?? []).length, 2);
});

test('孤立blobの削除確認は表示版と非表示版で共有し実ファイルも確認する', async () => {
  const main = await readFile(path.join(root, 'src/electron/main.js'), 'utf8');
  assert.ok((main.match(/inspectOrphanCleanup\.toString\(\)/gu) ?? []).length >= 2);
  assert.match(main, /result\.orphanCleanup[\s\S]{0,400}?isSyntheticOrphanBlobAbsent\(\)/u);
});

test('GUI smokeは選択中の合成Sessionで復帰点作成・取消・復元・確認削除まで画面経路を通す', async () => {
  const main = await readFile(path.join(root, 'src/electron/main.js'), 'utf8');
  const probe = await readFile(path.join(root, 'src/electron/gui-smoke-session-snapshot.js'), 'utf8');
  const runner = await readFile(path.join(root, 'tests-node/run-electron-hidden-ui-smoke.js'), 'utf8');
  assert.match(main, /Session復帰点管理/u);
  assert.ok((main.match(/inspectSessionSnapshotRoundTrip\.toString\(\)/gu) ?? []).length >= 2);
  for (const field of ['createdAndRendered', 'restoreConfirmationShown', 'restoreCancelPreservedConversation',
    'restoreConfirmationReopened', 'restoreDialogClosed', 'restoreStatusMatches', 'restoreEntriesMatch',
    'restoredAndRendered', 'deleteConfirmationShown', 'deletedAndRendered', 'disabledMatchesStorage', 'dialogClosed']) {
    const access = field === 'disabledMatchesStorage' ? 'sessionSnapshotCleanup?.' + field : field;
    const used = (source) => source.includes('result.sessionSnapshot.' + access)
      || source.includes('result.sessionSnapshot?.' + access);
    assert.ok(probe.includes(field) && used(main) && used(runner), field);
  }
  for (const operation of ['data-manage-session-snapshots', '#session-snapshot-create', 'listCheckpoints(projectName, sessionId)',
    'getSnapshotStorage(projectName, sessionId)', 'session-snapshot-cleanup-zero-orphans-disabled',
    'data-snapshot-action="restore"', 'data-snapshot-action="delete"', '#session-snapshot-confirm-action',
    'conversation-markdown-body', 'checkpointConversation.entries', 'conversation.get']) assert.ok(probe.includes(operation), operation);
  assert.match(main, /createSyntheticOrphanBlob/u);
  assert.match(main, /sessionSnapshotManagementResult\.orphanCleanupConfirmed[\s\S]{0,160}sessionSnapshotManagementResult\.orphanCleanupReadback/u);
  const cleanup = await readFile(path.join(root, 'src/electron/gui-smoke-orphan-cleanup.js'), 'utf8');
  assert.match(cleanup, /未参照blobを削除する/u);
  assert.match(cleanup, /getSnapshotStorage\(projectName, sessionId\)/u);
});

test('復帰点GUI smokeは保存完了後に一覧IPCを読み、書込み中manifestとの競合を避ける', async () => {
  const probe = await readFile(path.join(root, 'src/electron/gui-smoke-session-snapshot.js'), 'utf8');
  const click = probe.indexOf("document.querySelector('#session-snapshot-create').click();");
  const saved = probe.indexOf("statusElement?.dataset.operationState === 'saved'", click);
  const list = probe.indexOf('window.ataraxia.sessions.listCheckpoints(projectName, sessionId)', click);
  assert.ok(click >= 0 && saved > click && list > saved);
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

test('セッション操作スモークは更新後の行から現在のボタンを照合する', async () => {
  const source = await readFile(path.join(root, 'src/electron/gui-smoke-session-management.js'), 'utf8');
  assert.match(source, /currentFlagButton\(flag\)\?\.textContent/u);
  assert.match(source, /const currentProjectRow = \(\) => \[\.\.\.document\.querySelectorAll/u,
    '保存後に再描画されたProject行から操作対象を再取得してください');
  assert.match(source, /const currentFlagButton = \(flag\) => \[\.\.\.\(currentProjectRow\(\)/u);
});
