import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createGuiSmokeFailureDiagnostics } from '../../src/electron/gui-smoke-failure-diagnostics.js';

test('GUI失敗証跡は原因を残しつつ会話本文・識別子・資格情報と巨大な一覧を除外する', () => {
  const summarized = createGuiSmokeFailureDiagnostics({
    failedChecks: { sessionProfileControlsReachable: false, settingsDrawersOperated: true },
    sessionProfileLayout: { valid: false, placements: [{ name: 'select-explicit', reachable: false,
      rect: { top: 0, bottom: 44 }, scrollport: { top: 0, bottom: 40 } }] },
    conversationImport: { sessionId: 'private-session-id', entryBodies: ['private conversation text'],
      metadata: { source_format: 'openwebui_export_json' }, choiceSelected: true },
    oauth: { token: 'private-token', focusReturned: false },
    catalog: Array.from({ length: 1000 }, (_, index) => ({ id: `model-${index}`, name: `model ${index}` })),
  });

  assert.equal(summarized.failedChecks.sessionProfileControlsReachable, false);
  assert.equal(summarized.sessionProfileLayout.placements[0].reachable, false);
  const serialized = JSON.stringify(summarized);
  assert.ok(serialized.length <= 20 * 1024, '障害証跡は20 KiB以下に制限してください');
  assert.doesNotMatch(serialized, /private-session-id|private conversation text|private-token|model 999/u);
  assert.match(serialized, /openwebui_export_json/u);
});

test('GUI失敗証跡はサニタイズ後もアクセシビリティや画面配置の診断値を保持する', () => {
  const summarized = createGuiSmokeFailureDiagnostics({
    failedChecks: { visibleControlsHaveAccessibleNames: false },
    accessibleNameAudit: { projectSidebarHiddenInSettings: true,
      mainView: { visibleCount: 20, inspectedCount: 21, unnamed: [{ tag: 'button', id: 'private-dynamic-id' }] },
      mountedDom: { inspectedCount: 24, unnamed: [{ tag: 'button', id: 'private-mounted-id' }] },
      disclosureTargetAudit: { mainView: { candidateCount: 4, unavailableCount: 1, count: 3, undersizedCount: 1, smallestHeight: 36 } } },
    recentSessionNavigation: { valid: true, selectedButtonReachable: true,
      selectedButton: { width: 311, height: 52 }, scrollport: { width: 353, height: 623 } },
  });
  assert.equal(summarized.accessibleNameAudit.disclosureTargetAudit.mainView.undersizedCount, 1);
  assert.equal(summarized.accessibleNameAudit.disclosureTargetAudit.mainView.candidateCount, 4);
  assert.equal(summarized.accessibleNameAudit.mainView.unnamedCount, 1);
  assert.equal(summarized.accessibleNameAudit.mainView.visibleCount, 20);
  assert.equal(summarized.accessibleNameAudit.mountedDom.unnamedCount, 1);
  assert.equal(JSON.stringify(summarized).includes('private-dynamic-id'), false);
  assert.equal(summarized.recentSessionNavigation.selectedButton.height, 52);
});

test('Chromiumアクセシビリティ証跡は未命名数とdialogの失敗数を保持してDOM識別子を除く', () => {
  const summarized = createGuiSmokeFailureDiagnostics({
    failedChecks: { visibleControlsHaveAccessibleNames: false },
    chromiumAccessibilityAudit: {
      mainView: { inspectedCount: 27, unnamed: [{ role: 'button', backendDOMNodeId: 9001 }],
        navigationLandmarks: { count: 1, unnamedCount: 0 } },
      settingsView: { inspectedCount: 31, unnamed: [], navigationLandmarks: { count: 1, unnamedCount: 0 } },
      expectedDialogIds: ['private-dialog-id', 'conversationQueryEditDialog'],
      dialogs: [{ dialogCount: 1, dialogNames: [], unnamedDialogs: [{ backendDOMNodeId: 9002 }],
        interactive: { inspectedCount: 5, unnamed: [{ backendDOMNodeId: 9003 }] } },
      { dialogCount: 0, dialogNames: [], unnamedDialogs: [], interactive: { inspectedCount: 1, unnamed: [] },
        state: { classNames: ['project-agent-profile-dialog'], hidden: false, open: true, hasAriaLabelledby: true,
          display: 'block', visibility: 'visible', hiddenAncestor: false, ariaHiddenAncestorCount: 0 } }],
      expectedConfirmationDialogIds: ['private-confirm-id'],
      confirmationDialogs: [{ initialFocusIsCancel: false, escapeCloses: true }],
    },
  });
  assert.equal(summarized.chromiumAccessibilityAudit.mainView.unnamedCount, 1);
  assert.equal(summarized.chromiumAccessibilityAudit.dialogs[0].unnamedDialogCount, 1);
  assert.equal(summarized.chromiumAccessibilityAudit.dialogs[0].interactive.unnamedCount, 1);
  assert.deepEqual(summarized.chromiumAccessibilityAudit.missingDialogIndexes, [1]);
  assert.equal(summarized.chromiumAccessibilityAudit.invalidDialogDetails.find((dialog) => dialog.index === 1)?.classNames[0], 'project-agent-profile-dialog');
  assert.equal(summarized.chromiumAccessibilityAudit.invalidDialogDetails.find((dialog) => dialog.index === 1)?.open, true);
  assert.deepEqual(summarized.chromiumAccessibilityAudit.invalidDialogIndexes, [0, 1]);
  assert.equal(summarized.chromiumAccessibilityAudit.confirmationDialogs[0].initialFocusIsCancel, false);
  assert.doesNotMatch(JSON.stringify(summarized), /9001|9002|9003|private-dialog-id|private-confirm-id/u);
});

test('巨大な失敗証跡でも会話編集・再生成の操作段階を保持する', () => {
  const largeAudit = Object.fromEntries(Array.from({ length: 96 }, (_, index) => [`audit${index}`,
    Array.from({ length: 32 }, () => ({ left: 10, right: 20, top: 30, bottom: 40, width: 10, height: 10 }))]));
  const summarized = createGuiSmokeFailureDiagnostics({
    failedChecks: { conversationQueryEditOperation: false, conversationQueryRegenerationOperation: false },
    conversationQueryOperations: {
      edit: { requestFound: true, initial: { targetFound: true, menuCreated: true, actionFound: false,
        opened: false, initialized: false, closed: false, saved: false },
        restored: { opened: false, initialized: false, closed: false, saved: false } },
      regeneration: { menuShown: false, started: false, completed: false, stableRequestId: false,
        priorCandidatesPreserved: false, newCandidateSelected: false },
    },
    largeAudit,
  });
  assert.equal(summarized.evidenceTruncated, true);
  assert.deepEqual(summarized.conversationQueryOperations.edit.initial,
    { targetFound: true, menuCreated: true, actionFound: false, opened: false, initialized: false, closed: false, saved: false });
  assert.equal(summarized.conversationQueryOperations.regeneration.menuShown, false);
});

test('GUI失敗証跡はfocus先の安全な分類とcomposerレイアウト差分を残す', () => {
  const summarized = createGuiSmokeFailureDiagnostics({
    failedChecks: { nativeKeyboardFocusWorks: false, composerToolsGrouped: false },
    focusDiagnostics: { nativeKeyboardFocus: { firstTargetKind: 'session-button', firstTargetTag: 'button' } },
    conversationAuxiliary: { comparisonWorkflow: { opened: true, applied: false } },
    composerGrouping: { passed: false, samples: [{ sampleKind: 'minimum', visible: true,
      toolsBottom: 300, composerTop: 280, verticallySeparated: false }],
      group: { exists: true, roleIsGroup: true, labelPresent: true, childPresence: [true, true, false, true] } },
  });
  assert.deepEqual(summarized.focusDiagnostics.nativeKeyboardFocus,
    { firstTargetKind: 'session-button', firstTargetTag: 'button' });
  assert.equal(summarized.composerGrouping.samples[0].verticallySeparated, false);
  assert.deepEqual(summarized.composerGrouping.group.childPresence, [true, true, false, true]);
  assert.deepEqual(summarized.conversationAuxiliary.comparisonWorkflow,
    { opened: true, applied: false });
});

test('巨大な監査結果を省略してもSessionプロフィールの実測配置を残す', () => {
  const oversizedAudit = Object.fromEntries(Array.from({ length: 96 }, (_, index) => [`audit${index}`,
    Array.from({ length: 32 }, () => ({ left: 12, right: 240, top: 24, bottom: 68, width: 228, height: 44 }))]));
  const summarized = createGuiSmokeFailureDiagnostics({
    failedChecks: { sessionProfileControlsReachable: false },
    chromiumAccessibilityAudit: { mainView: { inspectedCount: 40, unnamed: [{ backendDOMNodeId: 456 }] },
      settingsView: { inspectedCount: 41, unnamed: [] }, expectedDialogIds: ['sensitive-id'],
      dialogs: [{ dialogCount: 1, dialogNames: [], unnamedDialogs: [{ backendDOMNodeId: 457 }] }] },
    sessionProfileLayout: { valid: false, containsControls: true, controlsDoNotOverlap: false,
      select: { left: 12, right: 240, top: 10, bottom: 54, width: 228, height: 44 },
      placements: [{ name: 'save-sensitive-label', reachable: false, rect: { left: 12, right: 240, top: 80, bottom: 124 },
        scrollport: { left: 0, right: 260, top: 0, bottom: 100 }, scrollTop: 80, maxScrollTop: 90,
        parentMenu: { clientHeight: 160, scrollHeight: 480, scrollTop: 200 } }] },
    largeAudit: oversizedAudit,
  });
  assert.equal(summarized.evidenceTruncated, true);
  assert.equal(summarized.sessionProfileLayout.placements[0].reachable, false);
  assert.deepEqual(summarized.sessionProfileLayout.placements[0].parentMenu,
    { clientHeight: 160, scrollHeight: 480, scrollTop: 200 });
  assert.equal(summarized.sessionProfileLayout.select.height, 44);
  assert.equal(summarized.chromiumAccessibilityAudit.mainView.unnamedCount, 1);
  assert.ok(JSON.stringify(summarized).length <= 20 * 1024);
});

test('巨大な失敗証跡を圧縮してもdialogのfocus・起動・下書き判定を保持する', () => {
  const summarized = createGuiSmokeFailureDiagnostics({
    failedChecks: { mcpResourceCancelFocusReturned: false, personalMemoryManagementCancelPreserved: false },
    focusDiagnostics: {
      resource: { openerFocusedBeforeOpen: false, documentHasFocus: false, openDialogKind: 'mcp-tool-confirmation-dialog', activeElementKind: 'dialog-descendant', activeElementTag: 'input', focusOnDocumentRoot: true,
        openModalDialogCount: 0, activeElementContainedInOpenDialog: false, openerIsDisabledByAncestor: false,
        openerVisibilityIsVisible: true,
        dialogClosed: true, composerUnchanged: true, focusReturned: false },
      personalMemory: { dialogOpened: false, cancelStatusMatches: false, focusReturned: false },
      large: Array.from({ length: 200 }, () => ({ value: true })),
    },
    audit: Object.fromEntries(Array.from({ length: 96 }, (_, index) => [`audit${index}`,
      Array.from({ length: 32 }, () => ({ left: 10, right: 20, top: 30, bottom: 40, width: 10, height: 10 }))])),
  });
  assert.equal(summarized.evidenceTruncated, true);
  assert.deepEqual(summarized.focusDiagnostics.resource,
    { openerFocusedBeforeOpen: false, documentHasFocus: false, openDialogKind: 'mcp-tool-confirmation-dialog', activeElementKind: 'dialog-descendant', activeElementTag: 'input', focusOnDocumentRoot: true,
      openModalDialogCount: 0, activeElementContainedInOpenDialog: false, openerIsDisabledByAncestor: false,
      openerVisibilityIsVisible: true,
      dialogClosed: true, composerUnchanged: true, focusReturned: false });
  assert.deepEqual(summarized.focusDiagnostics.personalMemory,
    { dialogOpened: false, cancelStatusMatches: false, focusReturned: false });
  assert.ok(JSON.stringify(summarized).length <= 20 * 1024);
});

test('Electron smokeは上限付き・秘匿化済み証跡だけを記録し、本文を例外へ重複出力しない', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(source.includes("logger.write('gui-smoke-check-failed', createGuiSmokeFailureDiagnostics(diagnostics))"),
    '失敗イベントはサイズ上限付きの証跡へ変換してからJSONLへ記録してください');
  assert.ok(source.includes('GUI smoke acceptance checks failed: ${Object.keys(failedChecks).join'),
    'stderrへ会話や設定オブジェクト全体を二重出力せず、失敗条件名だけ返してください');
  assert.ok(source.includes('sessionProfileLayout: sessionResult.sessionProfileLayout'),
    'session profileの配置実測値を失敗証跡で調査できるようにしてください');
  assert.doesNotMatch(source, /console\.error\('GUI smoke focused diagnostics: ' \+ JSON\.stringify/u,
    '広大な診断objectを標準エラーへ再出力しないでください');
});
