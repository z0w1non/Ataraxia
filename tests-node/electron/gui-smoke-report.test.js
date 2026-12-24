import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGuiSmokeConsoleSummary, createGuiSmokeSummary } from './gui-smoke-report.js';
import { assessWindowsStandardUserToken, extractWindowsStandardUserToken } from './windows-standard-user-attestation.js';

const englishUi = JSON.parse(readFileSync(new URL('../../locales/en.json', import.meta.url), 'utf8').replace(/^\uFEFF/u, ''));
const staticEnglishUi = JSON.parse(readFileSync(new URL('../../locales/electron-ui-static-en.json', import.meta.url), 'utf8').replace(/^\uFEFF/u, ''));
const localeExpected = { ...englishUi, sessionFlagStatuses: [
  'セッションを固定しました。', 'セッションの固定を解除しました。', 'セッションを未読にしました。',
  'セッションを既読にしました。', 'セッションをアーカイブしました。', 'セッションを復元しました。',
].map((key) => staticEnglishUi[key]) };

test('GUI英語集計は変更された翻訳期待値に追従し欠測を拒否する', () => {
  const summarize = (expected) => createGuiSmokeSummary({ englishLocaleSmoke: {
    classificationSaveStatus: 'Changed translation',
    localeExpected: expected,
  } }).englishLocale.sessionClassification.statusSaved;
  assert.equal(summarize({ gui_session_state_saved: 'Changed translation' }), true);
  assert.equal(summarize({ gui_session_state_saved: 'Previous translation' }), false);
  assert.equal(summarize({}), false);
});

test('共有ホバー監査の欠落画面は成功報告に含めない', () => {
  assert.equal(createGuiSmokeSummary({ sharedHoverLayouts: {} }).sharedHoverLayouts, false);
});

test('通常権限GUI検証は起動したPIDの中整合性・非昇格・対話セッションを要求する', () => {
  const token = { processId: 123, sessionId: 1, observerSessionId: 1, elevated: false, integrityRid: 8192 };
  assert.equal(assessWindowsStandardUserToken(token, 123), true);
  for (const change of [{ processId: 456 }, { sessionId: 0 }, { observerSessionId: 2 },
    { elevated: true }, { integrityRid: 4096 }, { integrityRid: 12288 }, { elevated: undefined }]) {
    assert.equal(assessWindowsStandardUserToken({ ...token, ...change }, 123), false);
  }
});

test('配布GUIの通常権限証拠は一意で検証可能な記録を要求する', () => {
  const token = { processId: 123, sessionId: 1, observerSessionId: 1, elevated: false, integrityRid: 8192 };
  const line = `WINDOWS_STANDARD_USER_TOKEN:${JSON.stringify(token)}`;
  assert.deepEqual(extractWindowsStandardUserToken(`other\n${line}\n`), token);
  for (const output of ['', `${line}\n${line}`, 'WINDOWS_STANDARD_USER_TOKEN:{',
    `WINDOWS_STANDARD_USER_TOKEN:${JSON.stringify({ ...token, elevated: true })}`]) {
    assert.throws(() => extractWindowsStandardUserToken(output));
  }
});

test('通常権限証拠は起動対象の実行ファイルと一致する場合だけ受理する', () => {
  const token = { processId: 123, sessionId: 1, observerSessionId: 1, elevated: false,
    integrityRid: 8192, imagePath: 'F:\\App\\Ataraxia.exe' };
  assert.equal(assessWindowsStandardUserToken(token, 123, 'f:\\app\\Ataraxia.exe'), true);
  assert.equal(assessWindowsStandardUserToken(token, 123, 'F:\\Other\\Ataraxia.exe'), false);
  assert.equal(assessWindowsStandardUserToken({ ...token, imagePath: undefined }, 123, 'F:\\App\\Ataraxia.exe'), false);
});

test('端末向けGUI smoke結果は完全なevidenceを残して配列詳細を省いた要約にする', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', electronVersion: '45.6.1', nodeVersion: '24.23.0',
    chromiumVersion: '156.0.8078.129', conversationMarkdownRendering: true,
    messageTokenCountOperation: true, messageTokenCountDetails: { userMessageTokenCount: { resultShown: true },
      roleResultTokenCount: { resultShown: true }, finalAnswerTokenCount: { resultShown: true }, conversationUnchanged: true },
    operationCoverage: { controlCount: 332, unverifiedCurrentControlCount: 0,
      visibleEnabledControlCount: 31, operatedVisibleEnabledControlCount: 31,
      unoperatedVisibleEnabledControlCount: 0, controls: [{ id: 'private-control-detail' }] },
    sessionHoverPreviewPassed: true });
  const compact = createGuiSmokeConsoleSummary(summary);
  assert.deepEqual(compact, { result: 'pass', configResetVerified: false, coldStartSavedModelVerified: false, coldStartNoProjectsVerified: false,
    coldStartWindowReadyVerified: false, coldStartRelaunchVerified: false, coldStartSplashVerified: false, coldStartCloseGuardVerified: false, runtime: { platform: undefined, electron: '45.6.1',
    node: '24.23.0', chromium: '156.0.8078.129' }, checkCount: summary.checks.count,
    failedCheckCount: 0, conversationMarkdownRendering: true,
    messageTokenCount: { passed: true, userMessage: true, roleResult: true, finalAnswer: true, conversationUnchanged: true },
    modelConnectionProfile: { passed: false, created: false, edited: false, selectionReadback: false,
      mediaCapabilitiesReadback: false, endpointPathsReadback: false, connectionTest: false,
      deleteCancelled: false, deleted: false },
    localeOperationParity: { operatedInBoth: 0, unresolved: 0, sample: [] },
    operationCoverage: { controlCount: 332, unverifiedCurrentControlCount: 0,
      visibleEnabledControlCount: 31, operatedVisibleEnabledControlCount: 31,
      unoperatedVisibleEnabledControlCount: 0 } });
  assert.equal(JSON.stringify(compact).includes('private-control-detail'), false);
  assert.equal(summary.operationCoverage.unoperatedControls[0].id, 'private-control-detail',
    '完全操作証跡は既存summaryで保持する');
});

test('session preview gate accepts structured query diagnostics when every behavioral check passes', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', sessionHoverPreviewPassed: true,
    sessionHoverPreviewDetails: { shown: true, focusUnchanged: true, positionedToRight: true,
      stateReady: true, tooltipVisible: true, requestVisible: true, responseVisible: true,
      targetHovered: true, targetTopmostAtSample: true, documentFocused: true,
      diagnostics: { previewQueryCount: 1, expectedResponseExists: true, expectedResponseInLatestTwoQueries: true },
      hiddenOnLeave: true, contentClearedOnLeave: true, conversationUnchanged: true } });
  assert.equal(summary.sessionHoverPreview, true);
  const failed = createGuiSmokeSummary({ result: 'pass', sessionHoverPreviewPassed: true,
    sessionHoverPreviewDetails: { shown: true, diagnostics: { previewQueryCount: 0,
      expectedResponseExists: false, expectedResponseInLatestTwoQueries: false } } });
  assert.equal(failed.sessionHoverPreview, false);
});

test('配布smokeのstdout parser向け詳細summaryは明示trace条件でのみ出力する', async () => {
  const { readFile } = await import('node:fs/promises');
  const runner = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');
  assert.match(runner, /const consoleSummary = process\.env\.ATARAXIA_STREAM_GUI_SMOKE_TRACE\s*===\s*'1'\s*\?\s*summary\s*:\s*createGuiSmokeConsoleSummary\(summary\)/u,
    '配布smokeの親parserが必要とする完全summaryは明示capture時だけ端末出力してください');
  assert.match(runner, /createGuiSmokeConsoleSummary\(summary\)/u,
    '通常source smokeは配列を展開しない端末要約を使ってください');
});

test('音声なし環境は明示的な利用不可表示を完了条件として扱う', () => {
  const result = { result: 'pass', narrationActionsRendered: true, narrationVoiceCount: 0,
    narrationUnavailableShown: true, narrationStarted: false, narrationStopped: true };
  const summary = createGuiSmokeSummary(result);
  assert.equal(summary.narrationPassed, true);
  assert.equal(summary.checks.failed.includes('narrationPassed'), false);
  assert.deepEqual(summary.checks.failed, []);

  const missingFallback = createGuiSmokeSummary({ ...result, narrationUnavailableShown: false });
  assert.equal(missingFallback.narrationPassed, false);
  assert.equal(missingFallback.checks.failed.includes('narrationPassed'), true);
});

test('Character Card JSONのGUI preview・取消・保存結果を個別に提出する', () => {
  const summary = createGuiSmokeSummary({ result: 'pass',
    knowledgeCharacterCardJsonPreviewShown: true,
    knowledgeCharacterCardJsonCancelPreserved: true,
    knowledgeCharacterCardJsonPersisted: true });
  assert.deepEqual(summary.knowledgeNotes.characterCardJson,
    { previewShown: true, cancelPreserved: true, persisted: true });

  const failed = createGuiSmokeSummary({ result: 'pass',
    knowledgeCharacterCardJsonPreviewShown: true,
    knowledgeCharacterCardJsonCancelPreserved: false,
    knowledgeCharacterCardJsonPersisted: true });
  assert.equal(failed.checks.failed.includes('knowledgeCharacterCardJsonCancelPreserved'), true);
  assert.equal(failed.knowledgeNotes.characterCardJson.cancelPreserved, false);
});

test('GUI smoke summary exposes each conversation import readback gate', () => {
  const summary = createGuiSmokeSummary({ result: 'pass',
    relatedConversationSearchPassed: true,
    relatedConversationSearchCancellationPassed: true,
    promptComponentEditorVerified: true,
    refinementCatalogSaved: true,
    sessionSummaryPassed: true,
    sessionHoverPreviewPassed: true,
    sessionHoverPreviewDetails: { shown: true, focusUnchanged: true, positionedToRight: true,
      conversationUnchanged: true, closedOnLeave: true },
    conversationQuotePassed: true,
    conversationQuoteDetails: { insertedWithoutSending: true, conversationUnchanged: true,
      draftRestored: true, quoteContentVisible: true },
    conversationMarkdownRendering: true,
    conversationImported: true, sillyTavernJsonlImportedAndReadBack: true,
    ataraxiaJsonlImportedAndReadBack: true, libreChatJsonImportedAndReadBack: true,
    chatGptZipImported: true, chatGptZipCancelPreservedSessions: true });
  assert.deepEqual(summary.conversationImports, {
    openWebUiJson: true, sillyTavernJsonl: true, ataraxiaJsonl: true,
    libreChatJson: true, chatGptZip: true, chatGptZipCancelPreservedSessions: true,
  });
  assert.equal(summary.relatedConversationSearch, true);
  assert.equal(summary.relatedConversationSearchCancellation, true);
  assert.equal(summary.promptComponentEditorVerified, true);
  assert.equal(summary.refinementCatalogSaved, true);
  assert.equal(summary.sessionSummary, true);
  assert.equal(summary.sessionHoverPreview, true);
  assert.equal(summary.conversationQuoteInsertion, true);
  assert.equal(summary.conversationMarkdownRendering, true);
});

test('GUI smoke summary preserves the measured English Renderer duration', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', englishLocaleSmoke: { passed: true, elapsedMs: 1234 } });
  assert.equal(summary.englishLocale.elapsedMs, 1234);
});

test('GUI smoke summary reports localized model connection profile CRUD gates individually', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', modelProfileCrud: true, modelProfileCreated: true,
    modelProfileEdited: true, modelProfileSelectionRoundTrip: true, modelProfileMediaTypesRoundTrip: true,
    modelProfileEndpointPathsRoundTrip: true, modelConnectionTestPassed: true,
    modelProfileDeleteCancelled: true, modelProfileDeleted: true });
  assert.deepEqual(summary.modelConnectionProfile, { passed: true, created: true, edited: true,
    selectionReadback: true, mediaCapabilitiesReadback: true, endpointPathsReadback: true,
    connectionTest: true, deleteCancelled: true, deleted: true });
  const incomplete = createGuiSmokeSummary({ result: 'pass', modelProfileCrud: false, modelProfileCreated: true });
  assert.equal(incomplete.checks.failed.includes('modelProfileCrud'), true);
  assert.equal(incomplete.modelConnectionProfile.passed, false);
});

test('MainとEnglish Rendererの安定操作要素を統合し、一方だけで未操作の差を残す', () => {
  const summary = createGuiSmokeSummary({ result: 'pass',
    operationCoverage: { controls: [
      { id: 'shared-action', stableKey: 'id:shared-action', tag: 'button', events: ['click'], readOnly: false, operationState: 'visible' },
      { id: 'uncovered-action', stableKey: 'id:uncovered-action', tag: 'textarea', events: [], readOnly: true, operationState: 'closed-dialog' },
      { id: null, stableKey: 'path:ambiguous', tag: 'button', events: ['click'], readOnly: false, operationState: 'visible' },
      { id: null, stableKey: 'path:ambiguous', tag: 'button', events: [], readOnly: false, operationState: 'visible' },
      { id: null, stableKey: null, tag: 'button', events: [], readOnly: false, operationState: 'detached' },
    ] },
    englishLocaleSmoke: { operationCoverage: { controls: [
      { id: 'shared-action', stableKey: 'id:shared-action', tag: 'button', events: [], readOnly: false, operationState: 'closed-dialog' },
      { id: 'english-action', stableKey: 'id:english-action', tag: 'button', events: ['input'], readOnly: false, operationState: 'visible' },
      { id: null, stableKey: null, tag: 'input', events: ['input'], readOnly: false, operationState: 'visible' },
    ] } },
  });
  assert.deepEqual(summary.crossLocaleOperationCoverage, {
    stableControlCount: 3, operatedStableControlCount: 2, unoperatedStableControlCount: 1,
    unoperatedStableKeys: ['id:uncovered-action'], controlsOperatedInOnlyOneLocale: 1,
    localeOperationParityCount: 0,
    localeOperationGaps: [
      { key: 'id:english-action', main: 'missing', english: 'operated' },
      { key: 'id:shared-action', main: 'operated', english: 'unverified' },
    ],
    singleLocaleOperationEvidence: [{ key: 'id:shared-action', operatedLocale: 'main', otherState: 'closed-dialog', otherInspected: false }],
    displayOnlyStableControlCount: 1, unoperatedDisplayOnlyStableKeys: ['id:uncovered-action'],
    unoperatedInteractiveStableControlCount: 0, unoperatedInteractiveStableKeys: [],
    ambiguousStableKeyCount: 1, ambiguousStableKeys: ['path:ambiguous'],
    unkeyedControlCount: 4, operatedUnkeyedControlCount: 2, unoperatedUnkeyedControlCount: 2,
    unoperatedUnkeyedControlEvidence: [
      { locale: 'main', tag: 'button', operationState: 'detached', operationContext: null, role: null, action: null,
        classes: [], dataAttributes: [], ancestors: [], disabled: false, readOnly: false, visible: false },
      { locale: 'main', readOnly: false, tag: 'button', operationState: 'visible',
        operationContext: null, role: null, action: null, classes: [], dataAttributes: [], ancestors: [], disabled: false,
        visible: true, ambiguousKey: 'path:ambiguous' },
    ],
  });
});

test('折りたたみ・非表示・閉じたdialogの状態検査を操作イベントと区別して集計する', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', operationCoverage: { controls: [
    { id: 'visible-action', stableKey: 'id:visible-action', tag: 'button', events: [], inspections: [],
      readOnly: false, operationState: 'visible' },
  ] }, englishLocaleSmoke: { operationCoverage: { controls: [
    { id: 'visible-action', stableKey: 'id:visible-action', tag: 'button', events: [], inspections: [],
      readOnly: false, operationState: 'visible' },
    { id: 'hidden-settings', stableKey: 'id:hidden-settings', tag: 'input', events: [],
      inspections: ['gui-smoke-hidden-attribute'], readOnly: false, operationState: 'hidden-attribute' },
  ] } } });
  const coverage = summary.crossLocaleOperationCoverage;
  assert.equal(coverage.unverifiedInteractiveStableControlCount, 1);
  assert.deepEqual(coverage.unverifiedInteractiveStableKeys, ['id:visible-action']);
  assert.equal(coverage.verifiedByInspectionStableControlCount, 1);
  assert.equal(coverage.stateOnlyStableControlCount, 1);
  assert.deepEqual(coverage.stateOnlyStableKeys, ['id:hidden-settings']);
  assert.equal(coverage.unverifiedUnkeyedControlCount ?? 0, 0);
});

test('言語横断監査は片側だけの要素と状態確認だけの要素を操作同等性から分離する', () => {
  const control = (key, events, inspections = []) => ({ stableKey: key, tag: 'button', events, inspections,
    readOnly: false, operationState: 'visible' });
  const summary = createGuiSmokeSummary({ result: 'pass', operationCoverage: { controls: [
    control('id:shared', ['click']), control('id:state', ['click']), control('id:main-only', ['click']),
  ] }, englishLocaleSmoke: { operationCoverage: { controls: [
    control('id:shared', ['click']), control('id:state', [], ['gui-smoke-closed-dialog']),
  ] } } });
  assert.deepEqual(summary.crossLocaleOperationCoverage.localeOperationGaps, [
    { key: 'id:main-only', main: 'operated', english: 'missing' },
    { key: 'id:state', main: 'operated', english: 'state_only' },
  ]);
  assert.equal(summary.crossLocaleOperationCoverage.localeOperationParityCount, 1);
  assert.deepEqual(createGuiSmokeConsoleSummary(summary).localeOperationParity, {
    operatedInBoth: 1, unresolved: 2, sample: summary.crossLocaleOperationCoverage.localeOperationGaps,
  });
});

test('cross-locale未識別要素の操作証跡は表示値を含めず構造と状態を保存する', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', operationCoverage: { controls: [] },
    englishLocaleSmoke: { operationCoverage: { controls: [{ id: null, stableKey: null, tag: 'button',
      events: [], disabled: false, readOnly: false, operationState: 'collapsed-disclosure', visible: false,
      operationContext: 'example-dialog', operationPath: [{ tag: 'button', id: null, role: null, action: null,
        classes: ['choice'], dataAttributes: ['data-kind'] }] }] } } });
  assert.deepEqual(summary.crossLocaleOperationCoverage.unoperatedUnkeyedControlEvidence, [{
    locale: 'english', tag: 'button', operationState: 'collapsed-disclosure', operationContext: 'example-dialog',
    role: null, action: null, classes: ['choice'], dataAttributes: ['data-kind'],
    ancestors: [{ tag: 'button', id: null, role: null, action: null, classes: ['choice'], dataAttributes: ['data-kind'] }],
    disabled: false, readOnly: false, visible: false,
  }]);
  assert.equal(JSON.stringify(summary.crossLocaleOperationCoverage).includes('value'), false);
});

test('状態のみ確認した未識別要素を操作済みと区別して報告する', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', operationCoverage: { controls: [{
    stableKey: null, tag: 'button', events: [], inspections: ['gui-smoke-closed-dialog'],
    operationState: 'closed-dialog', operationContext: 'sample-dialog',
    operationPath: [{ tag: 'button', classes: ['ui-button'] }],
  }] }, englishLocaleSmoke: { operationCoverage: { controls: [] } } });
  const coverage = summary.crossLocaleOperationCoverage;
  assert.equal(coverage.stateOnlyUnkeyedControlCount, 1);
  assert.equal(coverage.stateOnlyUnkeyedEvidence[0].operationContext, 'sample-dialog');
  assert.equal(coverage.stateOnlyUnkeyedEvidence[0].operationState, 'closed-dialog');
});

test('復帰点の実画面操作結果をsmoke判定へ含める', () => {
  const sessionSnapshotManagement = {
    createdAndRendered: true, restoreConfirmationShown: true, restoreCancelPreservedConversation: true,
    restoreConfirmationReopened: true, restoreDialogClosed: true, restoreStatusMatches: true,
    restoreEntriesMatch: true, restoredEntryCount: 3, restoredAndRendered: true, deleteConfirmationShown: true,
    deletedAndRendered: true, orphanCleanupConfirmationShown: true, orphanCleanupCancelPreserved: true,
    orphanCleanupConfirmed: true, orphanCleanupReadback: true, orphanBlobFileAbsent: true, dialogClosed: true,
    sessionSnapshotCleanup: { disabledWithoutOrphans: true, enabledWithOrphans: true, orphanBlobCount: 1,
      disabledMatchesStorage: true, cancelPreserved: true, confirmedRemoved: true, removedBlobCount: 1,
      removedBlobBytes: 44, postCleanupOrphanCount: 0 },
  };
  const summary = createGuiSmokeSummary({ result: 'pass', sessionSnapshotManagement,
    sessionSnapshotManagementWorks: Object.values(sessionSnapshotManagement).every(Boolean) });
  assert.deepEqual(summary.checks.failed, []);
  assert.equal(summary.sessionSnapshotManagement.restoredAndRendered, true);
  assert.equal(summary.sessionSnapshotManagement.restoredEntryCount, 3);
  assert.equal(summary.sessionSnapshotManagement.orphanCleanupReadback, true);
  assert.equal(summary.sessionSnapshotManagement.orphanBlobFileAbsent, true);
  assert.equal(summary.sessionSnapshotCleanup.removedBlobCount, 1);
  sessionSnapshotManagement.restoredAndRendered = false;
  const rejected = createGuiSmokeSummary({ result: 'fail', sessionSnapshotManagement,
    sessionSnapshotManagementWorks: Object.values(sessionSnapshotManagement).every(Boolean) });
  assert.equal(rejected.checks.failed.includes('sessionSnapshotManagementWorks'), true);
});

test('実GUI操作到達数を全要素と表示・有効要素の分母で報告する', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', operationCoverage: {
    controlCount: 10, operatedControlCount: 6, unoperatedControlCount: 4,
    visibleEnabledControlCount: 6, operatedVisibleEnabledControlCount: 4,
    unoperatedVisibleEnabledControlCount: 2, hiddenOrDetachedControlCount: 4,
    inspectedControlCount: 0, inspectedControlIds: [],
    controls: [{ id: 'unused-action', key: 'unused-action', tag: 'BUTTON', type: null,
      hidden: false, visible: true, disabled: false, operationState: 'visible', operationContext: 'main-view',
      operationPath: [{ tag: 'button', id: 'unused-action', role: null, action: null }], events: [] },
      { id: 'hidden-action', key: 'hidden-action', tag: 'BUTTON', type: null,
        hidden: true, visible: false, disabled: false, readOnly: true, operationState: 'closed-dialog', operationContext: 'example-dialog',
        operationPath: [{ tag: 'button', id: 'hidden-action', role: null, action: null, dataAttributes: ['data-preview'] }], events: [] },
      { id: 'focus-only-action', key: 'focus-only-action', tag: 'BUTTON', type: null,
        hidden: false, visible: true, disabled: false, operationState: 'visible', operationContext: 'main-view',
        operationPath: [{ tag: 'button', id: 'focus-only-action', role: null, action: null }], events: ['focusin'] }],
  } });
  assert.deepEqual(summary.operationCoverage, {
    controlCount: 10, operatedControlCount: 6, unoperatedControlCount: 4,
    historicalElementReferenceCount: 10, detachedControlCount: 0, unverifiedCurrentControlCount: 3,
    visibleEnabledControlCount: 6, operatedVisibleEnabledControlCount: 4,
    unoperatedVisibleEnabledControlCount: 2, hiddenOrDetachedControlCount: 4,
    inspectedControlCount: 0, inspectedControlIds: [], detachedControls: [],
    unoperatedVisibleEnabledIds: ['unused-action', 'focus-only-action'],
    unoperatedControls: [
      { id: 'unused-action', key: 'unused-action', tag: 'BUTTON', type: null, disabled: false, readOnly: false, hidden: false, visible: true, operationState: 'visible', operationContext: 'main-view',
        inspections: [], operationPath: [{ tag: 'button', id: 'unused-action', role: null, action: null }] },
      { id: 'hidden-action', key: 'hidden-action', tag: 'BUTTON', type: null, disabled: false, readOnly: true, hidden: true, visible: false, operationState: 'closed-dialog', operationContext: 'example-dialog',
        inspections: [], operationPath: [{ tag: 'button', id: 'hidden-action', role: null, action: null, dataAttributes: ['data-preview'] }] },
      { id: 'focus-only-action', key: 'focus-only-action', tag: 'BUTTON', type: null, disabled: false, readOnly: false, hidden: false, visible: true, operationState: 'visible', operationContext: 'main-view',
        inspections: [], operationPath: [{ tag: 'button', id: 'focus-only-action', role: null, action: null }] },
    ],
  });
});

test('read-only previewの表示検証を操作eventと区別して報告する', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', operationCoverage: {
    inspectedControlCount: 1, inspectedControlIds: ['mcp-resource-preview'],
    controls: [
      { id: 'mcp-resource-preview', tag: 'textarea', events: [], readOnly: true,
        inspections: ['mcp-resource-preview-readonly-content'], visible: true, disabled: false },
      { id: 'mcp-prompt-preview', tag: 'textarea', events: [], readOnly: true,
        inspections: [], visible: false, disabled: false },
    ],
  } });
  assert.deepEqual(summary.operationCoverage.inspectedControlIds, ['mcp-resource-preview']);
  assert.equal(summary.operationCoverage.inspectedControlCount, 1);
  assert.deepEqual(summary.operationCoverage.unoperatedControls.map((control) => control.inspections), [
    ['mcp-resource-preview-readonly-content'], [],
  ]);
});

test('復帰点cleanupはorphan数に基づくdisabled理由を操作eventと別に報告する', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', sessionSnapshotCleanup: {
    disabledWithoutOrphans: true, enabledWithOrphans: null,
    orphanBlobCount: 0, disabledMatchesStorage: true,
  } });
  assert.deepEqual(summary.sessionSnapshotCleanup, {
    disabledWithoutOrphans: true, enabledWithOrphans: null,
    orphanBlobCount: 0, disabledMatchesStorage: true,
    cancelPreserved: false, confirmedRemoved: false, removedBlobCount: null, removedBlobBytes: null,
    postCleanupOrphanCount: null,
  });
});

test('detached DOM参照を現行controlの未検証件数から分離する', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', operationCoverage: {
    controlCount: 1, operatedControlCount: 0, unoperatedControlCount: 1,
    historicalElementReferenceCount: 3, detachedControlCount: 2,
    unverifiedCurrentControlCount: 0, visibleEnabledControlCount: 1,
    operatedVisibleEnabledControlCount: 0, unoperatedVisibleEnabledControlCount: 1,
    hiddenOrDetachedControlCount: 0,
    controls: [{ id: 'snapshot-cleanup', key: 'snapshot-cleanup', tag: 'button', events: [],
      inspections: ['zero-orphans-disabled'], operationState: 'disabled', visible: true, disabled: true }],
    detachedControls: [
      { id: null, key: 'button-1', tag: 'button', operationState: 'detached', operationPath: [] },
      { id: null, key: 'input-2', tag: 'input', operationState: 'detached', operationPath: [] },
    ],
  } });
  assert.equal(summary.operationCoverage.controlCount, 1);
  assert.equal(summary.operationCoverage.historicalElementReferenceCount, 3);
  assert.equal(summary.operationCoverage.detachedControlCount, 2);
  assert.equal(summary.operationCoverage.unverifiedCurrentControlCount, 0);
  assert.equal(summary.operationCoverage.detachedControls.length, 2);
});

test('GUI smoke summary exposes search syntax cases without adding raw queries', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', sessionSearchSyntaxResults: [
    { name: 'case-prefix', expected: true, matched: true, busyWhilePending: true,
      notBusyAfterCompletion: true, status: '1 project and 1 session match.' },
  ] });
  assert.deepEqual(summary.sessionSearchSyntax, [
    { name: 'case-prefix', expected: true, matched: true, busyWhilePending: true,
      notBusyAfterCompletion: true, status: '1 project and 1 session match.' },
  ]);
  assert.equal(JSON.stringify(summary).includes('case:Synthetic'), false);
});

test('GUI smoke summary reports per-session draft isolation', () => {
  assert.equal(createGuiSmokeSummary({ result: 'pass', sessionDraftIsolation: true }).sessionDraftIsolation, true);
});

test('GUI smoke summary exposes the Session switch during Workflow check', () => {
  assert.equal(createGuiSmokeSummary({ result: 'pass', sessionSwitchDuringWorkflow: true }).sessionSwitchDuringWorkflow, true);
});

test('GUI smoke summary retains persistent request and answer context visibility operations', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', requestContextExcluded: true,
    requestContextRestored: true, reportContextExcluded: true, reportContextRestored: false });
  assert.deepEqual(summary.conversationContextVisibility, {
    requestExcludedAndPersisted: true,
    requestRestoredAndPersisted: true,
    reportExcludedAndPersisted: true,
    reportRestoredAndPersisted: false,
  });
  assert.deepEqual(summary.checks.failed, ['reportContextRestored']);
});

test('GUI smoke summary exposes media result isolation across Session switches', () => {
  assert.equal(createGuiSmokeSummary({ result: 'pass', mediaSessionSwitchRaceSafe: true }).mediaSessionSwitchRaceSafe, true);
});

test('GUI smoke summary retains redacted per-dialog AX and confirmation-keyboard evidence', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', chromiumAccessibilityAudit: {
    expectedDialogIds: ['project-delete-dialog', 'mcp-tool-confirmation-dialog'],
    dialogs: [
      { id: 'project-delete-dialog', dialogCount: 1, dialogNames: ['Delete project'], unnamedDialogs: [],
        interactive: { inspectedCount: 2, unnamed: [] } },
      { id: 'mcp-tool-confirmation-dialog', dialogCount: 1, dialogNames: ['Confirm tool call'], unnamedDialogs: [],
        interactive: { inspectedCount: 2, unnamed: [{ role: 'button', backendDOMNodeId: 21 }] } },
    ],
    expectedConfirmationDialogIds: ['project-delete-dialog', 'mcp-tool-confirmation-dialog'],
    confirmationDialogs: [
      { id: 'project-delete-dialog', initialFocusIsCancel: true, escapeCloses: true },
      { id: 'mcp-tool-confirmation-dialog', initialFocusIsCancel: true, escapeCloses: true },
    ],
  } });
  assert.deepEqual(summary.accessibility.dialogs, {
    expectedCount: 2, observedCount: 2,
    expectedIds: ['project-delete-dialog', 'mcp-tool-confirmation-dialog'],
    samples: [
      { id: 'project-delete-dialog', dialogCount: 1, namedDialogCount: 1, unnamedDialogCount: 0,
        interactiveCount: 2, unnamedInteractiveCount: 0 },
      { id: 'mcp-tool-confirmation-dialog', dialogCount: 1, namedDialogCount: 1, unnamedDialogCount: 0,
        interactiveCount: 2, unnamedInteractiveCount: 1 },
    ],
  });
  assert.deepEqual(summary.accessibility.confirmations, {
    expectedCount: 2, observedCount: 2,
    expectedIds: ['project-delete-dialog', 'mcp-tool-confirmation-dialog'],
    samples: [
      { id: 'project-delete-dialog', initialFocusIsCancel: true, escapeCloses: true },
      { id: 'mcp-tool-confirmation-dialog', initialFocusIsCancel: true, escapeCloses: true },
    ],
  });
  assert.equal(JSON.stringify(summary).includes('backendDOMNodeId'), false);
  assert.equal(JSON.stringify(summary).includes('Delete project'), false);
});

test('GUI smoke summary preserves measured model profile endpoint field geometry', () => {
  const geometry = { valid: true, fields: [{ id: 'model-profile-generate-path', input: { left: 10, right: 400 } }] };
  assert.equal(createGuiSmokeSummary({ result: 'pass', modelProfileEndpointFieldsLayout: true,
    modelProfileEndpointFieldsGeometry: geometry }).modelProfileEndpointFields.valid, true);
  assert.deepEqual(createGuiSmokeSummary({ result: 'pass', modelProfileEndpointFieldsGeometry: geometry })
    .modelProfileEndpointFields.geometry, geometry);
});

test('GUI smoke summary exposes follow-up cancellation across Session switches', () => {
  assert.equal(createGuiSmokeSummary({ result: 'pass', followUpSessionSwitchRaceSafe: true }).followUpSessionSwitchRaceSafe, true);
});

test('GUI smoke summary reports rendered disclosure target sizes without exposing labels', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', disclosureTargetsMeetMinimumSize: true,
    accessibleNameAudit: { disclosureTargetAudit: {
      mainView: { minimumHeight: 44, count: 5, undersizedCount: 0, smallestHeight: 44.5 },
      settingsView: { minimumHeight: 44, count: 7, undersizedCount: 0, smallestHeight: 45 },
    } } });
  assert.deepEqual(summary.disclosureTargets, { passed: true, minimumHeight: 44, views: [
    { name: 'mainView', count: 5, undersizedCount: 0, smallestHeight: 44.5 },
    { name: 'settingsView', count: 7, undersizedCount: 0, smallestHeight: 45 },
  ] });
});

test('GUI smoke summary reports visible button target sizes without exposing labels', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', buttonTargetsMeetMinimumSize: true,
    accessibleNameAudit: { buttonTargetAudit: {
      mainView: { minimumHeight: 44, minimumWidth: 44, count: 34, undersizedWidthCount: 0,
        undersizedCount: 0, smallestWidth: 52, smallestHeight: 44 },
      settingsView: { minimumHeight: 44, minimumWidth: 44, count: 18, undersizedWidthCount: 0,
        undersizedCount: 0, smallestWidth: 48, smallestHeight: 44.5 },
    } } });
  assert.deepEqual(summary.buttonTargets, { passed: true, minimumHeight: 44, minimumWidth: 44, views: [
    { name: 'mainView', count: 34, undersizedWidthCount: 0, undersizedCount: 0, smallestWidth: 52, smallestHeight: 44 },
    { name: 'settingsView', count: 18, undersizedWidthCount: 0, undersizedCount: 0, smallestWidth: 48, smallestHeight: 44.5 },
  ] });
});

test('GUI smoke summary reports measured checkbox label target dimensions', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', checkboxLabelTargetsMeetMinimumSize: true,
    accessibleNameAudit: { checkboxLabelTargetAudit: {
      mainView: { minimumWidth: 44, minimumHeight: 44, count: 1, undersizedCount: 0, smallestWidth: 182, smallestHeight: 44 },
      settingsView: { minimumWidth: 44, minimumHeight: 44, count: 3, undersizedCount: 0, smallestWidth: 88, smallestHeight: 44 },
    } } });
  assert.deepEqual(summary.checkboxLabelTargets, { passed: true, minimumWidth: 44, minimumHeight: 44, views: [
    { name: 'mainView', count: 1, undersizedCount: 0, smallestWidth: 182, smallestHeight: 44, undersizedTargets: [] },
    { name: 'settingsView', count: 3, undersizedCount: 0, smallestWidth: 88, smallestHeight: 44, undersizedTargets: [] },
  ] });
});

test('GUI smoke summary reports measured text and selection control dimensions', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', formControlTargetsMeetMinimumSize: true,
    accessibleNameAudit: { formControlTargetAudit: {
      mainView: { minimumWidth: 44, minimumHeight: 44, count: 4, undersizedCount: 0, smallestWidth: 44, smallestHeight: 44 },
      settingsView: { minimumWidth: 44, minimumHeight: 44, count: 12, undersizedCount: 0, smallestWidth: 64, smallestHeight: 44 },
    } } });
  assert.deepEqual(summary.formControlTargets, { passed: true, minimumWidth: 44, minimumHeight: 44, views: [
    { name: 'mainView', count: 4, undersizedCount: 0, smallestWidth: 44, smallestHeight: 44, undersizedTargets: [] },
    { name: 'settingsView', count: 12, undersizedCount: 0, smallestWidth: 64, smallestHeight: 44, undersizedTargets: [] },
  ] });
});

test('GUI smoke summary reports native Tab focus order and visible target evidence', () => {
  const evidence = { passed: true, skipNavigation: { passed: true, firstTabTarget: 'skip-navigation-link',
    tabFocusVisible: true, enterReceived: true, activated: true, targetFocused: true, targetReachable: true,
    targetRect: { left: 404, top: 80, right: 1234, bottom: 680 }, viewport: { width: 1266, height: 788 } },
  first: { id: 'project-name', focusVisible: true,
    rect: { left: 20, top: 120, right: 360, bottom: 164, width: 340, height: 44 } },
  secondId: 'project-create-button', reverse: { id: 'project-name', focusVisible: true,
    rect: { left: 20, top: 120, right: 360, bottom: 164, width: 340, height: 44 } },
  firstTargetReachable: true, reverseTargetReachable: true };
  const summary = createGuiSmokeSummary({ result: 'pass', nativeKeyboardFocus: evidence });
  assert.deepEqual(summary.keyboardFocus, evidence);
});

test('GUI smoke summary reports OAuth cancellation without exposing credential data', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', mcpOAuthCancelledInVisibleUi: true });
  assert.deepEqual(summary.oauthCancellation, { cancelledWithoutCredential: true });
  assert.equal(JSON.stringify(summary.oauthCancellation).includes('client'), false);
});

test('GUI smoke summary reports computed visible-control accessible-name coverage', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', visibleControlsHaveAccessibleNames: true,
    accessibleNameAudit: { mainView: { visibleCount: 69, unnamed: [] }, settingsView: { visibleCount: 68, unnamed: [] },
      mountedDom: { inspectedCount: 412, unnamed: [] }, viewRestored: true, viewControlRelationshipValid: true,
      viewControlRelationship: { initial: { controlsSettingsPanel: true, expandedMatchesVisibility: true },
        settings: { controlsSettingsPanel: true, expandedMatchesVisibility: true },
        conversation: { controlsSettingsPanel: true, expandedMatchesVisibility: true } },
      viewTransitionFocusValid: true, viewTransitionFocus: { settings: { expectedId: 'settings-search', actualId: 'settings-search', focused: true },
        conversation: { expectedId: 'conversation-request', actualId: 'conversation-request', focused: true } } },
    chromiumAccessibilityAudit: { mainView: { inspectedCount: 181, unnamed: [],
      navigationLandmarks: { count: 1, namedCount: 1, unnamedCount: 0 } },
      settingsView: { inspectedCount: 304, unnamed: [],
        navigationLandmarks: { count: 1, namedCount: 1, unnamedCount: 0 } } } });
  assert.deepEqual(summary.accessibility, { views: [
    { name: 'mainView', visibleControls: 69, unnamedControls: 0 },
    { name: 'settingsView', visibleControls: 68, unnamedControls: 0 },
  ], mountedDomControls: 412, unnamedMountedDomControls: 0, viewRestored: true,
  viewControlRelationshipValid: true,
  viewControlRelationship: { initial: { controlsSettingsPanel: true, expandedMatchesVisibility: true },
    settings: { controlsSettingsPanel: true, expandedMatchesVisibility: true },
    conversation: { controlsSettingsPanel: true, expandedMatchesVisibility: true } },
  viewTransitionFocusValid: true,
  viewTransitionFocus: { settings: { expectedId: 'settings-search', actualId: 'settings-search', focused: true },
    conversation: { expectedId: 'conversation-request', actualId: 'conversation-request', focused: true } },
  chromiumTree: [ { name: 'mainView', inspectedControls: 181, unnamedControls: 0,
    navigationLandmarks: { count: 1, namedCount: 1, unnamedCount: 0 } },
  { name: 'settingsView', inspectedControls: 304, unnamedControls: 0,
    navigationLandmarks: { count: 1, namedCount: 1, unnamedCount: 0 } } ],
  dialogs: { expectedCount: 0, observedCount: 0, expectedIds: [], samples: [] },
  confirmations: { expectedCount: 0, observedCount: 0, expectedIds: [], samples: [] } });
  assert.equal(summary.checks.count, 1);
  assert.deepEqual(summary.checks.failed, []);
});

test('GUI smoke summary retains settings-search target geometry and scroll position', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', settingsSearchTargetsReachable: true,
    settingsSearchGenericTokenDisambiguated: true, settingsSearchConnectionProfileOpened: true,
    settingsSearchReferencesVerified: true,
    settingsSearchLabelRoutesPassed: true,
    settingsSearchLabelRoutes: [{ name: 'profile-model-id', expectedGroup: 'model-profile', opened: true, competingGroupClosed: true }],
    settingsSearchMcpTokenOpened: true, settingsSearchTokenizerOpened: true,
    settingsSearchScrollRestored: true, settingsSearchInitialScrollTop: 275, settingsSearchFinalScrollTop: 275,
    settingsSearchPlacements: [{ name: 'openapi', reachable: true, scrollTop: 510, maxScrollTop: 900,
      rect: { left: 430, right: 1200, top: 0, bottom: 42, width: 770, height: 42 },
      viewport: { left: 0, right: 1266, top: 0, bottom: 790, width: 1266, height: 790 } }] });
  assert.deepEqual(summary.settingsSearch, { valid: true, genericTokenDisambiguated: true,
    connectionProfileOpened: true,
    referencesVerified: true,
    labelRoutesPassed: true,
    labelRoutes: [{ name: 'profile-model-id', expectedGroup: 'model-profile', opened: true, competingGroupClosed: true }],
    mcpTokenOpened: true, tokenizerOpened: true,
    scrollRestored: true, initialScrollTop: 275, finalScrollTop: 275,
    targets: [{ name: 'openapi', rect: { x: 430, y: 0, w: 770, h: 42 },
    viewport: { x: 0, y: 0, w: 1266, h: 790 }, scrollTop: 510, maxScrollTop: 900, reachable: true }] });
});

test('GUI smoke summary exposes settings detail operation reachability without values or labels', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', settingsDetailsReachable: true,
    settingsDetailLayout: { valid: true, viewRestored: true, scrollRestored: true, samples: [{
      name: 'regular-settings-details', viewport: { width: 1266, height: 788 }, valid: true,
      viewRestored: true, scrollRestored: true, sections: [
      { id: 'mcp-settings-details', targetCount: 35, reachableCount: 35, unreachableTargets: [],
        firstTarget: { id: 'mcp-settings-json', reachable: true, scrollTop: 420,
          rect: { left: 430, right: 1200, top: 28, bottom: 210, width: 770, height: 182 },
          viewport: { width: 1266, height: 788 } },
        lastTarget: { id: 'mcp-tool-review', reachable: true, scrollTop: 1620,
          rect: { left: 430, right: 760, top: 700, bottom: 744, width: 330, height: 44 },
          viewport: { width: 1266, height: 788 } },
        placements: [
          { id: 'mcp-settings-json', reachable: true, scrollTop: 420,
            rect: { left: 430, right: 1200, top: 28, bottom: 210, width: 770, height: 182 },
            viewport: { width: 1266, height: 788 } },
          { id: 'mcp-tool-review', reachable: true, scrollTop: 1620,
            rect: { left: 430, right: 760, top: 700, bottom: 744, width: 330, height: 44 },
            viewport: { width: 1266, height: 788 } },
        ] },
    ] }] } });
  assert.deepEqual(summary.settingsDetails, { valid: true, viewRestored: true, scrollRestored: true,
    samples: [{ name: 'regular-settings-details', viewport: { width: 1266, height: 788 }, valid: true,
      viewRestored: true, scrollRestored: true, sections: [
        { id: 'mcp-settings-details', targetCount: 35, reachableCount: 35, unreachableTargets: [],
          firstTarget: { id: 'mcp-settings-json', reachable: true, scrollTop: 420,
            rect: { x: 430, y: 28, w: 770, h: 182 }, viewport: { width: 1266, height: 788 } },
          lastTarget: { id: 'mcp-tool-review', reachable: true, scrollTop: 1620,
            rect: { x: 430, y: 700, w: 330, h: 44 }, viewport: { width: 1266, height: 788 } } },
      ] }] });
  assert.equal(JSON.stringify(summary.settingsDetails).includes('secret'), false);
});

test('GUI smoke summary preserves Project profile control geometry and sidebar scroll reachability', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', projectProfileControlsReachable: true,
    projectProfileLayoutValid: true, projectProfileLayout: {
      valid: true,
      details: { left: 20, right: 390, top: 280, bottom: 410, width: 370, height: 130 },
      placements: [
        { name: 'summary', reachable: true, scrollTop: 140, maxScrollTop: 600,
          rect: { left: 28, right: 382, top: 235, bottom: 279, width: 354, height: 44 },
          scrollport: { left: 20, right: 390, top: 210, bottom: 430, width: 370, height: 220 } },
        { name: 'select', reachable: true, scrollTop: 190, maxScrollTop: 600,
          rect: { left: 28, right: 382, top: 280, bottom: 324, width: 354, height: 44 },
          scrollport: { left: 20, right: 390, top: 210, bottom: 430, width: 370, height: 220 } },
        { name: 'save', reachable: true, scrollTop: 230, maxScrollTop: 600,
          rect: { left: 28, right: 130, top: 326, bottom: 370, width: 102, height: 44 },
          scrollport: { left: 20, right: 390, top: 210, bottom: 430, width: 370, height: 220 } },
      ],
      containsControls: true, controlsDoNotOverlap: true,
    }, sessionProfileControlsReachable: true, sessionProfileLayoutValid: true,
    sessionProfileLayout: { valid: true, details: { left: 20, right: 390, top: 340, bottom: 490, width: 370, height: 150 },
      placements: [{ name: 'session-actions-summary', reachable: true, scrollTop: 210, maxScrollTop: 600,
        rect: { left: 28, right: 382, top: 235, bottom: 279, width: 354, height: 44 },
        scrollport: { left: 20, right: 390, top: 210, bottom: 430, width: 370, height: 220 } }],
      containsControls: true, controlsDoNotOverlap: true } });
  assert.equal(summary.projectProfile.valid, true);
  assert.deepEqual(summary.projectProfile.details, { x: 20, y: 280, w: 370, h: 130 });
  assert.equal(summary.projectProfile.controls.length, 3);
  assert.equal(summary.projectProfile.controls[0].name, 'summary');
  assert.deepEqual(summary.projectProfile.controls[2].rect, { x: 28, y: 326, w: 102, h: 44 });
  assert.equal(summary.projectProfile.controls.every((item) => item.reachable), true);
  assert.equal(summary.projectProfile.controls[1].scrollTop, 190);
  assert.equal(summary.sessionProfile.valid, true);
  assert.equal(summary.sessionProfile.controls[0].name, 'session-actions-summary');
  assert.equal(summary.sessionProfile.controls[0].reachable, true);
  assert.equal(summary.sessionProfile.controls[0].scrollTop, 210);
});

test('GUI smoke summary reports computed contrast samples without UI text contents', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', visibleTextContrastPasses: true,
    colorContrastAudit: { mainView: { controlCount: 24, failures: [], visibleTextNodeCount: 86, textFailures: [], indicatorContrast: { count: 3, failures: [] } },
      settingsView: { controlCount: 36, failures: [], visibleTextNodeCount: 106, textFailures: [], indicatorContrast: { count: 4, failures: [] } },
      darkMainView: { controlCount: 24, failures: [], visibleTextNodeCount: 86, textFailures: [], indicatorContrast: { count: 3, failures: [] } },
      darkSettingsView: { controlCount: 36, failures: [], visibleTextNodeCount: 106, textFailures: [], indicatorContrast: { count: 4, failures: [] } },
      lightThemeApplied: true, darkThemeApplied: true, themeRestored: true, viewRestored: true } });
  assert.deepEqual(summary.contrast, { views: [
    { name: 'lightMainView', controls: 24, visibleTextNodes: 86, failures: [], textFailures: [], indicatorContrast: { count: 3, failures: [] } },
    { name: 'lightSettingsView', controls: 36, visibleTextNodes: 106, failures: [], textFailures: [], indicatorContrast: { count: 4, failures: [] } },
    { name: 'darkMainView', controls: 24, visibleTextNodes: 86, failures: [], textFailures: [], indicatorContrast: { count: 3, failures: [] } },
    { name: 'darkSettingsView', controls: 36, visibleTextNodes: 106, failures: [], textFailures: [], indicatorContrast: { count: 4, failures: [] } },
  ], lightThemeApplied: true, darkThemeApplied: true, themeRestored: true, viewRestored: true });
  assert.equal(summary.checks.count, 1);
  assert.deepEqual(summary.checks.failed, []);
});

test('GUI smoke summary retains English Session classification outcomes without exposing Session text', () => {
  const summary = createGuiSmokeSummary({ result: 'pass', englishLocaleSmoke: { passed: true, language: 'en', noMatch: true,
    localeExpected,
    operationCoverage: { controlCount: 2, historicalElementReferenceCount: 3, detachedControlCount: 1,
      unverifiedCurrentControlCount: 0, operatedControlCount: 2, unoperatedControlCount: 0,
      visibleEnabledControlCount: 2, operatedVisibleEnabledControlCount: 2,
      unoperatedVisibleEnabledControlCount: 0, hiddenOrDetachedControlCount: 0,
      unverifiedVisibleEnabledControlCount: 0, allVisibleEnabledControlsVerified: true,
      inspectedControlCount: 0, inspectedControlIds: [],
      allVisibleEnabledControlsOperated: true,
      controls: [
        { id: 'project-session-search', key: 'project-session-search', tag: 'input', type: 'search',
          disabled: false, hidden: false, visible: true, events: ['input'] },
        { id: 'agent-profile-import-json', key: 'agent-profile-import-json', tag: 'textarea', type: null,
          disabled: false, hidden: false, visible: true, events: ['input'] },
      ], detachedControls: [
        { id: null, key: 'input-3', tag: 'input', type: 'text',
          disabled: false, hidden: false, visible: false, operationState: 'detached', operationContext: 'session-editor',
          operationPath: [{ tag: 'input', id: null, role: null, action: null }], events: [] },
      ] },
    sessionSearch: { busyWhilePending: true, idleAfterCompletion: true, clearSettled: true },
    classificationSaveStatus: 'Session state saved.', prioritySaveStatus: 'Session priority saved.',
    tagValidationStatus: 'Could not save the tags. Check the number of tags, character limits, and input format.',
    tagValidationKeptDialogOpen: true, tagSaveStatus: 'Session tags saved.',
    sessionSummary: { editOpened: true, title: 'Session summary', cancelled: true, restoreNoPrevious: true },
    englishSessionFlagOperations: [
      { flag: 'pinned', value: true, status: 'Session pinned.', persisted: true },
      { flag: 'pinned', value: false, status: 'Session unpinned.', persisted: true },
      { flag: 'unread', value: true, status: 'Session marked as unread.', persisted: true },
      { flag: 'unread', value: false, status: 'Session marked as read.', persisted: true },
      { flag: 'archived', value: true, status: 'Session archived.', persisted: true },
      { flag: 'archived', value: false, status: 'Session restored.', persisted: true },
    ],
    connectionProfileAddStatus: 'Connection profile added. You can enable it from the selection list.',
    connectionProfileAdded: true,
    connectionProfileSaveStatus: 'Connection profile saved.', connectionProfileSaved: true,
    connectionProfileErrorStatus: 'Could not save the connection profile. Check the loopback host, API path, tokenizer contract, and media capabilities.',
    connectionProfilePersistedHost: '127.0.0.3',
    connectionProfileInputPreserved: true,
    mcpResourceBrowser: { opened: true, dialogLabelsEnglish: true, listed: true, externalLabelPreserved: true,
      uriLabelEnglish: true, read: true, previewReadOnly: true, initialFocusCancel: true, closeReturnedFocus: true },
    mcpPromptBrowser: { opened: true, dialogLabelsEnglish: true, listed: true, externalLabelPreserved: true,
      schemaReadOnly: true, read: true, previewReadOnly: true, initialFocusClose: true, closeReturnedFocus: true },
    agentProfileImportedStatus: 'Imported 1 work profiles. They will not apply until selected in a session.',
    agentProfileImportedExpected: 'Imported 1 work profiles. They will not apply until selected in a session.',
    agentProfileImported: true,
    englishProjectProfileMenuOperations: { labelsLocalized: true, selectionSaved: true,
      selectionPersisted: true, restoredThroughMenu: true, restored: true },
    englishSessionProfileMenuOperations: { menuShown: true, labelsLocalized: true, selectionSaved: true,
      selectionPersisted: true, restoredThroughMenu: true, restored: true },
    duplicateProfileErrorStatus: 'A profile with this ID already exists. Remove the duplicate entry. The catalog was not changed.',
    duplicateProfileKeptDialogOpen: true, duplicateProfileRemovedWithoutChanges: true,
    sessionTitle: 'Synthetic private session' } });
  assert.deepEqual(summary.englishLocale, { passed: true, language: 'en', elapsedMs: null,
    operationCoverage: { controlCount: 2, historicalElementReferenceCount: 3, detachedControlCount: 1,
      unverifiedCurrentControlCount: 0, operatedControlCount: 2, unoperatedControlCount: 0,
      visibleEnabledControlCount: 2, operatedVisibleEnabledControlCount: 2,
      unoperatedVisibleEnabledControlCount: 0, hiddenOrDetachedControlCount: 0,
      unverifiedVisibleEnabledControlCount: 0, allVisibleEnabledControlsVerified: true,
      inspectedControlCount: 0, inspectedControlIds: [],
      allVisibleEnabledControlsOperated: true,
      unoperatedControls: [],
      detachedControls: [{ id: null, key: 'input-3', tag: 'input',
        operationContext: 'session-editor',
        inspections: [],
        operationPath: [{ tag: 'input', id: null, role: null, action: null }] }] },
    sessionSearch: { noMatch: true, busyWhilePending: true, idleAfterCompletion: true, clearSettled: true },
    sessionClassification: { statusSaved: true, prioritySaved: true },
    sessionTags: { validationRejected: true, saved: true, validationKeptDialogOpen: true },
    sessionSummary: { editOpened: true, titleEnglish: true, cancelled: true, restoreNoPrevious: true },
    sessionFlags: { pinned: true, unpinned: true, markedUnread: true, markedRead: true, archived: true, restored: true },
    mcpResourceBrowser: { opened: true, dialogLabelsEnglish: true, listed: true, externalLabelPreserved: true,
      uriLabelEnglish: true, read: true, previewReadOnly: true, initialFocusCancel: true, closeReturnedFocus: true },
    mcpPromptBrowser: { opened: true, dialogLabelsEnglish: true, listed: true, externalLabelPreserved: true,
      schemaReadOnly: true, read: true, previewReadOnly: true, initialFocusClose: true, closeReturnedFocus: true },
    connectionProfile: { added: true, saved: true, validationRejected: true, persistedUnchanged: true },
    agentProfileImport: { imported: true, duplicateRejected: true, duplicateKeptDialogOpen: true,
      duplicateRemovedWithoutChanges: true },
    projectProfileMenu: { labelsLocalized: true, selectionSaved: true, selectionPersisted: true,
      restoredThroughMenu: true, restored: true },
    sessionProfileMenu: { menuShown: true, labelsLocalized: true, selectionSaved: true,
      selectionPersisted: true, restoredThroughMenu: true, restored: true } });
  assert.equal(JSON.stringify(summary).includes('Synthetic private session'), false);
});

test('GUI smoke summary exposes measured region and dialog geometry without dumping raw DOM details', () => {
  const result = {
    result: 'pass', platform: 'win32', electronVersion: '45.6.1', nodeVersion: '24.23.0', chromiumVersion: '156.0',
    workflowExecuted: true,
    modelParameterPresetDeleteDialogLayoutValid: true,
    modelParameterPresetDeleteDialogGeometry: { viewport: { width: 900, height: 560 }, dialog: { left: 250, top: 120, right: 650, bottom: 440 } },
    modelProfileDeleteDialogLayoutValid: true,
    modelProfileDeleteDialogGeometry: { viewport: { width: 900, height: 560 }, dialog: { left: 250, top: 120, right: 650, bottom: 440 } },
    layoutEvaluation: { valid: true, failures: [] },
    searchInputLayoutEvaluation: { valid: true, failures: [], samples: [{ name: 'minimum',
      viewport: { width: 886, height: 538 }, searchInputs: {
        session: { visible: true, rect: { left: 32, right: 350, top: 120, bottom: 166, width: 318, height: 46 },
          icon: { left: 44, right: 62, top: 134, bottom: 152, width: 18, height: 18 },
          input: { left: 74, right: 338, top: 121, bottom: 165, width: 264, height: 44 },
          display: 'grid', gridTrackCount: 2, gridTemplateColumns: '20px 264px', iconHiddenFromAccessibility: true },
        settings: { visible: false },
      } }] },
    layoutSamples: [{
      name: 'minimum', window: { width: 900, height: 602 }, viewport: { width: 886, height: 538 },
      layoutMode: 'stacked', document: { clientWidth: 871, scrollWidth: 871, scrollHeight: 2400 },
      layoutRules: { workspace: { display: 'grid', gridTemplateColumns: '368px' },
        composer: { display: 'grid', gridTemplateColumns: '700px 120px' } },
      interactionTargets: { buttons: { count: 8, undersizedCount: 0, minimumWidth: 44, minimumHeight: 44 } },
      elements: {
        projectSidebar: { left: 16, top: 24, width: 368, height: 215, visible: true },
        projectList: { left: 32, top: 900, width: 330, height: 400, visible: true,
          scrollContainers: [{ id: 'project-sidebar', clientHeight: 215, scrollHeight: 440, scrollTop: 10 }] },
        composer: { left: 16, top: 900, width: 800, height: 52, visible: true },
        submit: { left: 828, top: 900, width: 44, height: 44, visible: true },
      },
    }],
    dialogLayoutEvaluation: { valid: true, failures: [] },
    dialogLayoutSamples: [{
      name: 'minimum-session-tags-dialog', viewport: { width: 886, height: 538 },
      dialog: { left: 163, right: 723, top: 97, bottom: 441, scroll: { clientHeight: 344, scrollHeight: 344, scrollTop: 0 } },
      cancel: { left: 176, right: 279, top: 376, bottom: 420, reachable: true },
      confirm: { left: 283, right: 393, top: 376, bottom: 420, reachable: true },
    }, {
      name: 'zoom-project-delete-dialog', zoomFactor: 2, cancelFocusedInitially: true, cancelledWithEscape: true,
      focusReturned: true, viewport: { width: 443, height: 269 },
      dialog: { left: 24, right: 419, top: 24, bottom: 245, scroll: { clientHeight: 220, scrollHeight: 300, scrollTop: 80 } },
      cancel: { left: 40, right: 150, top: 181, bottom: 225, reachable: true, scrollTop: 80 },
      confirm: { left: 160, right: 403, top: 181, bottom: 225, reachable: true, scrollTop: 80 },
    }, {
      name: 'zoom-expanded-composer-dialog', zoomFactor: 2, focusReturned: true, draftRestored: true,
      viewport: { width: 443, height: 269 },
      dialog: { left: 24, right: 419, top: 16, bottom: 253, scroll: { clientHeight: 237, scrollHeight: 237, scrollTop: 0 } },
      close: { left: 352, right: 396, top: 195, bottom: 239, reachable: true },
    }],
    recentSessionNavigation: { valid: true, count: 2,
      disclosure: { left: 20, right: 407, top: 240, bottom: 285, width: 387, height: 45 },
      summary: { left: 28, right: 399, top: 240, bottom: 284, width: 371, height: 44 },
      list: { left: 28, right: 399, top: 294, bottom: 390, width: 371, height: 96 },
      scrollport: { left: 21, right: 407, top: 235, bottom: 993 },
      scrollTop: 0, initialScrollTop: 0, maxScrollTop: 1550,
      summaryAtClick: { left: 28, right: 399, top: 235, bottom: 279, width: 371, height: 44 },
      summaryReachable: true, summaryScrollTop: 10,
      selectedButton: { left: 28, right: 399, top: 346, bottom: 390, width: 371, height: 44 },
      selectedButtonReachable: true, horizontalContainment: true,
      selectedSessionId: 'session-1', selectedProjectName: 'Smoke Project', activeSessionMatches: true },
    zoomEvaluation: {
      viewport: { width: 443, height: 269 }, layoutMode: 'stacked',
      sidebar: { left: 8, right: 403, top: 0, bottom: 190, width: 395, height: 190,
        clientHeight: 190, scrollHeight: 600, scrollTop: 0, overflowY: 'auto' },
      projectList: { left: 24, right: 369, top: 200, bottom: 500, width: 345, height: 300, clientWidth: 345, scrollWidth: 345 },
      projectRow: { left: 24, right: 369, top: 210, bottom: 580, width: 345, height: 370 },
      exportMenu: { left: 32, right: 309, top: 300, bottom: 450, width: 277, height: 150 },
      sessionRow: { left: 42, right: 383, top: 300, bottom: 520, width: 341, height: 220, controls: [
        { left: 42, right: 383, top: 300, bottom: 360, width: 341, height: 60 },
        { left: 42, right: 205, top: 368, bottom: 430, width: 163, height: 62 },
        { left: 220, right: 383, top: 368, bottom: 430, width: 163, height: 62 },
        { left: 42, right: 383, top: 440, bottom: 480, width: 341, height: 40 },
      ], scrollPath: { scrollport: { left: 24, right: 395, top: 0, bottom: 108 }, scrollTop: 0, maxScrollTop: 2796 },
      reachability: [
        { controlIndex: 0, scrollTop: 1270, maxScrollTop: 2796, scrollport: { left: 24, right: 395, top: 0, bottom: 108 },
          control: { left: 42, right: 383, top: 20, bottom: 64 } },
        { controlIndex: 3, scrollTop: 1410, maxScrollTop: 2796, scrollport: { left: 24, right: 395, top: 0, bottom: 108 },
          control: { left: 42, right: 383, top: 40, bottom: 84 } },
      ] },
      primary: { left: 8, right: 403, top: 210, bottom: 1000, width: 395, height: 790 },
      request: { left: 24, right: 350, top: 900, bottom: 980, width: 326, height: 80 },
      submit: { left: 362, right: 403, top: 930, bottom: 974, width: 41, height: 44 },
      composerControlsOverlap: false,
      document: { clientWidth: 435, scrollWidth: 435, clientHeight: 269, scrollHeight: 1800 },
    },
    zoomSessionRowEvaluation: { valid: true, failures: [] },
  };

  const summary = createGuiSmokeSummary(result);
  assert.equal(summary.layout.samples[0].regions.projectSidebar[2], 368);
  assert.deepEqual(summary.layout.samples[0].projectListScroll,
    [{ ancestor: 'project-sidebar', client: 215, content: 440, top: 10 }]);
  assert.equal(summary.layout.samples[0].document.horizontalOverflow, 0);
  assert.equal(summary.layout.samples[0].regions.submit[0], 828);
  assert.deepEqual(summary.layout.samples[0].gridTracks, {
    workspace: { display: 'grid', columns: '368px' }, composer: { display: 'grid', columns: '700px 120px' },
  });
  assert.deepEqual(summary.layout.samples[0].interactionTargets.buttons,
    { count: 8, undersizedCount: 0, minimumWidth: 44, minimumHeight: 44 });
  assert.equal(summary.layout.searchInputs.valid, true);
  assert.equal(summary.layout.searchInputs.samples[0].searchInputs.session.input.h, 44);
  assert.equal(JSON.stringify(summary.layout.searchInputs).includes('Synthetic private session'), false);
  assert.equal(summary.dialogs.samples[0].confirm.h, 44);
  assert.equal(summary.dialogs.samples[0].confirm.reachable, true);
  assert.equal(summary.dialogs.samples[1].zoomFactor, 2);
  assert.deepEqual(summary.dialogs.samples[1].viewport, [443, 269]);
  assert.equal(summary.dialogs.samples[1].cancelledWithEscape, true);
  assert.equal(summary.dialogs.samples[1].focusReturned, true);
  assert.equal(summary.dialogs.samples[2].close.reachable, true);
  assert.equal(summary.dialogs.samples[2].draftRestored, true);
  assert.equal(summary.modelDeletionDialogs.preset.valid, true);
  assert.equal(summary.modelDeletionDialogs.preset.geometry.viewport.width, 900);
  assert.equal(summary.modelDeletionDialogs.profile.valid, true);
  assert.equal(summary.recentSessionNavigation.valid, true);
  assert.equal(summary.recentSessionNavigation.count, 2);
  assert.deepEqual(summary.recentSessionNavigation.summaryAtClick, { x: 28, y: 235, w: 371, h: 44 });
  assert.equal(summary.recentSessionNavigation.summaryReachable, true);
  assert.equal(summary.recentSessionNavigation.summaryScrollTop, 10);
  assert.deepEqual(summary.recentSessionNavigation.selectedButton, { x: 28, y: 346, w: 371, h: 44 });
  assert.equal(summary.recentSessionNavigation.activeSessionMatches, true);
  assert.deepEqual(summary.zoom.viewport, [443, 269]);
  assert.equal(summary.zoom.projectList.w, 345);
  assert.equal(summary.zoom.projectList.horizontalOverflow, 0);
  assert.deepEqual(summary.zoom.sidebar.scroll, { client: 190, content: 600, top: 0, overflowY: 'auto' });
  assert.equal(summary.zoom.sessionRow.controlCount, 4);
  assert.deepEqual(summary.zoom.sessionRow.scrollPath, { scrollport: { x: 24, y: 0, w: 371, h: 108 },
    scrollTop: 0, maxScrollTop: 2796, reachableOperations: [
      { index: 0, scrollTop: 1270, rect: { x: 42, y: 20, w: 341, h: 44 } },
      { index: 3, scrollTop: 1410, rect: { x: 42, y: 40, w: 341, h: 44 } },
    ] });
  assert.deepEqual(summary.zoom.sessionRow.audit, { valid: true, failures: [] });
  assert.equal(summary.checks.count, 3);
  assert.deepEqual(summary.checks.failed, []);
  assert.equal(JSON.stringify(summary).includes('scrollContainers'), false);
});

test('GUI smoke summary reports every opened dialog geometry without exposing control labels', () => {
  const summary = createGuiSmokeSummary({
    dialogOpenLayoutEvaluation: { valid: true, failures: [], observedOpenCount: 12, distinctDialogCount: 10 },
    expectedDialogIds: ['example-dialog', 'not-opened-dialog'],
    dialogOpenSamples: [{ dialogId: 'example-dialog', sampledOpen: true,
      viewport: { width: 900, height: 600 },
      dialog: { rect: { left: 100, right: 600, top: 50, bottom: 450, width: 500, height: 400 },
        scroll: { clientWidth: 498, clientHeight: 398, scrollWidth: 498, scrollHeight: 420, scrollTop: 0 } },
      controls: [{ tag: 'button', rect: { width: 43, height: 44 }, label: 'must not appear' }] }],
  });
  assert.equal(summary.openedDialogs.valid, true);
  assert.equal(summary.openedDialogs.observedOpenCount, 12);
  assert.equal(summary.openedDialogs.distinctDialogCount, 10);
  assert.equal(summary.openedDialogs.expectedDialogCount, 2);
  assert.deepEqual(summary.openedDialogs.unobservedDialogIds, ['not-opened-dialog']);
  assert.equal(summary.openedDialogs.samples[0].dialog.w, 500);
  assert.equal(summary.openedDialogs.samples[0].undersizedButtonCount, 1);
  assert.ok(!JSON.stringify(summary.openedDialogs).includes('must not appear'));
});

test('GUI smoke summary reports high-zoom dialog viewport and coverage separately', () => {
  const summary = createGuiSmokeSummary({
    zoomDialogOpenLayoutEvaluation: { valid: true, failures: [], observedOpenCount: 60, distinctDialogCount: 30 },
    zoomedDialogProbe: { viewport: { width: 443, height: 269 } },
    expectedDialogIds: Array.from({ length: 30 }, (_, index) => `dialog-${index}`),
    zoomDialogOpenSamples: Array.from({ length: 30 }, (_, index) => ({ dialogId: `dialog-${index}`, viewport: { width: 443, height: 269 },
      sampledOpen: true, dialog: { rect: { left: 16, right: 427, top: 24, bottom: 245, width: 411, height: 221 },
        scroll: { clientWidth: 400, clientHeight: 220, scrollWidth: 400, scrollHeight: 300, scrollTop: 0 } }, controls: [] })),
    zoomDialogOpenSamples: [{ dialogId: 'dialog-0', viewport: { width: 443, height: 269 }, sampledOpen: true,
      dialog: { rect: { left: 16, right: 427, top: 24, bottom: 245, width: 411, height: 221 },
        scroll: { clientWidth: 400, clientHeight: 220, scrollWidth: 400, scrollHeight: 300, scrollTop: 0 } },
      controls: [] }],
  });
  assert.equal(summary.zoomedOpenedDialogs.valid, true);
  assert.equal(summary.zoomedOpenedDialogs.expectedDialogCount, 30);
  assert.equal(summary.zoomedOpenedDialogs.distinctDialogCount, 30);
  assert.deepEqual(summary.zoomedOpenedDialogs.viewport, [443, 269]);
});

test('opened dialog summary retains control rectangles and scroll paths without labels', () => {
  const result = createGuiSmokeSummary({
    result: 'pass',
    expectedDialogIds: ['sample-dialog'],
    dialogOpenLayoutEvaluation: { valid: true, observedOpenCount: 1, distinctDialogCount: 1 },
    dialogOpenSamples: [{ dialogId: 'sample-dialog', sampledOpen: true, rootLayered: true, focusedElementInDialog: true,
      viewport: { width: 800, height: 600 },
      dialog: { rect: { left: 100, right: 700, top: 100, bottom: 500, width: 600, height: 400 },
        appearance: { backgroundColor: 'rgb(36, 36, 36)', padding: [20, 20, 20, 20],
          backdropBackgroundColor: 'rgba(0, 0, 0, 0.68)' },
        scroll: { clientWidth: 580, scrollWidth: 580, clientHeight: 300, scrollHeight: 500, scrollTop: 40 } },
      controls: [{ tag: 'button', type: 'button', disabled: false,
        rect: { left: 120, right: 220, top: 420, bottom: 464, width: 100, height: 44 },
        scrollAncestors: [{ rect: { left: 110, right: 690, top: 120, bottom: 420, width: 580, height: 300 },
          overflowX: 'hidden', clientLeft: 0, clientWidth: 580, scrollWidth: 580, scrollLeft: 0,
          overflowY: 'auto', clientTop: 0, clientHeight: 300, scrollHeight: 500, scrollTop: 40 }] }],
    }],
  });
  assert.deepEqual(result.openedDialogs.samples[0].dialog.appearance, { backgroundColor: 'rgb(36, 36, 36)',
    padding: [20, 20, 20, 20], backdropBackgroundColor: 'rgba(0, 0, 0, 0.68)' });
  assert.equal(result.openedDialogs.samples[0].focusedElementInDialog, true);
  assert.deepEqual(result.openedDialogs.samples[0].controls, [{ id: null, controlIndex: null, containsControlIndexes: [],
    tag: 'button', type: 'button', disabled: false,
    rect: { x: 120, y: 420, w: 100, h: 44 },
    scrollAncestors: [{ rect: { x: 110, y: 120, w: 580, h: 300 }, overflowX: 'hidden',
      clientLeft: 0, clientWidth: 580, scrollWidth: 580, scrollLeft: 0, overflowY: 'auto',
      clientTop: 0, clientHeight: 300, scrollHeight: 500, scrollTop: 40 }] }]);
});
