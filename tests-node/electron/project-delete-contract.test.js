import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [html, ui, preload, ipc, main] = await Promise.all([
  readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/preload.cjs', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/project-ipc.js', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
]);

test('project deletion is a named irreversible confirmation with cancel-first focus and a quiesced trusted route', () => {
  assert.match(html, /id="project-delete-dialog"[\s\S]*?プロジェクトの配下データもすべて削除され、元に戻せません[\s\S]*?id="project-delete-cancel"[^>]*autofocus[\s\S]*?id="project-delete-confirm"[^>]*class="danger ui-button"[\s\S]*?プロジェクトを削除する/u);
  assert.match(ui, /project-delete-dialog/u);
  assert.match(ui, /projects\.delete\(projectName\)/u);
  assert.match(ui, /projectDeleteDialog\.addEventListener\('close'/u);
  assert.match(preload, /projects:[\s\S]*delete: \(name\) => ipcRenderer\.invoke\('ataraxia:projects:delete', name\)/u);
  assert.match(ipc, /withProjectQuiesced\(name,[\s\S]*application\.deleteProject\(name\)/u);
});

test('GUI smokeはProject削除の取消buttonをclickし、取消後の不変状態とfocusを検証する', () => {
  const flowStart = main.indexOf('const projectDeleteInitialCancelClosed = await mainWindow.webContents.executeJavaScript');
  const flowEnd = main.indexOf('mainWindow.setZoomFactor(2);', flowStart);
  const flow = main.slice(flowStart, flowEnd);
  assert.match(flow, /const cancel = document\.querySelector\('#project-delete-cancel'\);\s*cancel\?\.click\(\)/u,
    '取消buttonの実クリックで取消経路を通してください');
  assert.match(flow, /const focusDeadline = Date\.now\(\) \+ 1000;\s*await \(\$\{guiBooleanWaitExpression\}\)\(\(\) => !\(document\.activeElement !== focusTarget\(\)\),\s*Math\.max\(1, focusDeadline - Date\.now\(\)\)\)/u,
    'native dialog focus復元の遅延を許容し、可視の起点へ復帰してから判定してください');
  assert.match(flow, /cancelButtonClicked\s*:\s*!dialog\?\.open/u,
    'click後にdialogが閉じたことを確認してください');
  assert.match(flow, /focusReturned\s*:\s*document\.activeElement\s*===\s*focusTarget\(\)/u,
    '取消後に可視のProject操作起点へfocusが戻ることを確認してください');
  assert.match(flow, /preservedProjectAndSession\s*:[\s\S]*projectsAfterCancel\.includes\(targetName\)[\s\S]*projectsAfterCancel\.includes\(siblingName\)/u,
    '取消で対象Projectと隣接Project・選択Sessionが保たれることを確認してください');
  assert.match(main, /checks\.projectDeleteCancelButtonClickedAndPreservedState\s*=\s*projectDeleteInitialCancelClosed\.cancelButtonClicked\s*&&\s*projectDeleteInitialCancelClosed\.preservedProjectAndSession/u,
    '取消buttonの操作結果をGUI smoke合否へ接続してください');
});

test('GUI smokeは削除確認dialogのcancel focusが復帰するまで削除を実行しない', () => {
  const start = main.indexOf('const projectDeletionCompletion = await mainWindow.webContents.executeJavaScript');
  const end = main.indexOf('const projectDeleteDirectoryAbsent', start);
  const flow = main.slice(start, end);
  assert.match(flow, /if \(projectActionsMenu && !projectActionsMenu\.matches\(':popover-open'\)\) trigger\?\.click\(\);[\s\S]{0,1000}deleteAction\?\.click\(\);[\s\S]{0,250}const confirmationFocusDeadline = Date\.now\(\) \+ 1000;[\s\S]{0,260}document\.activeElement !== document\.querySelector\('#project-delete-cancel'\)/u,
    '取消後にProject操作menuを再度開いて削除actionを選び、native autofocusを待ってください');
  assert.match(flow, /if \(confirmationRefocusedCancel\) document\.querySelector\('#project-delete-confirm'\)\.click\(\)/u,
    'cancelにfocusできない確認dialogでは破壊操作を続行しないでください');
});

test('Project削除dialogはnative focus復帰後にも可視起点へfocusを戻す', () => {
  assert.match(ui, /connectDialogFocusReturn\(projectDeleteDialog,\s*\(\)\s*=>\s*\{[\s\S]*?projectDeleteFocusReturnTarget[\s\S]*?\[data-project-accordion\][\s\S]*?isConnected[\s\S]*?\}\)/u,
    'hoverで隠れる操作Popover起点ではなく、同じProjectの常設アコーディオンへfocusを戻してください');
  assert.match(ui, /projectDeleteFocusReturnTarget\s*=\s*trigger/u);
  const openStart = ui.indexOf('function openProjectDeleteConfirmation');
  const openEnd = ui.indexOf('projectDeleteCancel.addEventListener', openStart);
  assert.match(ui.slice(openStart, openEnd), /trigger\?\.getAttribute\('popovertarget'\)[\s\S]{0,220}hidePopover\(\)[\s\S]{0,180}projectDeleteDialog\.showModal\(\)/u,
    'modalを開く前に起点を覆うProject操作Popoverを閉じてfocus復帰可能にしてください');
  assert.match(ui, /setTimeout\(\(\)\s*=>\s*\{\s*if\s*\(projectDeleteFocusReturnTarget === trigger\) projectDeleteFocusReturnTarget = undefined;\s*\},\s*900\)/u,
    '共有focus復帰Adapterが非同期に起点を解決するまで参照を保持してください');
});

test('English GUI smokeはProject削除取消後に常時表示のアコーディオンへfocusを確認する', () => {
  const start = main.indexOf('const projectDeletionCompletion = await mainWindow.webContents.executeJavaScript');
  const end = main.indexOf('const projectDeleteDirectoryAbsent', start);
  const flow = main.slice(start, end);
  assert.match(flow, /const focusTarget = projectRow\?\.querySelector\('\[data-project-accordion\]'\)/u);
  assert.match(flow, /const focusDeadline = Date\.now\(\) \+ 1000;[\s\S]{0,220}document\.activeElement !== focusTarget[\s\S]{0,180}setTimeout\(resolve, 20\)/u,
    'English GUI smokeもnative dialogの遅延focus復帰を待ってから結果を判定してください');
  assert.match(flow, /const cancelRestoredFocus = !dialog\?\.open && document\.activeElement === focusTarget/u);
});

test('GUI smokeは一時通知を削除前から監視し、通知が消えた後も成功を検出する', () => {
  const start = main.indexOf('const projectDeleteCancelResult = await mainWindow.webContents.executeJavaScript');
  const end = main.indexOf("reportGuiSmokeStage('Project削除')", start);
  const flow = main.slice(start, end);
  assert.match(flow, /const statusElement = document\.querySelector\('#project-status'\)/u);
  assert.match(flow, /const statusObserver = new MutationObserver/u);
  assert.match(flow, /statusObserver\.observe\(statusElement, \{ childList: true, characterData: true, subtree: true \}\)/u);
  assert.match(flow, /confirm\?\.click\(\)/u);
  assert.match(flow, /statusObserver\.disconnect\(\)/u);
  assert.match(flow, /successAnnounced\s*:\s*successToastObserved/u);
});
