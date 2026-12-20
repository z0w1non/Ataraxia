import test from 'node:test';
import assert from 'node:assert/strict';
import { createGuiSmokeWindowController } from '../../src/electron/gui-smoke-window-controller.js';
import { readFile } from 'node:fs/promises';

test('実入力前は復元してfocusし、猶予後に自動最小化する', () => {
  const calls = [];
  const timers = [];
  let minimized = true;
  const window = {
    isDestroyed: () => false,
    isMinimized: () => minimized,
    restore: () => { calls.push('restore'); minimized = false; },
    show: () => calls.push('show'),
    minimize: () => { calls.push('minimize'); minimized = true; },
    focus: () => calls.push('focus'),
  };
  const controller = createGuiSmokeWindowController(window, true, {
    schedule: (callback, delay) => { timers.push({ callback, delay }); return timers.length; },
    cancel: (id) => calls.push(`cancel:${id}`),
  });
  controller.prepareForDisplay();
  controller.prepareForInput();
  assert.deepEqual(calls, ['restore', 'show', 'focus']);
  assert.equal(timers[0].delay, 180_000);
  timers[0].callback();
  assert.deepEqual(calls, ['restore', 'show', 'focus', 'minimize']);
});

test('実表示検査を開始すると自動最小化timerを取り消す', () => {
  const calls = [];
  let minimized = true;
  const window = { isDestroyed: () => false, isMinimized: () => minimized,
    restore: () => { calls.push('restore'); minimized = false; },
    minimize: () => { calls.push('minimize'); minimized = true; }, focus: () => calls.push('focus') };
  const controller = createGuiSmokeWindowController(window, true, {
    schedule: () => 42, cancel: (id) => calls.push(`cancel:${id}`),
  });
  controller.prepareForInput();
  controller.prepareForDisplay();
  assert.deepEqual(calls, ['restore', 'focus', 'cancel:42']);
});

test('複合GUI操作ではfocusを保てる可視時間を呼び出し単位で指定できる', () => {
  const timers = [];
  const window = { isDestroyed: () => false, isMinimized: () => false,
    restore() {}, minimize() {}, focus() {} };
  const controller = createGuiSmokeWindowController(window, true, {
    schedule: (callback, delay) => { timers.push({ callback, delay }); return timers.length; }, cancel() {},
  });
  controller.prepareForInput({ minimizeAfterMs: 30_000 });
  assert.equal(timers[0].delay, 30_000);
});

test('GUI smokeの全入力区間は長い実操作中にWindowを自動最小化しない', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.doesNotMatch(main, /prepareForInput\(\{\s*minimizeAfterMs:\s*(?:[1-9]\d{0,4}|30_000)\s*\}\)/u,
    '長いGUI操作を含む区間に30秒以下の自動最小化猶予を設定しないでください');
  assert.match(main, /prepareForInput\(\{ minimizeAfterMs: 180_000 \}\)/u,
    'GUI実操作区間はsmoke全体の期限まで表示とOS focusを保ってください');
  const source = await readFile(new URL('../../src/electron/gui-smoke-window-controller.js', import.meta.url), 'utf8');
  assert.match(source, /inputVisibilityMs = 180_000/u,
    '呼出し側の既定focus猶予も短時間でWindowを最小化しないよう統一してください');
});

test('可視性確認後の自動操作区間ではGUI smokeだけを最小化する', () => {
  const calls = [];
  let minimized = false;
  const window = {
    isDestroyed: () => false,
    isMinimized: () => minimized,
    minimize: () => { calls.push('minimize'); minimized = true; },
    restore: () => { calls.push('restore'); minimized = false; },
    focus: () => calls.push('focus'),
  };
  const controller = createGuiSmokeWindowController(window, true);
  controller.minimizeDuringAutomation();
  controller.minimizeDuringAutomation();
  assert.deepEqual(calls, ['minimize']);
  controller.prepareForDisplay();
  assert.deepEqual(calls, ['minimize', 'restore']);
});

test('通常起動と破棄済みWindowは自動最小化しない', () => {
  const calls = [];
  const window = { isDestroyed: () => false, isMinimized: () => false,
    minimize: () => calls.push('minimize'), restore: () => calls.push('restore'), focus: () => calls.push('focus') };
  createGuiSmokeWindowController(window, false).minimizeDuringAutomation();
  createGuiSmokeWindowController({ ...window, isDestroyed: () => true }, true).minimizeDuringAutomation();
  assert.deepEqual(calls, []);
});

test('通常起動ではウィンドウ状態を変更しない', () => {
  const calls = [];
  const window = { isDestroyed: () => false, isMinimized: () => false,
    restore: () => calls.push('restore'), focus: () => calls.push('focus') };
  const controller = createGuiSmokeWindowController(window, false);
  controller.prepareForDisplay();
  controller.prepareForInput();
  assert.deepEqual(calls, []);
});

test('GUI smokeは初期可視状態を記録してから自動操作区間だけ最小化する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const reportStart = main.indexOf('function reportGuiSmokeStage(stage)');
  const reportEnd = main.indexOf('\n}', reportStart);
  const report = main.slice(reportStart, reportEnd);
  const initialVisibility = main.indexOf('const rendererResult = await mainWindow.webContents.executeJavaScript');
  const minimize = main.indexOf('guiSmokeWindowController?.minimizeDuringAutomation()', initialVisibility);
  const restoreForLayout = main.indexOf('guiSmokeWindowController?.prepareForDisplay()', minimize);
  const modelLayout = main.indexOf('const modelSettingsResult =', restoreForLayout);
  const firstInput = main.indexOf('guiSmokeWindowController?.prepareForInput()', minimize);
  assert.ok(initialVisibility >= 0 && minimize > initialVisibility && restoreForLayout > minimize
      && modelLayout > restoreForLayout && firstInput > minimize,
    '初期可視確認後に最小化し、実レイアウト検査または実入力より前に復元してください');
  assert.match(main, /if \(guiSmoke && typeof mainWindow\.showInactive === 'function'\) mainWindow\.showInactive\(\)/u);
  assert.match(main, /GUI smoke stage: \$\{stage\} \(minimized=\$\{mainWindow\?\.isMinimized\(\) \?\? false\}\)/u,
    'GUI smoke stageに実際の最小化状態を記録してください');
  assert.match(main, /guiSmokeWindowController\?\.prepareForInput\(\);\s*mainWindow\.webContents\.sendInputEvent\(/u,
    '実入力列の直前にウィンドウを復元してフォーカスしてください');
  assert.equal((main.match(/guiSmokeWindowController\?\.prepareForInput\(\);/gu) ?? []).length, 10,
    '手動最小化・GUIフォーカス喪失後の実入力列と共有ホバー検査に復元処理を対応させてください');
  assert.match(main, /guiSmokeWindowController\?\.prepareForInput\(\);\s*const sharedHoverLayouts = await inspectSharedHoverLayouts/u);
  const conversationInput = main.indexOf('guiSmokeWindowController?.prepareForInput();', initialVisibility);
  const conversationRestore = main.indexOf('guiSmokeWindowController?.prepareForInput({ minimizeAfterMs: 180_000 });', conversationInput);
  const conversationOperation = main.indexOf('const conversationResult = await mainWindow.webContents.executeJavaScript', conversationRestore);
  assert.ok(conversationInput > initialVisibility && conversationRestore > conversationInput
      && conversationOperation > conversationRestore,
    '実キーボード操作後の会話dialog操作前に復元してfocusを保ってください');
});

test('GUI smokeはダイアログ・focus検証を始める前に実Windowを入力可能状態にする', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const runStart = main.indexOf('async function runGuiSmoke(');
  const runBodyStart = main.indexOf('try {', runStart);
  const firstRendererOperation = main.indexOf('await mainWindow.webContents.executeJavaScript', runBodyStart);
  const prepareInput = main.indexOf('guiSmokeWindowController?.prepareForInput({ minimizeAfterMs: 180_000 })', runBodyStart);
  assert.ok(runStart >= 0 && runBodyStart >= 0 && prepareInput > runBodyStart && prepareInput < firstRendererOperation,
    '非アクティブ表示のまま操作を始めず、GUI smoke全体の期限まで入力可能な状態を保ってください');
});

test('会話分岐マップの実表示状態・focus検証前に手動最小化を解除する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const stage = main.indexOf("reportGuiSmokeStage('会話操作');");
  const branch = main.indexOf('const sessionBranchNavigationResult =', stage);
  assert.ok(stage >= 0 && branch > stage);
  const boundary = main.slice(stage, branch);
  assert.match(boundary, /guiSmokeWindowController\?\.prepareForDisplay\(\)/u,
    '分岐Sessionの実表示状態とdialog focusを測る区間ではWindowを復元してください');
});

test('長時間の復帰点smokeは開始前に個別stageを出す', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const branch = main.indexOf("reportGuiSmokeStage('会話分岐マップ完了');");
  const snapshotStage = main.indexOf("reportGuiSmokeStage('復帰点作成・復元');", branch);
  const snapshotOperation = main.indexOf('let sessionSnapshotManagementResult = await mainWindow.webContents.executeJavaScript', branch);
  const orphanStage = main.indexOf("reportGuiSmokeStage('未参照blob確認・削除');", snapshotOperation);
  const orphanOperation = main.indexOf('const orphanCleanupResult = await mainWindow.webContents.executeJavaScript', snapshotOperation);
  const snapshotFailure = main.indexOf("logger.write('gui-smoke-session-snapshot-failed'", snapshotOperation);
  const orphanFailure = main.indexOf("logger.write('gui-smoke-orphan-cleanup-failed'", orphanOperation);
  const orphanReadback = main.indexOf('const orphanBlobFileAbsent =', orphanOperation);
  assert.ok(snapshotStage > branch && snapshotStage < snapshotOperation,
    '復帰点作成・復元の開始を操作前に記録してください');
  assert.ok(orphanStage > snapshotOperation && orphanStage < orphanOperation,
    '未参照blob cleanupの開始を操作前に記録してください');
  assert.ok(snapshotFailure > snapshotOperation && snapshotFailure < orphanStage,
    'checkpoint失敗理由を次のGUI操作より前に記録してください');
  assert.ok(orphanFailure > orphanOperation && orphanFailure < orphanReadback,
    'orphan cleanup失敗理由をファイル読戻しより前に記録してください');
});

test('文字サイズの実測前にWindowを復元する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const keyboardResult = main.indexOf('if (!maximumConversationTextReached)');
  const restore = main.indexOf('guiSmokeWindowController?.prepareForDisplay()', keyboardResult);
  const firstResponsiveMeasure = main.indexOf("await captureResponsiveViewportWidth('breakpoint-workspace-narrow'", keyboardResult);
  assert.ok(keyboardResult >= 0 && restore > keyboardResult && firstResponsiveMeasure > restore,
    '入力後の実Windowレイアウト計測を最小化状態で続けず、計測前に復元してください');
});

test('高倍率dialog表示の実測前にWindowを復元する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const probe = main.indexOf("logger.write('gui-smoke-project-renamed'");
  const restore = main.indexOf('guiSmokeWindowController?.prepareForDisplay()', probe);
  const zoomProbe = main.indexOf('mainWindow.webContents.setZoomFactor(2);', probe);
  assert.ok(probe >= 0 && restore > probe && zoomProbe > restore,
    'dialog高倍率描画・実矩形の計測前にWindowを復元してください');
});

test('Project削除dialogの200%実測前にWindowを復元する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const projectDelete = main.indexOf('const projectDeleteUiResult =');
  const restore = main.indexOf('guiSmokeWindowController?.prepareForDisplay()', projectDelete);
  const zoomLayout = main.indexOf('const zoomProjectDeleteLayout =', projectDelete);
  assert.ok(projectDelete >= 0 && restore > projectDelete && zoomLayout > restore,
    '200% Window寸法・Project削除dialog測定前にWindowを復元してください');
});
