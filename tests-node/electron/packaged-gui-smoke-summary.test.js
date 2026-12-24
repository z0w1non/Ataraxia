import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { summarizePackagedGuiSmokeOutput, summarizePackagedOperationCoverageForConsole } from './packaged-gui-smoke-summary.js';

test('配布GUIの成功出力は詳細な操作証拠を件数に集約する', () => {
  const coverage = { sourceUnverified: 0, crossLocaleSingleLocaleOperationEvidence: [{ key: 'synthetic' }],
    crossLocaleStateOnlyUnkeyedEvidence: [{ key: 'a' }, { key: 'b' }] };
  assert.deepEqual(summarizePackagedOperationCoverageForConsole(coverage), {
    sourceUnverified: 0, crossLocaleSingleLocaleOperationEvidenceCount: 1, crossLocaleStateOnlyUnkeyedEvidenceCount: 2,
  });
  assert.equal(coverage.crossLocaleSingleLocaleOperationEvidence.length, 1);
});

const packagedRunner = await readFile(new URL('../run-packaged-electron-smoke.js', import.meta.url), 'utf8');

function measuredSearchField(visible, left, top, width) {
  return visible ? { visible: true,
    rect: { x: left, y: top, w: width, h: 46 },
    icon: { x: left + 12, y: top + 14, w: 18, h: 18 },
    input: { x: left + 42, y: top + 1, w: width - 54, h: 44 },
    display: 'grid', gridTrackCount: 2, gridTemplateColumns: `20px ${width - 54}px`,
    iconHiddenFromAccessibility: true } : { visible: false };
}

function measuredSearchSample(name, viewport) {
  const settingsView = name.endsWith('-settings');
  return { name, viewport: { width: viewport[0], height: viewport[1], deviceScaleFactor: 1.5 }, searchInputs: {
    session: measuredSearchField(!settingsView, 32, 120, Math.min(318, viewport[0] - 48)),
    settings: measuredSearchField(settingsView, viewport[0] >= 880 ? 404 : 16, 400,
      viewport[0] >= 880 ? 356 : viewport[0] - 32),
  } };
}

const dialogAppearance = { backgroundColor: 'rgb(36, 36, 36)', color: 'rgb(245, 245, 245)',
  borderTopColor: 'rgb(102, 102, 102)', borderTopWidth: 1, borderTopStyle: 'solid',
  borderTopLeftRadius: '12px', boxSizing: 'border-box', padding: [20, 20, 20, 20],
  backdropBackgroundColor: 'rgba(0, 0, 0, 0.68)' };

const guiSummary = {
  result: 'pass',
  configResetVerified: true,
  coldStartSavedModelVerified: true,
  coldStartNoProjectsVerified: true,
  coldStartWindowReadyVerified: true,
  coldStartRelaunchVerified: true,
  coldStartSplashVerified: true,
  coldStartCloseGuardVerified: true,
  relatedConversationSearch: true,
  relatedConversationSearchCancellation: true,
  promptComponentEditorVerified: true,
  refinementCatalogSaved: true,
  sessionSummary: true,
  sessionHoverPreview: true,
  conversationQuoteInsertion: true,
  narrationPassed: true,
  checks: { count: 301, failed: [] },
  operationCoverage: { unverifiedCurrentControlCount: 0 },
  crossLocaleOperationCoverage: { unoperatedInteractiveStableControlCount: 0,
    unoperatedUnkeyedControlCount: 0, ambiguousStableKeyCount: 0 },
  startupFailureLogged: true,
  startupFailureExitCode: 1,
  startupFailureDefaultPathUsed: true,
  startupFailureLogPath: 'C:\\SyntheticLocalAppData\\Ataraxia\\logs\\ataraxia-startup.jsonl',
  conversationImports: { openWebUiJson: true, sillyTavernJsonl: true, ataraxiaJsonl: true,
    libreChatJson: true, chatGptZip: true, chatGptZipCancelPreservedSessions: true },
  conversationContextVisibility: { requestExcludedAndPersisted: true, requestRestoredAndPersisted: true,
    reportExcludedAndPersisted: true, reportRestoredAndPersisted: true },
  conversationQueryRegeneration: true,
  conversationMarkdownRendering: true,
  knowledgeNotes: { characterCardJson: { previewShown: true, cancelPreserved: true, persisted: true } },
  accessibility: {
    dialogs: { expectedCount: 30, observedCount: 30,
      expectedIds: Array.from({ length: 30 }, (_, index) => `dialog-${index}`),
      samples: Array.from({ length: 30 }, (_, index) => ({
      id: `dialog-${index}`, dialogCount: 1, namedDialogCount: 1, unnamedDialogCount: 0,
      interactiveCount: 3, unnamedInteractiveCount: 0 })) },
    confirmations: { expectedCount: 6, observedCount: 6,
      expectedIds: Array.from({ length: 6 }, (_, index) => `confirmation-${index}`),
      samples: Array.from({ length: 6 }, (_, index) => ({
      id: `confirmation-${index}`, initialFocusIsCancel: true, escapeCloses: true })) },
  },
  englishLocale: { passed: true, language: 'en', elapsedMs: 1234,
    operationCoverage: { allVisibleEnabledControlsOperated: true, allVisibleEnabledControlsVerified: true,
      unoperatedVisibleEnabledControlCount: 0, unverifiedVisibleEnabledControlCount: 0 },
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
      selectionPersisted: true, restoredThroughMenu: true, restored: true } },
  layout: { valid: true, searchInputs: { valid: true, failures: [], samples: [
    measuredSearchSample('regular', [1266, 792]), measuredSearchSample('minimum', [886, 538]),
    measuredSearchSample('regular-settings', [1266, 792]), measuredSearchSample('minimum-settings', [886, 538]),
    measuredSearchSample('zoom-main', [443, 269]), measuredSearchSample('zoom-settings', [443, 269]),
  ] }, samples: ['regular', 'minimum', 'regular-settings', 'minimum-settings', 'zoom-main',
    'zoom-main-max-conversation-text', 'zoom-settings'].map((name) => ({
    name, viewport: name.startsWith('zoom-') ? [443, 269] : name.startsWith('minimum') ? [886, 538] : [1266, 792],
    zoomFactor: name.startsWith('zoom-') ? 2 : 1,
    layoutMode: name === 'zoom-main-max-conversation-text' ? 'stacked' : 'split',
    conversationFontScalePercent: name === 'zoom-main-max-conversation-text' ? 140 : 100,
    conversationFontSizePx: name === 'zoom-main-max-conversation-text' ? 19.6 : 14,
    conversationTextProbe: name === 'zoom-main-max-conversation-text' ? {
      textLength: 600, fontSizePx: 19.6, containerWidth: 350, clientWidth: 350,
      scrollWidth: 350, visualLineCount: 14,
    } : null,
    gridTracks: { workspace: { columns: '368px 830px' } },
    regions: name.includes('settings')
      ? { settingsPanel: [404, 62, 830, 758] }
      : { projectSidebar: [16, 62, 368, 758], primaryView: [404, 62, 830, 758] },
    document: { horizontalOverflow: 0 },
  })) },
  openedDialogs: { valid: true, expectedDialogCount: 30, distinctDialogCount: 30, observedOpenCount: 47,
    samples: [{ dialogId: 'model-comparison-dialog', focusedElementInDialog: true, viewport: [1266, 792],
      dialog: { x: 350, y: 280, w: 576, h: 232, appearance: dialogAppearance,
        scroll: { client: [576, 232], content: [576, 232], top: 0 } },
      interactiveControlCount: 5, controls: [] }] },
  zoomedOpenedDialogs: { valid: true, expectedDialogCount: 30, distinctDialogCount: 30,
    observedOpenCount: 64, viewport: [443, 269], unobservedDialogIds: [],
    samples: [{ dialogId: 'model-comparison-dialog', focusedElementInDialog: true, viewport: [443, 269],
      dialog: { x: 20, y: 24, w: 395, h: 220, appearance: dialogAppearance,
        scroll: { client: [395, 219], content: [395, 340], top: 31 } },
      interactiveControlCount: 5, undersizedButtonCount: 0, controls: [{ tag: 'button', type: 'button', disabled: false,
        rect: { x: 40, y: 200, w: 80, h: 44 }, scrollAncestors: [] }] }] },
};

test('配布GUI検証は設定初期化の保存と再起動の証拠を要求する', () => {
  const incomplete = { ...guiSummary, configResetVerified: false };
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`), /configuration reset/u);
});

test('packaged GUI smoke preserves measured responsive and high-zoom dialog evidence', () => {
  const result = summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(guiSummary)}\nEvidence: temporary`);
  assert.equal(result.checkCount, 301);
  assert.equal(result.startupFailureLogged, true);
  assert.equal(result.startupFailureExitCode, 1);
  assert.equal(result.startupFailureDefaultPathUsed, true);
  assert.equal(result.startupFailureLogPath, guiSummary.startupFailureLogPath);
  assert.deepEqual(result.operationCoverage, { sourceUnverified: 0,
    crossLocaleUnoperatedInteractive: 0, crossLocaleUnkeyed: 0, crossLocaleAmbiguous: 0,
    crossLocaleUnverifiedInteractive: 0, crossLocaleInspectedStable: 0, crossLocaleInspectedUnkeyed: 0,
    crossLocaleStateOnlyStable: 0, crossLocaleStateOnlyUnkeyed: 0, crossLocaleStateOnlyStableKeys: [] });
  assert.equal(result.englishLocale.elapsedMs, 1234);
  assert.deepEqual(result.conversationImports, guiSummary.conversationImports);
  assert.deepEqual(result.conversationContextVisibility, guiSummary.conversationContextVisibility);
  assert.equal(result.conversationQueryRegeneration, true);
  assert.equal(result.conversationMarkdownRendering, true);
  assert.equal(result.searchInputs.length, 6);
  assert.equal(result.searchInputs.find((sample) => sample.name === 'zoom-settings').searchInputs.settings.input.h, 44);
  assert.deepEqual(result.layoutSamples[0], {
    name: 'regular', viewport: [1266, 792], layoutMode: 'split',
    zoomFactor: 1,
    conversationFontSizePx: 14,
    conversationFontScalePercent: 100,
    conversationTextProbe: null,
    workspaceColumns: '368px 830px', projectSidebar: [16, 62, 368, 758],
    primaryView: [404, 62, 830, 758], settingsPanel: undefined, horizontalOverflow: 0,
  });
  assert.equal(result.openedDialogs.expected, 30);
  assert.equal(result.openedDialogs.distinct, 30);
  assert.equal(result.openedDialogs.observations, 47);
  assert.equal(result.openedDialogs.samples[0].dialog.w, 576);
  assert.deepEqual(result.openedDialogs.samples[0].dialog.appearance, dialogAppearance);
  assert.deepEqual(result.accessibility.dialogs, guiSummary.accessibility.dialogs);
  assert.deepEqual(result.accessibility.confirmations, guiSummary.accessibility.confirmations);
  assert.deepEqual(result.zoomedDialogs, { viewport: [443, 269], expected: 30,
    distinct: 30, observations: 64, samples: [{ dialogId: 'model-comparison-dialog', focusedElementInDialog: true, viewport: [443, 269],
      dialog: guiSummary.zoomedOpenedDialogs.samples[0].dialog, interactiveControlCount: 5,
      controls: guiSummary.zoomedOpenedDialogs.samples[0].controls }] });
});

test('配布GUI証跡は操作と状態検査による確認を区別する', () => {
  const inspected = structuredClone(guiSummary);
  Object.assign(inspected.crossLocaleOperationCoverage, {
    unoperatedInteractiveStableControlCount: 3, unoperatedUnkeyedControlCount: 2,
    unverifiedInteractiveStableControlCount: 0, unverifiedUnkeyedControlCount: 0,
    verifiedByInspectionStableControlCount: 3, verifiedByInspectionUnkeyedControlCount: 2,
    stateOnlyStableControlCount: 2, stateOnlyUnkeyedControlCount: 1, stateOnlyStableKeys: ['id:one', 'id:two'],
    stateOnlyUnkeyedEvidence: [{ tag: 'button', operationContext: 'sample-dialog' }],
  });
  const coverage = summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(inspected)}`).operationCoverage;
  assert.equal(coverage.crossLocaleUnoperatedInteractive, 3);
  assert.equal(coverage.crossLocaleUnverifiedInteractive, 0);
  assert.equal(coverage.crossLocaleInspectedStable, 3);
  assert.equal(coverage.crossLocaleInspectedUnkeyed, 2);
  assert.equal(coverage.crossLocaleStateOnlyStable, 2);
  assert.equal(coverage.crossLocaleStateOnlyUnkeyed, 1);
  assert.deepEqual(coverage.crossLocaleStateOnlyStableKeys, ['id:one', 'id:two']);
  assert.deepEqual(coverage.crossLocaleStateOnlyUnkeyedEvidence, [{ tag: 'button', operationContext: 'sample-dialog' }]);
});

test('packaged GUI smoke rejects a missing narration outcome even when other checks pass', () => {
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify({ ...guiSummary, narrationPassed: false })}`),
    /narration start\/stop or explicit unavailable state/u);
});

test('packaged GUI smoke requires and reports all persisted conversation context visibility actions', () => {
  for (const name of Object.keys(guiSummary.conversationContextVisibility)) {
    const incomplete = structuredClone(guiSummary);
    incomplete.conversationContextVisibility[name] = false;
    assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`),
      /all persisted conversation context visibility actions/u);
  }
  assert.deepEqual(summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(guiSummary)}`).conversationContextVisibility,
    guiSummary.conversationContextVisibility);
});

test('packaged GUI smoke rejects unresolved cross-locale operation coverage', () => {
  const incomplete = structuredClone(guiSummary);
  incomplete.crossLocaleOperationCoverage.unoperatedUnkeyedControlCount = 1;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`),
    /cross-locale interactive operation coverage/u);
});

test('配布GUI検証は保存済みモデルと空プロジェクトの起動証拠を要求する', () => {
  for (const key of ['coldStartSavedModelVerified', 'coldStartNoProjectsVerified', 'coldStartWindowReadyVerified', 'coldStartRelaunchVerified', 'coldStartSplashVerified', 'coldStartCloseGuardVerified']) {
    const incomplete = { ...guiSummary, [key]: false };
    assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`), /cold-start GUI checks/u);
  }
});

test('packaged GUI smoke rejects a missing startup-failure log or nonzero exit result', () => {
  for (const mutation of [
    { startupFailureLogged: false },
    { startupFailureExitCode: 0 },
    { startupFailureDefaultPathUsed: false },
    { startupFailureLogPath: null },
  ]) {
    assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify({ ...guiSummary, ...mutation })}`),
      /isolated startup failure log path and nonzero process exit evidence/u);
  }
});

test('packaged GUI smoke requires each supported conversation import gate', () => {
  const incomplete = structuredClone(guiSummary);
  delete incomplete.conversationImports.libreChatJson;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}\n`),
    /conversation import readback/u);
});

test('packaged GUI smoke requires a completed related conversation readback', () => {
  const incomplete = structuredClone(guiSummary);
  incomplete.relatedConversationSearch = false;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}\n`),
    /read only related conversation search GUI readback/u);
  const cancellationIncomplete = structuredClone(guiSummary);
  cancellationIncomplete.relatedConversationSearchCancellation = false;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(cancellationIncomplete)}\n`),
    /closing an active related conversation search aborts its embedding request/u);
});

test('配布GUI検証はプロンプト部品編集と改訂テンプレート選択の証拠を要求する', () => {
  for (const [key, message] of [['promptComponentEditorVerified', /prompt component editing/u],
    ['refinementCatalogSaved', /response refinement catalog/u]]) {
    const incomplete = structuredClone(guiSummary);
    incomplete[key] = false;
    assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}\n`), message);
  }
});

test('packaged GUI smoke requires Session summary edit, generation, save, and restore evidence', () => {
  const incomplete = structuredClone(guiSummary);
  incomplete.sessionSummary = false;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}\n`),
    /session summary edit/u);
});

test('packaged GUI smoke requires Session hover preview content, placement, and read-only evidence', () => {
  const incomplete = structuredClone(guiSummary);
  incomplete.sessionHoverPreview = false;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}\n`),
    /session hover preview request\/response/u);
});

test('packaged GUI smoke requires actual conversation quote insertion without sending', () => {
  const incomplete = structuredClone(guiSummary);
  incomplete.conversationQuoteInsertion = false;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}\n`),
    /conversation quote selection/u);
});

test('packaged GUI smoke requires Chromium Markdown DOM, safety and storage readback', () => {
  const incomplete = structuredClone(guiSummary);
  incomplete.conversationMarkdownRendering = false;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}\n`),
    /Chromium Markdown block rendering/u);
});

test('packaged GUI smoke rejects missing dialog computed-style evidence', () => {
  const missing = structuredClone(guiSummary);
  delete missing.openedDialogs.samples[0].dialog.appearance;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(missing)}\n`),
    /complete normal dialog geometry evidence/u);
});

test('packaged GUI smoke rejects dialog evidence that does not move focus into the modal', () => {
  const missing = structuredClone(guiSummary);
  missing.zoomedOpenedDialogs.samples[0].focusedElementInDialog = false;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(missing)}\n`),
    /complete high-zoom dialog evidence/u);
});

test('packaged GUI summary rejects a missing or undersized shared search field measurement', () => {
  const missing = structuredClone(guiSummary);
  missing.layout.searchInputs.samples = missing.layout.searchInputs.samples.filter((sample) => sample.name !== 'zoom-settings');
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(missing)}\n`),
    /shared search input geometry evidence/u);
  const undersized = structuredClone(guiSummary);
  undersized.layout.searchInputs.samples.find((sample) => sample.name === 'minimum-settings').searchInputs.settings.input.h = 42;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(undersized)}\n`),
    /two-column search field geometry/u);
});

test('packaged GUI smoke requires and reports JSON Lorebook preview, cancel, and persistence gates', () => {
  const summary = summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(guiSummary)}\n`);
  assert.deepEqual(summary.knowledgeNotes.characterCardJson,
    { previewShown: true, cancelPreserved: true, persisted: true });
  for (const field of ['previewShown', 'cancelPreserved', 'persisted']) {
    const missing = structuredClone(guiSummary);
    missing.knowledgeNotes.characterCardJson[field] = false;
    assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(missing)}\n`), /JSON Character Card Lorebook GUI evidence/u);
  }
  const missingGroup = structuredClone(guiSummary);
  delete missingGroup.knowledgeNotes;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(missingGroup)}\n`), /JSON Character Card Lorebook GUI evidence/u);
});

test('配布smoke最終JSONへ個別のJSON Lorebook証拠を転記する', () => {
  const start = packagedRunner.indexOf('const packagedGuiSummary = {');
  const end = packagedRunner.indexOf('\n  };', start);
  assert.ok(start >= 0 && end > start);
  assert.match(packagedRunner.slice(start, end), /knowledgeNotes:\s*packagedGuiEvidence\.knowledgeNotes/u,
    '配布smoke最終結果へJSON Lorebookの個別gateを残してください');
});

test('packaged GUI smoke rejects missing or failing per-dialog accessibility evidence', () => {
  const incomplete = structuredClone(guiSummary);
  incomplete.accessibility.dialogs.samples.pop();
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}\n`),
    /complete redacted dialog accessibility evidence/u);
  const unnamed = structuredClone(guiSummary);
  unnamed.accessibility.dialogs.samples[0].unnamedInteractiveCount = 1;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(unnamed)}\n`),
    /complete redacted dialog accessibility evidence/u);
  const escapeFailure = structuredClone(guiSummary);
  escapeFailure.accessibility.confirmations.samples[0].escapeCloses = false;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(escapeFailure)}\n`),
    /complete confirmation keyboard accessibility evidence/u);
  const duplicate = structuredClone(guiSummary);
  duplicate.accessibility.dialogs.samples[1].id = duplicate.accessibility.dialogs.samples[0].id;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(duplicate)}\n`),
    /complete redacted dialog accessibility evidence/u);
  const unexpected = structuredClone(guiSummary);
  unexpected.accessibility.confirmations.samples[0].id = 'unexpected-confirmation';
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(unexpected)}\n`),
    /complete confirmation keyboard accessibility evidence/u);
});

test('packaged GUI summary preserves long conversation line wrapping geometry', () => {
  const result = summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(guiSummary)}\n`);
  const probe = result.layoutSamples.find((sample) => sample.name === 'zoom-main-max-conversation-text').conversationTextProbe;
  assert.deepEqual(probe, guiSummary.layout.samples.find((sample) => sample.name === 'zoom-main-max-conversation-text').conversationTextProbe);
  const incomplete = structuredClone(guiSummary);
  incomplete.layout.samples.find((sample) => sample.name === 'zoom-main-max-conversation-text').conversationTextProbe.scrollWidth += 10;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`), /conversation text wrapping geometry/u);
});

test('packaged GUI smoke summary rejects missing high-zoom geometry coverage', () => {
  const incomplete = structuredClone(guiSummary);
  incomplete.zoomedOpenedDialogs.distinctDialogCount = 29;
  incomplete.zoomedOpenedDialogs.unobservedDialogIds = ['missing-dialog'];
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`), /high-zoom dialog evidence/u);
});

test('packaged GUI smoke summary requires English Session classification outcomes', () => {
  const incomplete = structuredClone(guiSummary);
  incomplete.englishLocale.sessionTags.validationRejected = false;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`), /English locale profile operations/u);
});

test('packaged GUI smoke summary requires English search busy and clear completion states', () => {
  const incomplete = structuredClone(guiSummary);
  incomplete.englishLocale.sessionSearch.clearSettled = false;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}\n`),
    /English locale profile operations/u);
});

test('packaged GUI smoke summary requires an English connection-profile operation', () => {
  const incomplete = structuredClone(guiSummary);
  incomplete.englishLocale.connectionProfile.added = false;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`), /English locale profile operations/u);
  incomplete.englishLocale.connectionProfile.added = true;
  incomplete.englishLocale.connectionProfile.saved = false;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`), /English locale profile operations/u);
  incomplete.englishLocale.connectionProfile.saved = true;
  incomplete.englishLocale.connectionProfile.validationRejected = false;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`), /English locale profile operations/u);
  incomplete.englishLocale.connectionProfile.validationRejected = true;
  incomplete.englishLocale.connectionProfile.persistedUnchanged = false;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`), /English locale profile operations/u);
  incomplete.englishLocale.connectionProfile.persistedUnchanged = true;
  incomplete.englishLocale.agentProfileImport.duplicateRejected = false;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`), /English locale profile operations/u);
  incomplete.englishLocale.agentProfileImport.duplicateRejected = true;
  incomplete.englishLocale.sessionFlags.archived = false;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`), /English locale profile operations/u);
  incomplete.englishLocale.sessionFlags.archived = true;
  incomplete.englishLocale.mcpResourceBrowser.closeReturnedFocus = false;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`), /English locale profile operations/u);
  incomplete.englishLocale.mcpResourceBrowser.closeReturnedFocus = true;
  incomplete.englishLocale.mcpPromptBrowser.schemaReadOnly = false;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`), /English locale profile operations/u);
});

test('packaged GUI smoke summary requires Project and Session profile menu save and restore readback', () => {
  for (const [menu, field] of [['projectProfileMenu', 'selectionPersisted'], ['sessionProfileMenu', 'restored']]) {
    const incomplete = structuredClone(guiSummary);
    incomplete.englishLocale[menu][field] = false;
    assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`),
      /English locale profile operations/u);
  }
});

test('packaged GUI smoke requires every visible control to be operated or verified', () => {
  const inspected = structuredClone(guiSummary);
  inspected.englishLocale.operationCoverage.allVisibleEnabledControlsOperated = false;
  inspected.englishLocale.operationCoverage.unoperatedVisibleEnabledControlCount = 2;
  assert.doesNotThrow(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(inspected)}`));
  inspected.englishLocale.operationCoverage.unverifiedVisibleEnabledControlCount = 1;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(inspected)}`), /English locale profile operations/u);
});

test('packaged GUI smoke summary requires latest-query regeneration interaction readback', () => {
  const incomplete = structuredClone(guiSummary);
  incomplete.conversationQueryRegeneration = false;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`),
    /latest-query conversation regeneration/u);
});

test('配布GUI検証は最小サイズを超える拡大表示の証拠を拒否する', () => {
  const summary = structuredClone(guiSummary);
  summary.layout.samples.find((sample) => sample.name === 'zoom-main-max-conversation-text').viewport = [600, 400];
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(summary)}`), /200 percent layout/u);
});

test('packaged GUI smoke summary rejects missing measured region geometry', () => {
  const incomplete = structuredClone(guiSummary);
  incomplete.layout.samples.find((sample) => sample.name === 'minimum').regions.primaryView = undefined;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`),
    /layout geometry evidence for minimum; observed state: \{"hasViewport":true,"hasProjectSidebar":true,"sidebarRequirementMet":true,"hasPrimaryRegion":false,"hasHorizontalOverflow":true\}/u);
});

test('追加で計測されたダイアログがあっても必須ダイアログ証跡を受け入れる', () => {
  const summary = structuredClone(guiSummary);
  summary.openedDialogs.expectedDialogCount = 28;
  summary.openedDialogs.distinctDialogCount = 32;
  summary.openedDialogs.samples.push({ ...summary.openedDialogs.samples[0], id: 'extra-dialog',
    dialogId: 'extra-dialog' });
  assert.doesNotThrow(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(summary)}`));
});

test('settings layout evidence requires the settings panel and confirms the Project sidebar is absent', () => {
  const incomplete = structuredClone(guiSummary);
  const settings = incomplete.layout.samples.find((sample) => sample.name === 'minimum-settings');
  settings.regions.projectSidebar = undefined;
  assert.doesNotThrow(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`));
  settings.regions.settingsPanel = undefined;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`),
    /layout geometry evidence for minimum-settings; observed state: \{"hasViewport":true,"hasProjectSidebar":false,"sidebarRequirementMet":true,"hasPrimaryRegion":false,"hasHorizontalOverflow":true\}/u);
});

test('設定画面ではセッション検索を非表示とし、設定検索だけの寸法を検証する', () => {
  const summary = structuredClone(guiSummary);
  const settingsSample = summary.layout.searchInputs.samples.find((sample) => sample.name === 'minimum-settings');
  settingsSample.searchInputs.session = { visible: false };
  assert.doesNotThrow(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(summary)}`));
  settingsSample.searchInputs.session = measuredSearchField(true, 32, 120, 318);
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(summary)}`),
    /shared search input geometry evidence for minimum-settings/u);
});

test('packaged GUI smoke summary names observed samples when a required view sample is absent', () => {
  const incomplete = structuredClone(guiSummary);
  incomplete.layout.samples = incomplete.layout.samples.filter((sample) => sample.name !== 'minimum-settings');
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`),
    /missing layout geometry evidence for minimum-settings; observed samples:/u);
});

test('packaged GUI smoke summary rejects dialog control evidence with no measured rectangle', () => {
  const incomplete = structuredClone(guiSummary);
  incomplete.zoomedOpenedDialogs.samples[0].controls[0].rect = null;
  assert.throws(() => summarizePackagedGuiSmokeOutput(`PASS: ${JSON.stringify(incomplete)}`), /high-zoom dialog evidence/u);
});
