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
  assert.match(html, /id="project-delete-dialog"[\s\S]*?プロジェクトの配下データもすべて削除され、元に戻せません[\s\S]*?id="project-delete-cancel"[^>]*autofocus[\s\S]*?id="project-delete-confirm"[^>]*class="danger"[\s\S]*?プロジェクトを削除する/u);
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
  assert.match(flow, /cancelButtonClicked\s*:\s*!dialog\?\.open/u,
    'click後にdialogが閉じたことを確認してください');
  assert.match(flow, /focusReturned\s*:\s*document\.activeElement\s*===\s*trigger/u,
    '取消後に削除triggerへfocusが戻ることを確認してください');
  assert.match(flow, /preservedProjectAndSession\s*:[\s\S]*projectsAfterCancel\.includes\(targetName\)[\s\S]*projectsAfterCancel\.includes\(siblingName\)/u,
    '取消で対象Projectと隣接Project・選択Sessionが保たれることを確認してください');
  assert.match(main, /checks\.projectDeleteCancelButtonClickedAndPreservedState\s*=\s*projectDeleteInitialCancelClosed\.cancelButtonClicked\s*&&\s*projectDeleteInitialCancelClosed\.preservedProjectAndSession/u,
    '取消buttonの操作結果をGUI smoke合否へ接続してください');
});
