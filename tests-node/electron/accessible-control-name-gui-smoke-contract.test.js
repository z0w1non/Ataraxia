import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('可視Electron smokeは表示中の操作コントロールのアクセシブル名を実DOMから監査する', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(source.includes('const accessibleNameAudit = await mainWindow.webContents.executeJavaScript'),
    '実Renderer DOMを調べるアクセシブル名監査を実行してください');
  assert.match(source, /if \(!settingsPanel\.hidden\)[\s\S]{0,200}settings-close[\s\S]{0,300}const mainView = inspect\(true\)/u,
    '前のsmoke操作が設定画面に残しても、生成画面へ戻してからmainViewを測定してください');
  assert.ok(source.includes("button, input, select, textarea, summary, a, [role=button], [role=tab]"),
    '標準操作要素と明示的roleを監査対象にしてください');
  assert.ok(source.includes('[role=option]') && source.includes('[role=treeitem]'),
    '複合選択・階層ナビゲーションの操作要素も監査してください');
  assert.ok(source.includes('visibleControlsHaveAccessibleNames: accessibleNameAudit.mainView.unnamed.length === 0')
    && source.includes('accessibleNameAudit.settingsView.unnamed.length === 0'),
    '表示中の無名操作要素がある場合にsmokeを失敗させてください');
  assert.ok(source.includes('settingsView') && source.includes('viewRestored'),
    '主画面と設定画面を別々に監査し、画面遷移を元へ戻すことも確認してください');
  const transitions = await readFile(new URL('../../src/electron/gui-smoke-view-transitions.js', import.meta.url), 'utf8');
  assert.ok(source.includes('viewControlRelationshipValid') && source.includes('inspectGuiViewTransitions.toString()')
    && transitions.includes("toggle.getAttribute('aria-controls')") && transitions.includes("toggle.getAttribute('aria-expanded')"),
    '実際の画面切替前後でaria-controlsとaria-expandedが対象panelの表示状態に一致するか確認してください');
  assert.match(source, /viewControlRelationshipValid:\s*accessibleNameAudit\.viewControlRelationshipValid/u,
    '切替状態とアクセシビリティ関連を名前監査とは独立したGUI合否項目にしてください');
  assert.ok(source.includes('viewTransitionFocusValid') && transitions.includes('document.activeElement === expected')
    && transitions.includes('focus(search)') && transitions.includes('focus(request.disabled ? sessionSearch : request)'),
  'settings/conversation切替後の実focusをDOMから判定し、smoke結果に含めてください');
  assert.ok(source.includes('mountedDom: inspect(false)')
    && source.includes('mountedDom.unnamed.length === 0'),
    '閉じたdetailsとdialogを含むDOM内全操作要素も監査してください');
  assert.ok(source.includes('accessibleNameAudit'), '失敗診断へ監査結果を含めてください');
  const capture = await readFile(new URL('../../src/electron/gui-smoke-accessibility.js', import.meta.url), 'utf8');
  assert.ok(capture.includes('Accessibility.getFullAXTree') && capture.includes('summarizeAccessibilityTree')
    && source.includes('captureGuiAccessibilityAudit(mainWindow.webContents)'),
    'Chromiumが公開する実Accessibility Treeを監査してください');
  assert.ok(capture.includes('summarizeNavigationLandmarks')
    && source.includes('mainView.navigationLandmarks.count === 1')
    && source.includes('mainView.navigationLandmarks.unnamedCount === 0')
    && source.includes('settingsView.navigationLandmarks.count === 1')
    && source.includes('settingsView.navigationLandmarks.unnamedCount === 0'),
  '主画面・設定画面の名前付きnavigation landmarkを実Accessibility Treeの受入れ条件にしてください');
  assert.ok(source.includes('chromiumAccessibilityAudit.mainView.unnamed.length === 0')
    && source.includes('chromiumAccessibilityAudit.settingsView.unnamed.length === 0'),
    '主画面と設定画面の実アクセシブル名を受け入れ判定へ含めてください');
  assert.ok(source.includes('assessGuiAccessibilityAudit(result.accessibilityAudit)'),
    '非表示版でも実Accessibility Treeの判定を必須にしてください');
  assert.ok(source.includes('chromiumAccessibilityAudit.dialogs.length === chromiumAccessibilityAudit.expectedDialogIds.length')
    && source.includes('dialog.interactive.unnamed.length === 0')
    && source.includes('dialog.dialogNames.length === 1'),
    '実表示した全dialogと内部操作要素のChromiumアクセシブル名を受け入れ判定へ含めてください');
  assert.ok(/chromiumAccessibilityAudit\.confirmationDialogs\.length\s*===\s*chromiumAccessibilityAudit\.expectedConfirmationDialogIds\.length/u.test(source)
    && source.includes('confirmation.initialFocusIsCancel') && source.includes('confirmation.escapeCloses'),
    '全確認dialogの実初期focusとEscape取消をElectron smokeの受け入れ条件へ含めてください');
});
