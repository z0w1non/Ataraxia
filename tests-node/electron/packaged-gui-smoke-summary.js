const requiredLayoutSamples = ['minimum', 'minimum-settings', 'zoom-main', 'zoom-settings'];

function requireCondition(condition, message) {
  if (!condition) throw new Error(`Packaged GUI smoke is missing ${message}.`);
}

function summarizeDialogSample(sample) {
  return {
    dialogId: sample.dialogId,
    viewport: sample.viewport,
    focusedElementInDialog: sample.focusedElementInDialog,
    dialog: sample.dialog,
    interactiveControlCount: sample.interactiveControlCount,
    controls: sample.controls,
  };
}

function hasMeasuredDialogGeometry(samples) {
  return samples.every((sample) => Array.isArray(sample.viewport) && sample.viewport.length === 2
    && sample.viewport.every(Number.isFinite)
    && sample.focusedElementInDialog === true
    && [sample.dialog?.x, sample.dialog?.y, sample.dialog?.w, sample.dialog?.h].every(Number.isFinite)
    && typeof sample.dialog?.appearance?.backgroundColor === 'string'
    && typeof sample.dialog.appearance.color === 'string'
    && typeof sample.dialog.appearance.borderTopColor === 'string'
    && Number.isFinite(sample.dialog.appearance.borderTopWidth)
    && typeof sample.dialog.appearance.borderTopLeftRadius === 'string'
    && sample.dialog.appearance.boxSizing === 'border-box'
    && Array.isArray(sample.dialog.appearance.padding) && sample.dialog.appearance.padding.length === 4
    && sample.dialog.appearance.padding.every((value) => Number.isFinite(value) && value > 0)
    && typeof sample.dialog.appearance.backdropBackgroundColor === 'string'
    && Array.isArray(sample.controls) && sample.controls.every((control) =>
      [control.rect?.x, control.rect?.y, control.rect?.w, control.rect?.h].every(Number.isFinite)
      && Array.isArray(control.scrollAncestors)));
}

function coversExpectedIds(evidence) {
  const expected = evidence?.expectedIds;
  const observed = evidence?.samples?.map((sample) => sample.id);
  if (!Array.isArray(expected) || !Array.isArray(observed) || expected.some((id) => typeof id !== 'string')
    || observed.some((id) => typeof id !== 'string') || expected.length !== evidence.expectedCount
    || new Set(expected).size !== expected.length || new Set(observed).size !== observed.length) return false;
  const expectedSet = new Set(expected);
  return observed.length === expected.length && observed.every((id) => expectedSet.has(id));
}

export function summarizePackagedGuiSmokeOutput(output) {
  if (typeof output !== 'string') throw new TypeError('Packaged GUI smoke output must be text.');
  const line = output.split(/\r?\n/u).find((candidate) => candidate.startsWith('PASS: '));
  requireCondition(line, 'a machine-readable GUI result');
  let summary;
  try { summary = JSON.parse(line.slice('PASS: '.length)); }
  catch { throw new Error('Packaged GUI smoke is missing a valid machine-readable GUI result.'); }

  requireCondition(summary.result === 'pass' && Number.isInteger(summary.checks?.count)
    && summary.checks.failed?.length === 0, 'successful GUI interaction checks');
  requireCondition(summary.coldStartSavedModelVerified === true && summary.coldStartNoProjectsVerified === true
    && summary.coldStartWindowReadyVerified === true && summary.coldStartRelaunchVerified === true
    && summary.coldStartSplashVerified === true && summary.coldStartCloseGuardVerified === true,
    'saved model and empty project cold-start GUI checks');
  requireCondition(summary.configResetVerified === true, 'configuration reset, persistence and restart checks');
  requireCondition(summary.narrationPassed === true, 'narration start/stop or explicit unavailable state');
  const conversationImports = summary.conversationImports;
  requireCondition(['openWebUiJson', 'sillyTavernJsonl', 'ataraxiaJsonl', 'libreChatJson',
    'chatGptZip', 'chatGptZipCancelPreservedSessions'].every((name) => conversationImports?.[name] === true),
  'conversation import readback checks');
  const conversationContextVisibility = summary.conversationContextVisibility;
  requireCondition(['requestExcludedAndPersisted', 'requestRestoredAndPersisted',
    'reportExcludedAndPersisted', 'reportRestoredAndPersisted'].every((name) => conversationContextVisibility?.[name] === true),
  'all persisted conversation context visibility actions');
  requireCondition(summary.conversationQueryRegeneration === true,
    'latest-query conversation regeneration interaction and candidate readback');
  const characterCardJson = summary.knowledgeNotes?.characterCardJson;
  requireCondition(['previewShown', 'cancelPreserved', 'persisted'].every((name) => characterCardJson?.[name] === true),
    'JSON Character Card Lorebook GUI evidence');
  requireCondition(summary.relatedConversationSearch === true, 'read only related conversation search GUI readback');
  requireCondition(summary.relatedConversationSearchCancellation === true,
    'closing an active related conversation search aborts its embedding request');
  requireCondition(summary.promptComponentEditorVerified === true, 'project and session prompt component editing and validation');
  requireCondition(summary.refinementCatalogSaved === true, 'response refinement catalog management and selection');
  requireCondition(summary.sessionSummary === true, 'session summary edit, cancellation, local generation, save, and restore readback');
  requireCondition(summary.sessionHoverPreview === true, 'session hover preview request/response, right placement, cancel-on-leave, and no conversation mutation');
  requireCondition(summary.conversationQuoteInsertion === true,
    'conversation quote selection, composer insertion, preserved draft, and no conversation mutation');
  requireCondition(summary.conversationMarkdownRendering === true,
    'Chromium Markdown block rendering, SVG/MathML alternatives, inert HTML/links, and unchanged conversation storage');
  requireCondition(summary.startupFailureLogged === true && summary.startupFailureExitCode === 1
    && summary.startupFailureDefaultPathUsed === true && typeof summary.startupFailureLogPath === 'string',
    'isolated startup failure log path and nonzero process exit evidence');
  const dialogAccessibility = summary.accessibility?.dialogs;
  requireCondition(Number.isInteger(dialogAccessibility?.expectedCount) && dialogAccessibility.expectedCount > 0
    && dialogAccessibility.observedCount === dialogAccessibility.expectedCount
    && dialogAccessibility.samples?.length === dialogAccessibility.expectedCount
    && coversExpectedIds(dialogAccessibility)
    && dialogAccessibility.samples.every((sample) => typeof sample.id === 'string'
      && sample.dialogCount === 1 && sample.namedDialogCount === 1 && sample.unnamedDialogCount === 0
      && Number.isInteger(sample.interactiveCount) && sample.unnamedInteractiveCount === 0),
  'complete redacted dialog accessibility evidence');
  const confirmationAccessibility = summary.accessibility?.confirmations;
  requireCondition(Number.isInteger(confirmationAccessibility?.expectedCount) && confirmationAccessibility.expectedCount > 0
    && confirmationAccessibility.observedCount === confirmationAccessibility.expectedCount
    && confirmationAccessibility.samples?.length === confirmationAccessibility.expectedCount
    && coversExpectedIds(confirmationAccessibility)
    && confirmationAccessibility.samples.every((sample) => typeof sample.id === 'string'
      && sample.initialFocusIsCancel === true && sample.escapeCloses === true),
  'complete confirmation keyboard accessibility evidence');
  requireCondition(summary.englishLocale?.passed === true && summary.englishLocale.language === 'en'
    && summary.englishLocale.operationCoverage?.allVisibleEnabledControlsVerified === true
    && summary.englishLocale.operationCoverage?.unverifiedVisibleEnabledControlCount === 0
    && summary.englishLocale.sessionSearch?.noMatch === true
    && summary.englishLocale.sessionSearch?.busyWhilePending === true
    && summary.englishLocale.sessionSearch?.idleAfterCompletion === true
    && summary.englishLocale.sessionSearch?.clearSettled === true
    && summary.englishLocale.sessionClassification?.statusSaved === true
    && summary.englishLocale.sessionClassification?.prioritySaved === true
    && summary.englishLocale.sessionTags?.validationRejected === true
    && summary.englishLocale.sessionTags?.saved === true
    && summary.englishLocale.sessionTags?.validationKeptDialogOpen === true
    && summary.englishLocale.sessionSummary?.editOpened === true
    && summary.englishLocale.sessionSummary?.titleEnglish === true
    && summary.englishLocale.sessionSummary?.cancelled === true
    && summary.englishLocale.sessionSummary?.restoreNoPrevious === true
    && summary.englishLocale.sessionFlags?.pinned === true
    && summary.englishLocale.sessionFlags?.unpinned === true
    && summary.englishLocale.sessionFlags?.markedUnread === true
    && summary.englishLocale.sessionFlags?.markedRead === true
    && summary.englishLocale.sessionFlags?.archived === true
    && summary.englishLocale.sessionFlags?.restored === true
    && summary.englishLocale.mcpResourceBrowser?.opened === true
    && summary.englishLocale.mcpResourceBrowser?.dialogLabelsEnglish === true
    && summary.englishLocale.mcpResourceBrowser?.listed === true
    && summary.englishLocale.mcpResourceBrowser?.externalLabelPreserved === true
    && summary.englishLocale.mcpResourceBrowser?.uriLabelEnglish === true
    && summary.englishLocale.mcpResourceBrowser?.read === true
    && summary.englishLocale.mcpResourceBrowser?.previewReadOnly === true
    && summary.englishLocale.mcpResourceBrowser?.initialFocusCancel === true
    && summary.englishLocale.mcpResourceBrowser?.closeReturnedFocus === true
    && summary.englishLocale.mcpPromptBrowser?.opened === true
    && summary.englishLocale.mcpPromptBrowser?.dialogLabelsEnglish === true
    && summary.englishLocale.mcpPromptBrowser?.listed === true
    && summary.englishLocale.mcpPromptBrowser?.externalLabelPreserved === true
    && summary.englishLocale.mcpPromptBrowser?.schemaReadOnly === true
    && summary.englishLocale.mcpPromptBrowser?.read === true
    && summary.englishLocale.mcpPromptBrowser?.previewReadOnly === true
    && summary.englishLocale.mcpPromptBrowser?.initialFocusClose === true
    && summary.englishLocale.mcpPromptBrowser?.closeReturnedFocus === true
    && summary.englishLocale.connectionProfile?.added === true
    && summary.englishLocale.connectionProfile?.saved === true
    && summary.englishLocale.connectionProfile?.validationRejected === true
    && summary.englishLocale.connectionProfile?.persistedUnchanged === true
    && summary.englishLocale.agentProfileImport?.imported === true
    && summary.englishLocale.agentProfileImport?.duplicateRejected === true
    && summary.englishLocale.agentProfileImport?.duplicateKeptDialogOpen === true
    && summary.englishLocale.agentProfileImport?.duplicateRemovedWithoutChanges === true
    && ['labelsLocalized', 'selectionSaved', 'selectionPersisted', 'restoredThroughMenu', 'restored']
      .every((key) => summary.englishLocale.projectProfileMenu?.[key] === true)
    && ['menuShown', 'labelsLocalized', 'selectionSaved', 'selectionPersisted', 'restoredThroughMenu', 'restored']
      .every((key) => summary.englishLocale.sessionProfileMenu?.[key] === true),
  `English locale profile operations: ${JSON.stringify({ passed: summary.englishLocale?.passed,
    language: summary.englishLocale?.language, connectionProfile: summary.englishLocale?.connectionProfile,
    agentProfileImport: summary.englishLocale?.agentProfileImport,
    projectProfileMenu: summary.englishLocale?.projectProfileMenu,
    sessionProfileMenu: summary.englishLocale?.sessionProfileMenu })}`);
  const crossLocaleCoverage = summary.crossLocaleOperationCoverage;
  requireCondition(summary.operationCoverage?.unverifiedCurrentControlCount === 0
    && (crossLocaleCoverage?.unverifiedInteractiveStableControlCount
      ?? crossLocaleCoverage?.unoperatedInteractiveStableControlCount) === 0
    && (crossLocaleCoverage?.unverifiedUnkeyedControlCount
      ?? crossLocaleCoverage?.unoperatedUnkeyedControlCount) === 0
    && crossLocaleCoverage?.ambiguousStableKeyCount === 0,
  'complete source and cross-locale interactive operation coverage');
  requireCondition(summary.layout?.valid === true && Array.isArray(summary.layout.samples), 'valid layout geometry evidence');
  const layoutSamples = summary.layout.samples;
  for (const name of requiredLayoutSamples) {
    const sample = layoutSamples.find((item) => item.name === name);
    if (!sample) requireCondition(false, `layout geometry evidence for ${name}; observed samples: ${layoutSamples.map((item) => item.name).join(', ')}`);
    const settingsView = name.includes('settings');
    const hasPrimaryRegion = settingsView ? sample?.regions?.settingsPanel : sample?.regions?.primaryView;
    const hasViewport = Array.isArray(sample?.viewport) && sample.viewport.every(Number.isFinite);
    const hasProjectSidebar = Array.isArray(sample?.regions?.projectSidebar);
    const sidebarRequirementMet = settingsView ? !hasProjectSidebar : hasProjectSidebar;
    const hasRequiredRegion = Array.isArray(hasPrimaryRegion);
    const hasHorizontalOverflow = Number.isFinite(sample?.document?.horizontalOverflow);
    requireCondition(hasViewport
      && sidebarRequirementMet && hasRequiredRegion && hasHorizontalOverflow,
    `layout geometry evidence for ${name}; observed state: ${JSON.stringify({ hasViewport, hasProjectSidebar, sidebarRequirementMet,
      hasPrimaryRegion: hasRequiredRegion, hasHorizontalOverflow })}`);
  }
  const searchInputLayout = summary.layout.searchInputs;
  requireCondition(searchInputLayout?.valid === true && Array.isArray(searchInputLayout.samples),
    'valid shared search input geometry evidence');
  const searchInputSamples = searchInputLayout.samples;
  for (const name of requiredLayoutSamples) {
    const sample = searchInputSamples.find((item) => item.name === name);
    const expectedViewport = layoutSamples.find((item) => item.name === name)?.viewport;
    const measuredViewport = sample?.viewport;
    const settingsView = name.endsWith('-settings');
    requireCondition(sample && Array.isArray(expectedViewport) && expectedViewport.length === 2
      && Number.isFinite(measuredViewport?.width) && Math.abs(measuredViewport.width - expectedViewport[0]) <= 1
      && Number.isFinite(measuredViewport?.height) && Math.abs(measuredViewport.height - expectedViewport[1]) <= 1
      && Number.isFinite(measuredViewport?.deviceScaleFactor) && measuredViewport.deviceScaleFactor > 0
      && sample.searchInputs?.session?.visible === !settingsView
      && sample.searchInputs?.settings?.visible === settingsView,
    `shared search input geometry evidence for ${name}`);
    for (const fieldName of settingsView ? ['settings'] : ['session']) {
      const field = sample.searchInputs[fieldName];
      requireCondition(field.display === 'grid' && field.gridTrackCount === 2
        && field.iconHiddenFromAccessibility === true
        && [field.rect?.w, field.rect?.h, field.icon?.x, field.icon?.y, field.icon?.w, field.icon?.h,
          field.input?.x, field.input?.y, field.input?.w, field.input?.h].every(Number.isFinite)
        && field.rect.w > 0 && field.input.w > 0 && field.input.h >= 44 - 0.5
        && field.icon.x + field.icon.w <= field.input.x + 1,
      `two-column search field geometry for ${name}/${fieldName}`);
    }
  }
  const maximumTextSample = layoutSamples.find((item) => item.name === 'zoom-main-max-conversation-text');
  requireCondition(maximumTextSample?.conversationFontScalePercent === 140 && maximumTextSample.zoomFactor === 2
    && Math.abs(maximumTextSample.conversationFontSizePx - 19.6) <= 0.05
    && Array.isArray(maximumTextSample.viewport) && maximumTextSample.viewport.length === 2
    && maximumTextSample.viewport[0] > 0 && maximumTextSample.viewport[0] <= 512
    && maximumTextSample.viewport[1] > 0 && maximumTextSample.viewport[1] <= 360,
    'the 200 percent layout combined with maximum conversation text scale');
  const conversationTextProbe = maximumTextSample.conversationTextProbe;
  requireCondition(Number.isFinite(conversationTextProbe?.textLength) && conversationTextProbe.textLength >= 256
    && Math.abs(conversationTextProbe.fontSizePx - 19.6) <= 0.05
    && Number.isFinite(conversationTextProbe.containerWidth) && conversationTextProbe.containerWidth > 0
    && Number.isFinite(conversationTextProbe.clientWidth) && conversationTextProbe.clientWidth > 0
    && Number.isFinite(conversationTextProbe.scrollWidth)
    && conversationTextProbe.scrollWidth <= conversationTextProbe.clientWidth + 1
    && Number.isFinite(conversationTextProbe.visualLineCount) && conversationTextProbe.visualLineCount >= 2,
  'conversation text wrapping geometry');

  const normalDialogs = summary.openedDialogs;
  requireCondition(normalDialogs?.valid === true && Number.isInteger(normalDialogs.expectedDialogCount)
    && normalDialogs.expectedDialogCount > 0
    && normalDialogs.distinctDialogCount >= normalDialogs.expectedDialogCount
    && Array.isArray(normalDialogs.samples) && hasMeasuredDialogGeometry(normalDialogs.samples),
  `complete normal dialog geometry evidence; observed: ${JSON.stringify({ valid: normalDialogs?.valid,
    expectedDialogCount: normalDialogs?.expectedDialogCount, distinctDialogCount: normalDialogs?.distinctDialogCount,
    failures: normalDialogs?.failures?.slice(0, 12), incompleteSamples: normalDialogs?.samples
      ?.filter((sample) => ![sample.dialog?.x, sample.dialog?.y, sample.dialog?.w, sample.dialog?.h].every(Number.isFinite)
        || !sample.dialog?.appearance || !Array.isArray(sample.controls))
      .map((sample) => ({ dialogId: sample.dialogId, sampledOpen: sample.sampledOpen,
        rootLayered: sample.rootLayered, hasAppearance: Boolean(sample.dialog?.appearance),
        hasControls: Array.isArray(sample.controls), dialog: sample.dialog })) })}`);
  const zoomedDialogs = summary.zoomedOpenedDialogs;
  requireCondition(zoomedDialogs?.valid === true && Array.isArray(zoomedDialogs.viewport)
    && zoomedDialogs.viewport.length === 2 && zoomedDialogs.viewport.every(Number.isFinite)
    && Number.isInteger(zoomedDialogs.expectedDialogCount) && zoomedDialogs.expectedDialogCount > 0
    && zoomedDialogs.distinctDialogCount >= zoomedDialogs.expectedDialogCount
    && Array.isArray(zoomedDialogs.samples) && hasMeasuredDialogGeometry(zoomedDialogs.samples)
    && zoomedDialogs.unobservedDialogIds?.length === 0,
  'complete high-zoom dialog evidence');

  return {
    checkCount: summary.checks.count,
    conversationImports,
    conversationContextVisibility,
    conversationQueryRegeneration: summary.conversationQueryRegeneration,
    knowledgeNotes: { characterCardJson },
    conversationMarkdownRendering: summary.conversationMarkdownRendering,
    operationCoverage: {
      sourceUnverified: summary.operationCoverage.unverifiedCurrentControlCount,
      crossLocaleUnoperatedInteractive: crossLocaleCoverage.unoperatedInteractiveStableControlCount,
      crossLocaleUnkeyed: crossLocaleCoverage.unoperatedUnkeyedControlCount,
      crossLocaleAmbiguous: crossLocaleCoverage.ambiguousStableKeyCount,
      crossLocaleUnverifiedInteractive: crossLocaleCoverage.unverifiedInteractiveStableControlCount
        ?? crossLocaleCoverage.unoperatedInteractiveStableControlCount,
      crossLocaleInspectedStable: crossLocaleCoverage.verifiedByInspectionStableControlCount ?? 0,
      crossLocaleInspectedUnkeyed: crossLocaleCoverage.verifiedByInspectionUnkeyedControlCount ?? 0,
      crossLocaleStateOnlyStable: crossLocaleCoverage.stateOnlyStableControlCount ?? 0,
      crossLocaleStateOnlyUnkeyed: crossLocaleCoverage.stateOnlyUnkeyedControlCount ?? 0,
      crossLocaleStateOnlyStableKeys: crossLocaleCoverage.stateOnlyStableKeys ?? [],
      ...(crossLocaleCoverage.singleLocaleOperationEvidence
        ? { crossLocaleSingleLocaleOperationEvidence: crossLocaleCoverage.singleLocaleOperationEvidence } : {}),
      ...(crossLocaleCoverage.stateOnlyUnkeyedEvidence
        ? { crossLocaleStateOnlyUnkeyedEvidence: crossLocaleCoverage.stateOnlyUnkeyedEvidence } : {}),
    },
    startupFailureLogged: summary.startupFailureLogged,
    startupFailureExitCode: summary.startupFailureExitCode,
    startupFailureDefaultPathUsed: summary.startupFailureDefaultPathUsed,
    startupFailureLogPath: summary.startupFailureLogPath,
    accessibility: {
      dialogs: dialogAccessibility,
      confirmations: confirmationAccessibility,
    },
    englishLocale: summary.englishLocale,
    searchInputs: searchInputSamples.map((sample) => ({ name: sample.name, viewport: sample.viewport,
      searchInputs: sample.searchInputs })),
    layoutSamples: layoutSamples.map((sample) => ({
      name: sample.name,
      viewport: sample.viewport,
      zoomFactor: sample.zoomFactor,
      layoutMode: sample.layoutMode,
      conversationFontScalePercent: sample.conversationFontScalePercent,
      conversationFontSizePx: sample.conversationFontSizePx,
      conversationTextProbe: sample.conversationTextProbe,
      workspaceColumns: sample.gridTracks?.workspace?.columns,
      projectSidebar: sample.regions?.projectSidebar,
      primaryView: sample.regions?.primaryView,
      settingsPanel: sample.regions?.settingsPanel,
      horizontalOverflow: sample.document?.horizontalOverflow,
    })),
    openedDialogs: {
      expected: normalDialogs.expectedDialogCount,
      distinct: normalDialogs.distinctDialogCount,
      observations: normalDialogs.observedOpenCount,
      samples: normalDialogs.samples.map(summarizeDialogSample),
    },
    zoomedDialogs: {
      viewport: zoomedDialogs.viewport,
      expected: zoomedDialogs.expectedDialogCount,
      distinct: zoomedDialogs.distinctDialogCount,
      observations: zoomedDialogs.observedOpenCount,
      samples: zoomedDialogs.samples.map(summarizeDialogSample),
    },
  };
}
// 詳細な操作証拠は検証に使用し、成功時の標準出力には件数を載せる。
export function summarizePackagedOperationCoverageForConsole(coverage) {
  const { crossLocaleSingleLocaleOperationEvidence = [], crossLocaleStateOnlyUnkeyedEvidence = [],
    ...counts } = coverage;
  return { ...counts, crossLocaleSingleLocaleOperationEvidenceCount: crossLocaleSingleLocaleOperationEvidence.length,
    crossLocaleStateOnlyUnkeyedEvidenceCount: crossLocaleStateOnlyUnkeyedEvidence.length };
}
