import { isNarrationSmokeAccepted } from '../../src/electron/gui-smoke-conversation-checks.js';
import { assessSharedHoverLayouts } from '../../src/electron/gui-smoke-shared-hover.js';

function measurement(value) {
  if (!value) return null;
  const round = (number) => Number.isFinite(number) ? Math.round(number * 10) / 10 : undefined;
  return {
    x: round(value.left),
    y: round(value.top),
    w: round(value.width ?? (Number.isFinite(value.left) && Number.isFinite(value.right) ? value.right - value.left : undefined)),
    h: round(value.height ?? (Number.isFinite(value.top) && Number.isFinite(value.bottom) ? value.bottom - value.top : undefined)),
    ...(value.visible === undefined ? {} : { visible: value.visible }),
    ...(value.inViewportVertically === undefined ? {} : { inViewport: value.inViewportVertically }),
  };
}

function hasControlOperation(control) {
  return Array.isArray(control?.events) && control.events.some((event) => ['click', 'input', 'change'].includes(event));
}

function passesBooleanDetails(details) {
  if (!details || typeof details !== 'object' || Array.isArray(details)) return false;
  const { diagnostics, ...checks } = details;
  if (Object.keys(checks).length === 0 || Object.values(checks).some((value) => value !== true)) return false;
  if (diagnostics === undefined) return true;
  return diagnostics && Number.isSafeInteger(diagnostics.previewQueryCount) && diagnostics.previewQueryCount > 0
    && diagnostics.expectedResponseExists === true && diagnostics.expectedResponseInLatestTwoQueries === true;
}

function summarizeOperationPath(path) {
  return (Array.isArray(path) ? path : []).slice(0, 8).map((node) => ({
    tag: typeof node?.tag === 'string' ? node.tag : null,
    id: typeof node?.id === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,79}$/u.test(node.id) ? node.id : null,
    role: typeof node?.role === 'string' ? node.role.slice(0, 48) : null,
    action: typeof node?.action === 'string' ? node.action.slice(0, 64) : null,
    classes: (Array.isArray(node?.classes) ? node.classes : []).filter((value) => typeof value === 'string').slice(0, 16),
    dataAttributes: (Array.isArray(node?.dataAttributes) ? node.dataAttributes : [])
      .filter((value) => typeof value === 'string' && /^data-[A-Za-z0-9_-]{1,64}$/u.test(value)).slice(0, 24),
  }));
}

function summarizeCrossLocaleOperationCoverage(mainCoverage, englishCoverage) {
  const stableControls = new Map();
  const unkeyedControls = [];
  for (const [locale, coverage] of [['main', mainCoverage], ['english', englishCoverage]]) {
    for (const control of coverage?.controls ?? []) {
      const operated = hasControlOperation(control);
      const verifiedByInspection = Array.isArray(control.inspections) && control.inspections.length > 0;
      const stateOnly = verifiedByInspection && control.inspections.every((entry) =>
        ['gui-smoke-disabled', 'gui-smoke-hidden-attribute', 'gui-smoke-closed-dialog',
          'gui-smoke-collapsed-disclosure', 'gui-smoke-css-hidden'].includes(entry));
      if (typeof control.stableKey !== 'string' || !control.stableKey) {
        const operationPath = summarizeOperationPath(control.operationPath);
        unkeyedControls.push({ locale, operated, verifiedByInspection, stateOnly, tag: control.tag ?? null, operationState: control.operationState ?? 'unknown',
          operationContext: control.operationContext ?? null, role: operationPath[0]?.role ?? null,
          action: operationPath[0]?.action ?? null, classes: operationPath[0]?.classes ?? [],
          dataAttributes: operationPath[0]?.dataAttributes ?? [], ancestors: operationPath,
          disabled: control.disabled === true, readOnly: control.readOnly === true, visible: control.visible === true });
        continue;
      }
      let record = stableControls.get(control.stableKey);
      if (!record) {
        record = { main: [], english: [] };
        stableControls.set(control.stableKey, record);
      }
      record[locale].push({ operated, verifiedByInspection, stateOnly, readOnly: control.readOnly === true,
        tag: control.tag ?? null, operationState: control.operationState ?? 'unknown' });
    }
  }
  const records = [];
  const ambiguousStableKeys = [];
  for (const [key, record] of stableControls) {
    if (record.main.length > 1 || record.english.length > 1) {
      ambiguousStableKeys.push(key);
      for (const [locale, observations] of [['main', record.main], ['english', record.english]]) {
        for (const observation of observations) unkeyedControls.push({ locale, ...observation, operationContext: null,
          role: null, action: null, classes: [], dataAttributes: [], ancestors: [], disabled: false,
          visible: observation.operationState === 'visible', ambiguousKey: key });
      }
      continue;
    }
    records.push([key, { main: record.main[0] ?? null, english: record.english[0] ?? null }]);
  }
  const operatedInEitherLocale = (record) => record.main?.operated === true || record.english?.operated === true;
  const verifiedInEitherLocale = (record) => operatedInEitherLocale(record)
    || record.main?.verifiedByInspection === true || record.english?.verifiedByInspection === true;
  const displayOnlyStableKeys = records.filter(([, record]) => {
    const observations = [record.main, record.english].filter((observation) => observation !== null);
    return observations.length > 0 && observations.every((observation) => observation.readOnly);
  }).map(([key]) => key);
  const displayOnlyStableKeySet = new Set(displayOnlyStableKeys);
  const unoperatedStableKeys = records.filter(([, record]) => !operatedInEitherLocale(record))
    .map(([key]) => key).sort();
  const unoperatedDisplayOnlyStableKeys = unoperatedStableKeys.filter((key) => displayOnlyStableKeySet.has(key));
  const unoperatedInteractiveStableKeys = unoperatedStableKeys.filter((key) => !displayOnlyStableKeySet.has(key));
  const unverifiedStableKeys = records.filter(([, record]) => !verifiedInEitherLocale(record))
    .map(([key]) => key).sort();
  const unverifiedInteractiveStableKeys = unverifiedStableKeys.filter((key) => !displayOnlyStableKeySet.has(key));
  const unverifiedUnkeyedControls = unkeyedControls.filter((control) => !control.operated && !control.verifiedByInspection);
  const stateOnlyStableKeys = records.filter(([, record]) => !operatedInEitherLocale(record)
    && verifiedInEitherLocale(record) && [record.main, record.english].filter(Boolean)
      .every((entry) => !entry.verifiedByInspection || entry.stateOnly)).map(([key]) => key).sort();
  const stateOnlyUnkeyedCount = unkeyedControls.filter((entry) => !entry.operated && entry.stateOnly).length;
  const singleLocaleOperationEvidence = records.filter(([, record]) => record.main && record.english
    && record.main.operated !== record.english.operated).map(([key, record]) => ({ key,
    operatedLocale: record.main.operated ? 'main' : 'english',
    otherState: (record.main.operated ? record.english : record.main).operationState,
    otherInspected: (record.main.operated ? record.english : record.main).verifiedByInspection,
  })).sort((a, b) => a.key.localeCompare(b.key));
  const operationState = (observation) => !observation ? 'missing' : observation.operated ? 'operated'
    : observation.stateOnly ? 'state_only' : observation.verifiedByInspection ? 'inspected' : 'unverified';
  const interactiveRecords = records.filter(([key]) => !displayOnlyStableKeySet.has(key));
  const localeOperationGaps = interactiveRecords.map(([key, record]) => ({ key,
    main: operationState(record.main), english: operationState(record.english) }))
    .filter((entry) => entry.main !== 'operated' || entry.english !== 'operated')
    .sort((a, b) => a.key.localeCompare(b.key));
  return {
    stableControlCount: records.length,
    operatedStableControlCount: records.length - unoperatedStableKeys.length,
    unoperatedStableControlCount: unoperatedStableKeys.length,
    unoperatedStableKeys,
    controlsOperatedInOnlyOneLocale: singleLocaleOperationEvidence.length,
    localeOperationParityCount: interactiveRecords.length - localeOperationGaps.length,
    localeOperationGaps,
    ...(singleLocaleOperationEvidence.length ? { singleLocaleOperationEvidence } : {}),
    displayOnlyStableControlCount: displayOnlyStableKeys.length,
    unoperatedDisplayOnlyStableKeys,
    unoperatedInteractiveStableControlCount: unoperatedInteractiveStableKeys.length,
    unoperatedInteractiveStableKeys,
    ...(stateOnlyStableKeys.length ? { stateOnlyStableControlCount: stateOnlyStableKeys.length, stateOnlyStableKeys } : {}),
    ...(stateOnlyUnkeyedCount ? { stateOnlyUnkeyedControlCount: stateOnlyUnkeyedCount,
      stateOnlyUnkeyedEvidence: unkeyedControls.filter((entry) => !entry.operated && entry.stateOnly)
        .map(({ operated, verifiedByInspection, stateOnly, ...entry }) => entry) } : {}),
    ...(records.some(([, record]) => record.main?.verifiedByInspection || record.english?.verifiedByInspection)
      ? { verifiedByInspectionStableControlCount: records.filter(([, record]) => !operatedInEitherLocale(record)
        && verifiedInEitherLocale(record)).length,
      unverifiedStableControlCount: unverifiedStableKeys.length,
      unverifiedStableKeys,
      unverifiedInteractiveStableControlCount: unverifiedInteractiveStableKeys.length,
      unverifiedInteractiveStableKeys } : {}),
    ambiguousStableKeyCount: ambiguousStableKeys.length,
    ambiguousStableKeys: ambiguousStableKeys.sort(),
    unkeyedControlCount: unkeyedControls.length,
    operatedUnkeyedControlCount: unkeyedControls.filter((control) => control.operated).length,
    unoperatedUnkeyedControlCount: unkeyedControls.filter((control) => !control.operated).length,
    unoperatedUnkeyedControlEvidence: unkeyedControls.filter((control) => !control.operated)
      .map(({ operated, verifiedByInspection, stateOnly, ...control }) => verifiedByInspection ? { ...control, verifiedByInspection } : control),
    ...(unkeyedControls.some((control) => control.verifiedByInspection)
      ? { verifiedByInspectionUnkeyedControlCount: unkeyedControls.filter((control) => !control.operated && control.verifiedByInspection).length,
      unverifiedUnkeyedControlCount: unverifiedUnkeyedControls.length,
      unverifiedUnkeyedControlEvidence: unverifiedUnkeyedControls.map(({ operated, verifiedByInspection, stateOnly, ...control }) => control) } : {}),
  };
}

function summarizeLayoutSample(sample) {
  const rawElements = sample.elements ?? {};
  const row = rawElements.sessionRow;
  const names = sample.name.includes('settings')
    ? ['projectSidebar', 'settingsPanel', 'settingsSearch', 'displaySettings', 'modelSettings', 'modelParameterEditor']
    : ['main', 'projectSidebar', 'projectList', 'primaryView', 'conversationPanel', 'conversationEntries', 'composerTools', 'composer', 'submit'];
  const regions = Object.fromEntries(names.filter((name) => rawElements[name]?.visible)
    .map((name) => [name, [rawElements[name].left, rawElements[name].top, rawElements[name].width, rawElements[name].height]
      .map((number) => Number.isFinite(number) ? Math.round(number * 10) / 10 : null)]));
  const projectListScroll = rawElements.projectList?.scrollContainers?.map((item) => ({
    ancestor: item.id, client: item.clientHeight, content: item.scrollHeight, top: item.scrollTop,
  })) ?? [];
  return {
    name: sample.name,
    window: [sample.window?.width, sample.window?.height],
    viewport: [sample.viewport?.width, sample.viewport?.height],
    zoomFactor: sample.zoomFactor ?? null,
    deviceScaleFactor: sample.viewport?.deviceScaleFactor,
    conversationFontScalePercent: sample.conversationFontScalePercent ?? null,
    conversationFontSizePx: sample.conversationFontSizePx ?? null,
    conversationTextProbe: sample.conversationTextProbe ?? null,
    layoutMode: sample.layoutMode,
    gridTracks: sample.layoutRules ? {
      workspace: { display: sample.layoutRules.workspace?.display, columns: sample.layoutRules.workspace?.gridTemplateColumns },
      composer: { display: sample.layoutRules.composer?.display, columns: sample.layoutRules.composer?.gridTemplateColumns },
    } : null,
    interactionTargets: sample.interactionTargets ?? null,
    document: sample.document ? {
      client: sample.document.clientWidth,
      content: sample.document.scrollWidth,
      horizontalOverflow: Math.max(0, sample.document.scrollWidth - sample.document.clientWidth),
      height: sample.document.scrollHeight,
    } : null,
    regions,
    projectListScroll,
    sessionRow: row ? {
      ...measurement(row),
      actionsOpen: row.actionsOpen,
      controlCount: row.interactive?.length ?? 0,
      openDisclosureCount: row.interactive?.reduce((count, control) =>
        count + (control.nestedDisclosures?.filter((item) => item.open).length ?? 0), 0) ?? 0,
    } : null,
  };
}

function summarizeDialogSample(sample) {
  const dialog = sample.dialog;
  const control = (value) => value ? { ...measurement(value), reachable: value.reachable } : null;
  return {
    name: sample.name,
    zoomFactor: sample.zoomFactor ?? 1,
    cancelFocusedInitially: sample.cancelFocusedInitially ?? null,
    cancelledWithEscape: sample.cancelledWithEscape ?? null,
    focusReturned: sample.focusReturned ?? null,
    draftRestored: sample.draftRestored ?? null,
    viewport: [sample.viewport?.width, sample.viewport?.height],
    dialog: dialog ? {
      ...measurement(dialog),
      scroll: dialog.scroll ? {
        client: dialog.scroll.clientHeight,
        content: dialog.scroll.scrollHeight,
        top: dialog.scroll.scrollTop,
      } : null,
    } : null,
    cancel: control(sample.cancel),
    confirm: control(sample.confirm),
    close: control(sample.close),
  };
}

function summarizeOpenedDialogSample(sample) {
  const rect = sample.dialog?.rect;
  const controls = sample.controls ?? [];
  return {
    dialogId: sample.dialogId,
    sampledOpen: sample.sampledOpen === true,
    focusedElementInDialog: sample.focusedElementInDialog === true,
    viewport: [sample.viewport?.width, sample.viewport?.height],
    dialog: rect ? { ...measurement(rect), appearance: sample.dialog.appearance ?? null, scroll: sample.dialog.scroll ? {
      client: [sample.dialog.scroll.clientWidth, sample.dialog.scroll.clientHeight],
      content: [sample.dialog.scroll.scrollWidth, sample.dialog.scroll.scrollHeight],
      top: sample.dialog.scroll.scrollTop,
    } : null } : null,
    interactiveControlCount: controls.length,
    buttonCount: controls.filter((control) => control.tag === 'button').length,
    undersizedButtonCount: controls.filter((control) => control.tag === 'button'
      && (control.rect?.width < 44 - 0.5 || control.rect?.height < 44 - 0.5)).length,
    controls: controls.map((control) => ({
      id: control.id ?? null,
      controlIndex: control.controlIndex ?? null,
      containsControlIndexes: control.containsControlIndexes ?? [],
      tag: control.tag,
      type: control.type,
      disabled: control.disabled,
      rect: measurement(control.rect),
      scrollAncestors: (control.scrollAncestors ?? []).map((ancestor) => ({
        rect: measurement(ancestor.rect),
        overflowX: ancestor.overflowX,
        clientLeft: ancestor.clientLeft,
        clientWidth: ancestor.clientWidth,
        scrollWidth: ancestor.scrollWidth,
        scrollLeft: ancestor.scrollLeft,
        overflowY: ancestor.overflowY,
        clientTop: ancestor.clientTop,
        clientHeight: ancestor.clientHeight,
        scrollHeight: ancestor.scrollHeight,
        scrollTop: ancestor.scrollTop,
      })),
    })),
  };
}

function summarizeZoom(value, sessionRowEvaluation) {
  if (!value) return null;
  const list = value.projectList;
  const sessionRow = value.sessionRow;
  const round = (number) => Number.isFinite(number) ? Math.round(number * 10) / 10 : null;
  return {
    viewport: [value.viewport?.width, value.viewport?.height],
    layoutMode: value.layoutMode,
    sidebar: value.sidebar ? {
      ...measurement(value.sidebar),
      scroll: {
        client: value.sidebar.clientHeight,
        content: value.sidebar.scrollHeight,
        top: value.sidebar.scrollTop,
        overflowY: value.sidebar.overflowY,
      },
    } : null,
    projectList: list ? {
      ...measurement(list),
      client: list.clientWidth,
      content: list.scrollWidth,
      horizontalOverflow: Math.max(0, list.scrollWidth - list.clientWidth),
    } : null,
    projectRow: measurement(value.projectRow),
    exportMenu: measurement(value.exportMenu),
    sessionRow: sessionRow ? {
      ...measurement(sessionRow),
      controlCount: sessionRow.controls?.length ?? 0,
      controls: (sessionRow.controls ?? []).map((control) => [control.left, control.top, control.width, control.height].map(round)),
      scrollPath: sessionRow.scrollPath ? {
        scrollport: measurement(sessionRow.scrollPath.scrollport),
        scrollTop: round(sessionRow.scrollPath.scrollTop),
        maxScrollTop: round(sessionRow.scrollPath.maxScrollTop),
        reachableOperations: (sessionRow.reachability ?? []).map((item) => ({ index: item.controlIndex,
          scrollTop: round(item.scrollTop), rect: measurement(item.control) })),
      } : null,
      audit: { valid: sessionRowEvaluation?.valid ?? false, failures: sessionRowEvaluation?.failures ?? [] },
    } : null,
    primary: measurement(value.primary),
    request: measurement(value.request),
    submit: measurement(value.submit),
    composerControlsOverlap: value.composerControlsOverlap,
    document: value.document ? {
      client: value.document.clientWidth,
      content: value.document.scrollWidth,
      horizontalOverflow: Math.max(0, value.document.scrollWidth - value.document.clientWidth),
      height: value.document.scrollHeight,
    } : null,
  };
}

function summarizeRecentSessionNavigation(value) {
  if (!value) return null;
  return {
    valid: value.valid,
    count: value.count,
    disclosure: measurement(value.disclosure),
    summary: measurement(value.summary),
    summaryAtClick: measurement(value.summaryAtClick),
    summaryReachable: value.summaryReachable,
    summaryScrollTop: value.summaryScrollTop,
    list: measurement(value.list),
    scrollport: measurement(value.scrollport),
    scroll: { top: value.scrollTop, initialTop: value.initialScrollTop, maxTop: value.maxScrollTop },
    selectedButton: measurement(value.selectedButton),
    selectedButtonReachable: value.selectedButtonReachable,
    horizontalContainment: value.horizontalContainment,
    selectedSessionId: value.selectedSessionId,
    selectedProjectName: value.selectedProjectName,
    activeSessionMatches: value.activeSessionMatches,
  };
}

function summarizeProjectProfile(value) {
  if (!value) return null;
  return {
    valid: value.valid,
    details: measurement(value.details),
    controls: (value.placements ?? []).map((item) => ({
      name: item.name,
      rect: measurement(item.rect),
      scrollport: measurement(item.scrollport),
      scrollTop: item.scrollTop,
      maxScrollTop: item.maxScrollTop,
      reachable: item.reachable,
    })),
    containsControls: value.containsControls,
    controlsDoNotOverlap: value.controlsDoNotOverlap,
    scrollport: value.scrollport ? {
      clientWidth: value.scrollport.clientWidth,
      clientHeight: value.scrollport.clientHeight,
      scrollHeight: value.scrollport.scrollHeight,
      restoredScrollTop: value.scrollport.restoredScrollTop,
    } : null,
  };
}

function summarizeSettingsSearchPlacements(value) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => ({ name: item.name, rect: measurement(item.rect), viewport: measurement(item.viewport),
    scrollTop: item.scrollTop, maxScrollTop: item.maxScrollTop, reachable: item.reachable }));
}

function summarizeSettingsDetailTarget(value) {
  if (!value || typeof value !== 'object') return null;
  return { id: value.id, reachable: value.reachable, scrollTop: value.scrollTop,
    rect: measurement(value.rect), viewport: value.viewport ? { width: value.viewport.width, height: value.viewport.height } : null };
}

function summarizeSettingsDetailLayout(value) {
  if (!value || typeof value !== 'object') return { valid: false, viewRestored: false, scrollRestored: false, sections: [] };
  return { valid: value.valid === true, viewRestored: value.viewRestored === true, scrollRestored: value.scrollRestored === true,
    samples: Array.isArray(value.samples) ? value.samples.map((sample) => ({ name: sample.name,
      viewport: sample.viewport, valid: sample.valid === true, viewRestored: sample.viewRestored === true,
      scrollRestored: sample.scrollRestored === true,
      sections: Array.isArray(sample.sections) ? sample.sections.map((section) => ({ id: section.id,
        targetCount: section.targetCount, reachableCount: section.reachableCount,
        unreachableTargets: section.unreachableTargets ?? [],
        firstTarget: summarizeSettingsDetailTarget(section.placements?.[0]),
        lastTarget: summarizeSettingsDetailTarget(section.placements?.at(-1)) })) : [] })) : [] };
}

export function createGuiSmokeSummary(result) {
  if (!result || typeof result !== 'object') throw new TypeError('GUI smoke result is required.');
  const localeExpected = result.englishLocaleSmoke?.localeExpected ?? {};
  const localeMatches = (value, key) => typeof localeExpected[key] === 'string' && value === localeExpected[key];
  const localeFlagMatches = (value, index) => typeof localeExpected.sessionFlagStatuses?.[index] === 'string'
    && value === localeExpected.sessionFlagStatuses[index];
  const narrationFields = new Set(['narrationVoiceAvailable', 'narrationUnavailableShown', 'narrationStarted', 'narrationStopped']);
  const checks = Object.entries(result).filter(([name, value]) => typeof value === 'boolean' && !narrationFields.has(name));
  const narrationEvidencePresent = ['narrationActionsRendered', 'narrationVoiceCount', 'narrationVoiceAvailable',
    'narrationUnavailableShown', 'narrationStarted', 'narrationStopped'].some((name) => Object.hasOwn(result, name));
  const narrationPassed = narrationEvidencePresent ? isNarrationSmokeAccepted({
    narrationButtonRendered: result.narrationActionsRendered,
    narrationVoiceCount: result.narrationVoiceCount,
    narrationUnavailableShown: result.narrationUnavailableShown,
    narrationStarted: result.narrationStarted,
    narrationStopped: result.narrationStopped,
  }) : null;
  if (narrationEvidencePresent) checks.push(['narrationPassed', narrationPassed]);
  const sessionSnapshotCleanup = result.sessionSnapshotManagement?.sessionSnapshotCleanup ?? result.sessionSnapshotCleanup;
  const sessionSnapshotManagement = result.sessionSnapshotManagement;
  return {
    result: result.result,
    runtime: {
      platform: result.platform,
      electron: result.electronVersion,
      node: result.nodeVersion,
      chromium: result.chromiumVersion,
    },
    roleExecutionPort: result.roleExecutionPort,
    narrationPassed,
    workspaceArtifactPreviewReadback: result.workspaceArtifactPreviewReadback === true,
    relatedConversationSearch: result.relatedConversationSearchPassed === true,
    relatedConversationSearchCancellation: result.relatedConversationSearchCancellationPassed === true,
    promptComponentEditorVerified: result.promptComponentEditorVerified === true,
    refinementCatalogSaved: result.refinementCatalogSaved === true,
    sessionSummary: result.sessionSummaryPassed === true,
    sessionHoverPreview: result.sessionHoverPreviewPassed === true
      && passesBooleanDetails(result.sessionHoverPreviewDetails),
    projectSessionRowHover: result.projectSessionRowHoverPassed === true,
    sharedHoverLayouts: assessSharedHoverLayouts(result.sharedHoverLayouts),
    conversationQuoteInsertion: result.conversationQuotePassed === true
      && passesBooleanDetails(result.conversationQuoteDetails),
    conversationMarkdownRendering: result.conversationMarkdownRendering === true,
    messageTokenCount: {
      passed: result.messageTokenCountOperation === true,
      userMessage: result.messageTokenCountDetails?.userMessageTokenCount?.resultShown === true,
      roleResult: result.messageTokenCountDetails?.roleResultTokenCount?.resultShown === true,
      finalAnswer: result.messageTokenCountDetails?.finalAnswerTokenCount?.resultShown === true,
      conversationUnchanged: result.messageTokenCountDetails?.conversationUnchanged === true,
    },
    conversationImports: {
      openWebUiJson: result.conversationImported === true,
      sillyTavernJsonl: result.sillyTavernJsonlImportedAndReadBack === true,
      ataraxiaJsonl: result.ataraxiaJsonlImportedAndReadBack === true,
      libreChatJson: result.libreChatJsonImportedAndReadBack === true,
      chatGptZip: result.chatGptZipImported === true,
      chatGptZipCancelPreservedSessions: result.chatGptZipCancelPreservedSessions === true,
    },
    conversationContextVisibility: {
      requestExcludedAndPersisted: result.requestContextExcluded === true,
      requestRestoredAndPersisted: result.requestContextRestored === true,
      reportExcludedAndPersisted: result.reportContextExcluded === true,
      reportRestoredAndPersisted: result.reportContextRestored === true,
    },
    conversationQueryRegeneration: result.conversationQueryRegenerationOperation === true,
    knowledgeNotes: {
      characterCardJson: {
        previewShown: result.knowledgeCharacterCardJsonPreviewShown === true,
        cancelPreserved: result.knowledgeCharacterCardJsonCancelPreserved === true,
        persisted: result.knowledgeCharacterCardJsonPersisted === true,
      },
    },
    startupFailureLogged: result.startupFailureLogged === true,
    configResetVerified: result.configResetVerified === true,
    coldStartSavedModelVerified: result.coldStartSavedModelVerified === true,
    coldStartNoProjectsVerified: result.coldStartNoProjectsVerified === true,
    coldStartWindowReadyVerified: result.coldStartWindowReadyVerified === true,
    coldStartRelaunchVerified: result.coldStartRelaunchVerified === true,
    coldStartSplashVerified: result.coldStartSplashVerified === true,
    coldStartCloseGuardVerified: result.coldStartCloseGuardVerified === true,
    startupFailureExitCode: Number.isInteger(result.startupFailureExitCode) ? result.startupFailureExitCode : null,
    startupFailureDefaultPathUsed: result.startupFailureDefaultPathUsed === true,
    startupFailureLogPath: typeof result.startupFailureLogPath === 'string' ? result.startupFailureLogPath : null,
    sessionSnapshotManagement: sessionSnapshotManagement ? {
      createdAndRendered: sessionSnapshotManagement.createdAndRendered === true,
      restoreConfirmationShown: sessionSnapshotManagement.restoreConfirmationShown === true,
      restoreCancelPreservedConversation: sessionSnapshotManagement.restoreCancelPreservedConversation === true,
      restoreConfirmationReopened: sessionSnapshotManagement.restoreConfirmationReopened === true,
      restoreDialogClosed: sessionSnapshotManagement.restoreDialogClosed === true,
      restoreStatusMatches: sessionSnapshotManagement.restoreStatusMatches === true,
      restoreEntriesMatch: sessionSnapshotManagement.restoreEntriesMatch === true,
      restoredEntryCount: Number.isSafeInteger(sessionSnapshotManagement.restoredEntryCount)
        ? sessionSnapshotManagement.restoredEntryCount : null,
      restoredAndRendered: sessionSnapshotManagement.restoredAndRendered === true,
      deleteConfirmationShown: sessionSnapshotManagement.deleteConfirmationShown === true,
      deletedAndRendered: sessionSnapshotManagement.deletedAndRendered === true,
      orphanCleanupConfirmationShown: sessionSnapshotManagement.orphanCleanupConfirmationShown === true,
      orphanCleanupCancelPreserved: sessionSnapshotManagement.orphanCleanupCancelPreserved === true,
      orphanCleanupConfirmed: sessionSnapshotManagement.orphanCleanupConfirmed === true,
      orphanCleanupReadback: sessionSnapshotManagement.orphanCleanupReadback === true,
      orphanBlobFileAbsent: sessionSnapshotManagement.orphanBlobFileAbsent === true,
      dialogClosed: sessionSnapshotManagement.dialogClosed === true,
    } : null,
    sessionSnapshotCleanup: sessionSnapshotCleanup ? {
      disabledWithoutOrphans: sessionSnapshotCleanup.disabledWithoutOrphans === true,
      enabledWithOrphans: typeof sessionSnapshotCleanup.enabledWithOrphans === 'boolean'
        ? sessionSnapshotCleanup.enabledWithOrphans : null,
      orphanBlobCount: Number.isSafeInteger(sessionSnapshotCleanup.orphanBlobCount)
        ? sessionSnapshotCleanup.orphanBlobCount : null,
      disabledMatchesStorage: sessionSnapshotCleanup.disabledMatchesStorage === true,
      cancelPreserved: sessionSnapshotCleanup.cancelPreserved === true,
      confirmedRemoved: sessionSnapshotCleanup.confirmedRemoved === true,
      removedBlobCount: Number.isSafeInteger(sessionSnapshotCleanup.removedBlobCount)
        ? sessionSnapshotCleanup.removedBlobCount : null,
      removedBlobBytes: Number.isSafeInteger(sessionSnapshotCleanup.removedBlobBytes)
        ? sessionSnapshotCleanup.removedBlobBytes : null,
      postCleanupOrphanCount: Number.isSafeInteger(sessionSnapshotCleanup.postCleanupOrphanCount)
        ? sessionSnapshotCleanup.postCleanupOrphanCount : null,
    } : null,
    operationCoverage: result.operationCoverage ? {
      controlCount: result.operationCoverage.controlCount ?? 0,
      historicalElementReferenceCount: result.operationCoverage.historicalElementReferenceCount ?? result.operationCoverage.controlCount ?? 0,
      detachedControlCount: result.operationCoverage.detachedControlCount ?? 0,
      unverifiedCurrentControlCount: result.operationCoverage.unverifiedCurrentControlCount
        ?? (result.operationCoverage.controls ?? []).filter((control) => control.operationState !== 'detached'
          && !hasControlOperation(control) && (control.inspections?.length ?? 0) === 0).length,
      operatedControlCount: result.operationCoverage.operatedControlCount ?? 0,
      unoperatedControlCount: result.operationCoverage.unoperatedControlCount ?? 0,
      visibleEnabledControlCount: result.operationCoverage.visibleEnabledControlCount ?? 0,
      operatedVisibleEnabledControlCount: result.operationCoverage.operatedVisibleEnabledControlCount ?? 0,
      unoperatedVisibleEnabledControlCount: result.operationCoverage.unoperatedVisibleEnabledControlCount ?? 0,
      hiddenOrDetachedControlCount: result.operationCoverage.hiddenOrDetachedControlCount ?? 0,
      inspectedControlCount: result.operationCoverage.inspectedControlCount ?? 0,
      inspectedControlIds: result.operationCoverage.inspectedControlIds ?? [],
      unoperatedVisibleEnabledIds: (result.operationCoverage.controls ?? []).filter((control) =>
        control.visible && !control.disabled && !hasControlOperation(control) && control.id).map((control) => control.id),
      unoperatedControls: (result.operationCoverage.controls ?? []).filter((control) => !hasControlOperation(control))
        .map((control) => ({ id: control.id ?? null, key: control.key ?? null, tag: control.tag ?? null,
          type: control.type ?? null, disabled: control.disabled === true, readOnly: control.readOnly === true,
          inspections: control.inspections ?? [],
          hidden: control.hidden === true,
          visible: control.visible === true, operationState: control.operationState ?? 'unknown',
          operationContext: control.operationContext ?? null, operationPath: control.operationPath ?? [] })),
      detachedControls: (result.operationCoverage.detachedControls ?? []).map((control) => ({
        id: control.id ?? null, key: control.key ?? null, tag: control.tag ?? null,
        operationContext: control.operationContext ?? null, operationPath: control.operationPath ?? [],
        inspections: control.inspections ?? [],
      })),
    } : null,
    crossLocaleOperationCoverage: summarizeCrossLocaleOperationCoverage(result.operationCoverage,
      result.englishLocaleSmoke?.operationCoverage),
    keyboardFocus: result.nativeKeyboardFocus ?? { passed: false },
    checks: { count: checks.length, failed: checks.filter(([, passed]) => !passed).map(([name]) => name) },
    accessibility: {
      views: ['mainView', 'settingsView'].map((name) => ({
        name,
        visibleControls: result.accessibleNameAudit?.[name]?.visibleCount ?? 0,
        unnamedControls: result.accessibleNameAudit?.[name]?.unnamed?.length ?? 0,
      })),
      mountedDomControls: result.accessibleNameAudit?.mountedDom?.inspectedCount ?? 0,
      unnamedMountedDomControls: result.accessibleNameAudit?.mountedDom?.unnamed?.length ?? 0,
      viewRestored: result.accessibleNameAudit?.viewRestored ?? false,
      viewControlRelationshipValid: result.accessibleNameAudit?.viewControlRelationshipValid ?? false,
      viewControlRelationship: result.accessibleNameAudit?.viewControlRelationship ?? null,
      viewTransitionFocusValid: result.accessibleNameAudit?.viewTransitionFocusValid ?? false,
      viewTransitionFocus: result.accessibleNameAudit?.viewTransitionFocus ?? null,
      chromiumTree: ['mainView', 'settingsView'].map((name) => ({ name,
        inspectedControls: result.chromiumAccessibilityAudit?.[name]?.inspectedCount ?? 0,
        unnamedControls: result.chromiumAccessibilityAudit?.[name]?.unnamed?.length ?? 0,
        navigationLandmarks: result.chromiumAccessibilityAudit?.[name]?.navigationLandmarks ?? null })),
      dialogs: {
        expectedCount: result.chromiumAccessibilityAudit?.expectedDialogIds?.length ?? 0,
        observedCount: result.chromiumAccessibilityAudit?.dialogs?.length ?? 0,
        expectedIds: result.chromiumAccessibilityAudit?.expectedDialogIds ?? [],
        samples: (result.chromiumAccessibilityAudit?.dialogs ?? []).map((dialog) => ({
          id: dialog.id,
          dialogCount: dialog.dialogCount,
          namedDialogCount: dialog.dialogNames?.length ?? 0,
          unnamedDialogCount: dialog.unnamedDialogs?.length ?? 0,
          interactiveCount: dialog.interactive?.inspectedCount ?? 0,
          unnamedInteractiveCount: dialog.interactive?.unnamed?.length ?? 0,
        })),
      },
      confirmations: {
        expectedCount: result.chromiumAccessibilityAudit?.expectedConfirmationDialogIds?.length ?? 0,
        observedCount: result.chromiumAccessibilityAudit?.confirmationDialogs?.length ?? 0,
        expectedIds: result.chromiumAccessibilityAudit?.expectedConfirmationDialogIds ?? [],
        samples: (result.chromiumAccessibilityAudit?.confirmationDialogs ?? []).map((confirmation) => ({
          id: confirmation.id,
          initialFocusIsCancel: confirmation.initialFocusIsCancel === true,
          escapeCloses: confirmation.escapeCloses === true,
        })),
      },
    },
    disclosureTargets: {
      passed: result.disclosureTargetsMeetMinimumSize ?? false,
      minimumHeight: result.accessibleNameAudit?.disclosureTargetAudit?.mainView?.minimumHeight ?? 44,
      views: ['mainView', 'settingsView'].map((name) => ({ name,
        count: result.accessibleNameAudit?.disclosureTargetAudit?.[name]?.count ?? 0,
        undersizedCount: result.accessibleNameAudit?.disclosureTargetAudit?.[name]?.undersizedCount ?? 0,
        smallestHeight: result.accessibleNameAudit?.disclosureTargetAudit?.[name]?.smallestHeight ?? 0 })),
    },
    buttonTargets: {
      passed: result.buttonTargetsMeetMinimumSize ?? false,
      minimumHeight: result.accessibleNameAudit?.buttonTargetAudit?.mainView?.minimumHeight ?? 44,
      minimumWidth: result.accessibleNameAudit?.buttonTargetAudit?.mainView?.minimumWidth ?? 44,
      views: ['mainView', 'settingsView'].map((name) => ({ name,
        count: result.accessibleNameAudit?.buttonTargetAudit?.[name]?.count ?? 0,
        undersizedWidthCount: result.accessibleNameAudit?.buttonTargetAudit?.[name]?.undersizedWidthCount ?? 0,
        undersizedCount: result.accessibleNameAudit?.buttonTargetAudit?.[name]?.undersizedCount ?? 0,
        smallestWidth: result.accessibleNameAudit?.buttonTargetAudit?.[name]?.smallestWidth ?? 0,
        smallestHeight: result.accessibleNameAudit?.buttonTargetAudit?.[name]?.smallestHeight ?? 0 })),
    },
    checkboxLabelTargets: {
      passed: result.checkboxLabelTargetsMeetMinimumSize ?? false,
      minimumWidth: result.accessibleNameAudit?.checkboxLabelTargetAudit?.mainView?.minimumWidth ?? 44,
      minimumHeight: result.accessibleNameAudit?.checkboxLabelTargetAudit?.mainView?.minimumHeight ?? 44,
      views: ['mainView', 'settingsView'].map((name) => ({ name,
        count: result.accessibleNameAudit?.checkboxLabelTargetAudit?.[name]?.count ?? 0,
        undersizedCount: result.accessibleNameAudit?.checkboxLabelTargetAudit?.[name]?.undersizedCount ?? 0,
        smallestWidth: result.accessibleNameAudit?.checkboxLabelTargetAudit?.[name]?.smallestWidth ?? 0,
        smallestHeight: result.accessibleNameAudit?.checkboxLabelTargetAudit?.[name]?.smallestHeight ?? 0,
        undersizedTargets: result.accessibleNameAudit?.checkboxLabelTargetAudit?.[name]?.undersizedTargets ?? [] })),
    },
    formControlTargets: {
      passed: result.formControlTargetsMeetMinimumSize ?? false,
      minimumWidth: result.accessibleNameAudit?.formControlTargetAudit?.mainView?.minimumWidth ?? 44,
      minimumHeight: result.accessibleNameAudit?.formControlTargetAudit?.mainView?.minimumHeight ?? 44,
      views: ['mainView', 'settingsView'].map((name) => ({ name,
        count: result.accessibleNameAudit?.formControlTargetAudit?.[name]?.count ?? 0,
        undersizedCount: result.accessibleNameAudit?.formControlTargetAudit?.[name]?.undersizedCount ?? 0,
        smallestWidth: result.accessibleNameAudit?.formControlTargetAudit?.[name]?.smallestWidth ?? 0,
        smallestHeight: result.accessibleNameAudit?.formControlTargetAudit?.[name]?.smallestHeight ?? 0,
        undersizedTargets: result.accessibleNameAudit?.formControlTargetAudit?.[name]?.undersizedTargets ?? [] })),
    },
    contrast: {
      views: [
        ['lightMainView', 'mainView'], ['lightSettingsView', 'settingsView'],
        ['darkMainView', 'darkMainView'], ['darkSettingsView', 'darkSettingsView'],
      ].map(([name, key]) => ({ name, controls: result.colorContrastAudit?.[key]?.controlCount ?? 0,
        visibleTextNodes: result.colorContrastAudit?.[key]?.visibleTextNodeCount ?? 0,
        failures: result.colorContrastAudit?.[key]?.failures ?? [],
        textFailures: result.colorContrastAudit?.[key]?.textFailures ?? [],
        indicatorContrast: result.colorContrastAudit?.[key]?.indicatorContrast ?? { count: 0, failures: [] } })),
      lightThemeApplied: result.colorContrastAudit?.lightThemeApplied ?? false,
      darkThemeApplied: result.colorContrastAudit?.darkThemeApplied ?? false,
      themeRestored: result.colorContrastAudit?.themeRestored ?? false,
      viewRestored: result.colorContrastAudit?.viewRestored ?? false,
    },
    sessionSearchSyntax: Array.isArray(result.sessionSearchSyntaxResults)
      ? result.sessionSearchSyntaxResults.map(({ name, expected, matched, busyWhilePending,
        notBusyAfterCompletion, status }) => ({ name, expected, matched, busyWhilePending, notBusyAfterCompletion, status })) : [],
    oauthCancellation: { cancelledWithoutCredential: result.mcpOAuthCancelledInVisibleUi === true },
    sessionDraftIsolation: result.sessionDraftIsolation ?? false,
    sessionSwitchDuringWorkflow: result.sessionSwitchDuringWorkflow ?? false,
    workflowStopRestoresBaseline: result.workflowStopRestoresBaseline === true,
    failedTurnRecoveryVerified: result.failedTurnRecoveryVerified === true,
    commandApprovalRecoveryVerified: result.commandApprovalRecoveryVerified === true,
    mediaSessionSwitchRaceSafe: result.mediaSessionSwitchRaceSafe ?? false,
    followUpSessionSwitchRaceSafe: result.followUpSessionSwitchRaceSafe ?? false,
    layout: {
      valid: result.layoutEvaluation?.valid ?? false,
      failures: result.layoutEvaluation?.failures ?? [],
      samples: (result.layoutSamples ?? []).map(summarizeLayoutSample),
      searchInputs: {
        valid: result.searchInputLayoutEvaluation?.valid ?? false,
        failures: result.searchInputLayoutEvaluation?.failures ?? [],
        samples: (result.searchInputLayoutEvaluation?.samples ?? []).map((sample) => ({
          name: sample.name,
          viewport: sample.viewport,
          searchInputs: Object.fromEntries(Object.entries(sample.searchInputs ?? {}).map(([name, field]) => [name,
            field.visible ? { visible: true, rect: measurement(field.rect), icon: measurement(field.icon),
              input: measurement(field.input), display: field.display, gridTrackCount: field.gridTrackCount,
              gridTemplateColumns: field.gridTemplateColumns, iconHiddenFromAccessibility: field.iconHiddenFromAccessibility }
              : { visible: false },
          ])),
        })),
      },
    },
    searchInputs: {
      valid: result.searchInputLayoutEvaluation?.valid ?? false,
      failures: result.searchInputLayoutEvaluation?.failures ?? [],
      samples: (result.searchInputLayoutEvaluation?.samples ?? []).map((sample) => ({ name: sample.name,
        viewport: sample.viewport, searchInputs: sample.searchInputs })),
    },
    dialogs: {
      valid: result.dialogLayoutEvaluation?.valid ?? false,
      failures: result.dialogLayoutEvaluation?.failures ?? [],
      samples: (result.dialogLayoutSamples ?? []).map(summarizeDialogSample),
    },
    openedDialogs: {
      valid: result.dialogOpenLayoutEvaluation?.valid ?? false,
      failures: result.dialogOpenLayoutEvaluation?.failures ?? [],
      observedOpenCount: result.dialogOpenLayoutEvaluation?.observedOpenCount ?? 0,
      distinctDialogCount: result.dialogOpenLayoutEvaluation?.distinctDialogCount ?? 0,
      expectedDialogCount: result.expectedDialogIds?.length ?? 0,
      unobservedDialogIds: (result.expectedDialogIds ?? []).filter((id) =>
        !(result.dialogOpenSamples ?? []).some((sample) => sample.dialogId === id)),
      samples: (result.dialogOpenSamples ?? []).map(summarizeOpenedDialogSample),
    },
    zoomedOpenedDialogs: {
      valid: result.zoomDialogOpenLayoutEvaluation?.valid ?? false,
      failures: result.zoomDialogOpenLayoutEvaluation?.failures ?? [],
      expectedDialogCount: result.expectedDialogIds?.length ?? 0,
      observedOpenCount: result.zoomDialogOpenLayoutEvaluation?.observedOpenCount ?? 0,
      distinctDialogCount: result.zoomDialogOpenLayoutEvaluation?.distinctDialogCount ?? 0,
      viewport: result.zoomedDialogProbe ? [result.zoomedDialogProbe.viewport?.width,
        result.zoomedDialogProbe.viewport?.height] : null,
      unobservedDialogIds: (result.expectedDialogIds ?? []).filter((id) =>
        !(result.zoomDialogOpenSamples ?? []).some((sample) => sample.dialogId === id)),
      samples: (result.zoomDialogOpenSamples ?? []).map(summarizeOpenedDialogSample),
    },
    recentSessionNavigation: summarizeRecentSessionNavigation(result.recentSessionNavigation),
    settingsSearch: { valid: result.settingsSearchTargetsReachable ?? false,
      genericTokenDisambiguated: result.settingsSearchGenericTokenDisambiguated ?? false,
      connectionProfileOpened: result.settingsSearchConnectionProfileOpened ?? false,
      referencesVerified: result.settingsSearchReferencesVerified ?? false,
      labelRoutesPassed: result.settingsSearchLabelRoutesPassed ?? false,
      labelRoutes: result.settingsSearchLabelRoutes ?? [],
      mcpTokenOpened: result.settingsSearchMcpTokenOpened ?? false,
      tokenizerOpened: result.settingsSearchTokenizerOpened ?? false,
      scrollRestored: result.settingsSearchScrollRestored ?? false,
      initialScrollTop: result.settingsSearchInitialScrollTop ?? null,
      finalScrollTop: result.settingsSearchFinalScrollTop ?? null,
      targets: summarizeSettingsSearchPlacements(result.settingsSearchPlacements) },
    settingsDetails: summarizeSettingsDetailLayout(result.settingsDetailLayout),
    projectProfile: summarizeProjectProfile(result.projectProfileLayout),
    sessionProfile: summarizeProjectProfile(result.sessionProfileLayout),
    projectDeletion: {
      passed: result.projectDeletionChecksPassed ?? false,
      evidence: result.projectDeletionUiEvidence ?? null,
    },
    englishLocale: {
      passed: result.englishLocaleSmoke?.passed === true,
      language: result.englishLocaleSmoke?.language ?? null,
      elapsedMs: Number.isSafeInteger(result.englishLocaleSmoke?.elapsedMs)
        ? result.englishLocaleSmoke.elapsedMs : null,
      operationCoverage: result.englishLocaleSmoke?.operationCoverage ? {
        controlCount: result.englishLocaleSmoke.operationCoverage.controlCount ?? 0,
        historicalElementReferenceCount: result.englishLocaleSmoke.operationCoverage.historicalElementReferenceCount
          ?? result.englishLocaleSmoke.operationCoverage.controlCount ?? 0,
        detachedControlCount: result.englishLocaleSmoke.operationCoverage.detachedControlCount ?? 0,
        unverifiedCurrentControlCount: result.englishLocaleSmoke.operationCoverage.unverifiedCurrentControlCount
          ?? (result.englishLocaleSmoke.operationCoverage.controls ?? []).filter((control) => control.operationState !== 'detached'
            && !hasControlOperation(control) && (control.inspections?.length ?? 0) === 0).length,
        operatedControlCount: result.englishLocaleSmoke.operationCoverage.operatedControlCount ?? 0,
        unoperatedControlCount: result.englishLocaleSmoke.operationCoverage.unoperatedControlCount ?? 0,
        visibleEnabledControlCount: result.englishLocaleSmoke.operationCoverage.visibleEnabledControlCount ?? 0,
        operatedVisibleEnabledControlCount: result.englishLocaleSmoke.operationCoverage.operatedVisibleEnabledControlCount ?? 0,
        unoperatedVisibleEnabledControlCount: result.englishLocaleSmoke.operationCoverage.unoperatedVisibleEnabledControlCount ?? 0,
        unverifiedVisibleEnabledControlCount: result.englishLocaleSmoke.operationCoverage.unverifiedVisibleEnabledControlCount
          ?? result.englishLocaleSmoke.operationCoverage.unoperatedVisibleEnabledControlCount ?? 0,
        allVisibleEnabledControlsVerified: result.englishLocaleSmoke.operationCoverage.visibleEnabledControlCount > 0
          && result.englishLocaleSmoke.operationCoverage.unverifiedVisibleEnabledControlCount === 0,
        hiddenOrDetachedControlCount: result.englishLocaleSmoke.operationCoverage.hiddenOrDetachedControlCount ?? 0,
        inspectedControlCount: result.englishLocaleSmoke.operationCoverage.inspectedControlCount ?? 0,
        inspectedControlIds: result.englishLocaleSmoke.operationCoverage.inspectedControlIds ?? [],
        allVisibleEnabledControlsOperated: result.englishLocaleSmoke.operationCoverage.visibleEnabledControlCount > 0
          && result.englishLocaleSmoke.operationCoverage.unoperatedVisibleEnabledControlCount === 0,
        unoperatedControls: (result.englishLocaleSmoke.operationCoverage.controls ?? [])
          .filter((control) => !hasControlOperation(control))
          .map((control) => ({ id: control.id ?? null, key: control.key ?? null, tag: control.tag ?? null,
            type: control.type ?? null, disabled: control.disabled === true, readOnly: control.readOnly === true,
            inspections: control.inspections ?? [],
            hidden: control.hidden === true,
            visible: control.visible === true, operationState: control.operationState ?? 'unknown',
            operationContext: control.operationContext ?? null, operationPath: control.operationPath ?? [] })),
        detachedControls: (result.englishLocaleSmoke.operationCoverage.detachedControls ?? []).map((control) => ({
          id: control.id ?? null, key: control.key ?? null, tag: control.tag ?? null,
          operationContext: control.operationContext ?? null, operationPath: control.operationPath ?? [],
          inspections: control.inspections ?? [],
        })),
      } : null,
      sessionSearch: {
        noMatch: result.englishLocaleSmoke?.noMatch === true,
        busyWhilePending: result.englishLocaleSmoke?.sessionSearch?.busyWhilePending === true,
        idleAfterCompletion: result.englishLocaleSmoke?.sessionSearch?.idleAfterCompletion === true,
        clearSettled: result.englishLocaleSmoke?.sessionSearch?.clearSettled === true,
      },
      sessionClassification: {
        statusSaved: localeMatches(result.englishLocaleSmoke?.classificationSaveStatus, 'gui_session_state_saved'),
        prioritySaved: localeMatches(result.englishLocaleSmoke?.prioritySaveStatus, 'gui_session_priority_saved_text'),
      },
      sessionTags: {
        validationRejected: localeMatches(result.englishLocaleSmoke?.tagValidationStatus, 'gui_could_not_save_the_tags_check_the_number_of_tags_character_limits_and_input_format'),
        saved: localeMatches(result.englishLocaleSmoke?.tagSaveStatus, 'gui_session_tags_saved'),
        validationKeptDialogOpen: result.englishLocaleSmoke?.tagValidationKeptDialogOpen === true,
      },
      sessionSummary: {
        editOpened: result.englishLocaleSmoke?.sessionSummary?.editOpened === true,
        titleEnglish: localeMatches(result.englishLocaleSmoke?.sessionSummary?.title, 'gui_session_summary_title'),
        cancelled: result.englishLocaleSmoke?.sessionSummary?.cancelled === true,
        restoreNoPrevious: result.englishLocaleSmoke?.sessionSummary?.restoreNoPrevious === true,
      },
      sessionFlags: {
        pinned: result.englishLocaleSmoke?.englishSessionFlagOperations?.some((operation) => operation.flag === 'pinned'
          && operation.value === true && localeFlagMatches(operation.status, 0) && operation.persisted === true) === true,
        unpinned: result.englishLocaleSmoke?.englishSessionFlagOperations?.some((operation) => operation.flag === 'pinned'
          && operation.value === false && localeFlagMatches(operation.status, 1) && operation.persisted === true) === true,
        markedUnread: result.englishLocaleSmoke?.englishSessionFlagOperations?.some((operation) => operation.flag === 'unread'
          && operation.value === true && localeFlagMatches(operation.status, 2) && operation.persisted === true) === true,
        markedRead: result.englishLocaleSmoke?.englishSessionFlagOperations?.some((operation) => operation.flag === 'unread'
          && operation.value === false && localeFlagMatches(operation.status, 3) && operation.persisted === true) === true,
        archived: result.englishLocaleSmoke?.englishSessionFlagOperations?.some((operation) => operation.flag === 'archived'
          && operation.value === true && localeFlagMatches(operation.status, 4) && operation.persisted === true) === true,
        restored: result.englishLocaleSmoke?.englishSessionFlagOperations?.some((operation) => operation.flag === 'archived'
          && operation.value === false && localeFlagMatches(operation.status, 5) && operation.persisted === true) === true,
      },
      mcpResourceBrowser: {
        opened: result.englishLocaleSmoke?.mcpResourceBrowser?.opened === true,
        dialogLabelsEnglish: result.englishLocaleSmoke?.mcpResourceBrowser?.dialogLabelsEnglish === true,
        listed: result.englishLocaleSmoke?.mcpResourceBrowser?.listed === true,
        externalLabelPreserved: result.englishLocaleSmoke?.mcpResourceBrowser?.externalLabelPreserved === true,
        uriLabelEnglish: result.englishLocaleSmoke?.mcpResourceBrowser?.uriLabelEnglish === true,
        read: result.englishLocaleSmoke?.mcpResourceBrowser?.read === true,
        previewReadOnly: result.englishLocaleSmoke?.mcpResourceBrowser?.previewReadOnly === true,
        initialFocusCancel: result.englishLocaleSmoke?.mcpResourceBrowser?.initialFocusCancel === true,
        closeReturnedFocus: result.englishLocaleSmoke?.mcpResourceBrowser?.closeReturnedFocus === true,
      },
      mcpPromptBrowser: {
        opened: result.englishLocaleSmoke?.mcpPromptBrowser?.opened === true,
        dialogLabelsEnglish: result.englishLocaleSmoke?.mcpPromptBrowser?.dialogLabelsEnglish === true,
        listed: result.englishLocaleSmoke?.mcpPromptBrowser?.listed === true,
        externalLabelPreserved: result.englishLocaleSmoke?.mcpPromptBrowser?.externalLabelPreserved === true,
        schemaReadOnly: result.englishLocaleSmoke?.mcpPromptBrowser?.schemaReadOnly === true,
        read: result.englishLocaleSmoke?.mcpPromptBrowser?.read === true,
        previewReadOnly: result.englishLocaleSmoke?.mcpPromptBrowser?.previewReadOnly === true,
        initialFocusClose: result.englishLocaleSmoke?.mcpPromptBrowser?.initialFocusClose === true,
        closeReturnedFocus: result.englishLocaleSmoke?.mcpPromptBrowser?.closeReturnedFocus === true,
      },
      connectionProfile: {
        added: localeMatches(result.englishLocaleSmoke?.connectionProfileAddStatus, 'gui_connection_profile_added_you_can_enable_it_from_the_selection_list')
          && result.englishLocaleSmoke?.connectionProfileAdded === true,
        saved: localeMatches(result.englishLocaleSmoke?.connectionProfileSaveStatus, 'gui_connection_profile_saved')
          && result.englishLocaleSmoke?.connectionProfileSaved === true,
        validationRejected: localeMatches(result.englishLocaleSmoke?.connectionProfileErrorStatus, 'gui_could_not_save_the_connection_profile_check_the_loopback_host_api_path_tokenizer_contract_and_media_capabilities'),
        persistedUnchanged: result.englishLocaleSmoke?.connectionProfilePersistedHost === '127.0.0.3'
          && result.englishLocaleSmoke?.connectionProfileInputPreserved === true,
      },
      agentProfileImport: {
        imported: result.englishLocaleSmoke?.agentProfileImportedStatus
          === result.englishLocaleSmoke?.agentProfileImportedExpected
          && typeof result.englishLocaleSmoke?.agentProfileImportedExpected === 'string'
          && result.englishLocaleSmoke.agentProfileImportedExpected.length > 0
          && result.englishLocaleSmoke?.agentProfileImported === true,
        duplicateRejected: localeMatches(result.englishLocaleSmoke?.duplicateProfileErrorStatus, 'gui_a_profile_with_this_id_already_exists_remove_the_duplicate_entry_the_catalog_was_not_changed'),
        duplicateKeptDialogOpen: result.englishLocaleSmoke?.duplicateProfileKeptDialogOpen === true,
        duplicateRemovedWithoutChanges: result.englishLocaleSmoke?.duplicateProfileRemovedWithoutChanges === true,
      },
      projectProfileMenu: Object.fromEntries(['labelsLocalized', 'selectionSaved', 'selectionPersisted',
        'restoredThroughMenu', 'restored'].map((key) => [key,
        result.englishLocaleSmoke?.englishProjectProfileMenuOperations?.[key] === true])),
      sessionProfileMenu: Object.fromEntries(['menuShown', 'labelsLocalized', 'selectionSaved', 'selectionPersisted',
        'restoredThroughMenu', 'restored'].map((key) => [key,
        result.englishLocaleSmoke?.englishSessionProfileMenuOperations?.[key] === true])),
    },
    modelDeletionDialogs: {
      preset: { valid: result.modelParameterPresetDeleteDialogLayoutValid ?? false,
        geometry: result.modelParameterPresetDeleteDialogGeometry ?? null },
      profile: { valid: result.modelProfileDeleteDialogLayoutValid ?? false,
        geometry: result.modelProfileDeleteDialogGeometry ?? null },
    },
    modelProfileEndpointFields: {
      valid: result.modelProfileEndpointFieldsLayout ?? false,
      geometry: result.modelProfileEndpointFieldsGeometry ?? null,
    },
    modelConnectionProfile: {
      passed: result.modelProfileCrud === true,
      created: result.modelProfileCreated === true,
      edited: result.modelProfileEdited === true,
      selectionReadback: result.modelProfileSelectionRoundTrip === true,
      mediaCapabilitiesReadback: result.modelProfileMediaTypesRoundTrip === true,
      endpointPathsReadback: result.modelProfileEndpointPathsRoundTrip === true,
      connectionTest: result.modelConnectionTestPassed === true,
      deleteCancelled: result.modelProfileDeleteCancelled === true,
      deleted: result.modelProfileDeleted === true,
    },
    zoom: summarizeZoom(result.englishLocaleSmoke?.zoomEvaluation ?? result.zoomEvaluation,
      result.englishLocaleSmoke?.zoomSessionRowEvaluation ?? result.zoomSessionRowEvaluation),
  };
}

export function createGuiSmokeConsoleSummary(summary) {
  if (!summary || typeof summary !== 'object' || typeof summary.result !== 'string'
      || !summary.runtime || !summary.checks || !summary.operationCoverage) {
    throw new TypeError('A complete GUI smoke summary is required.');
  }
  const { operationCoverage } = summary;
  return {
    result: summary.result,
    coldStartSavedModelVerified: summary.coldStartSavedModelVerified,
    configResetVerified: summary.configResetVerified,
    coldStartNoProjectsVerified: summary.coldStartNoProjectsVerified,
    coldStartWindowReadyVerified: summary.coldStartWindowReadyVerified,
    coldStartRelaunchVerified: summary.coldStartRelaunchVerified,
    coldStartSplashVerified: summary.coldStartSplashVerified,
    coldStartCloseGuardVerified: summary.coldStartCloseGuardVerified,
    runtime: summary.runtime,
    checkCount: summary.checks.count,
    failedCheckCount: summary.checks.failed.length,
    conversationMarkdownRendering: summary.conversationMarkdownRendering === true,
    messageTokenCount: summary.messageTokenCount,
    modelConnectionProfile: summary.modelConnectionProfile,
    localeOperationParity: {
      operatedInBoth: summary.crossLocaleOperationCoverage?.localeOperationParityCount ?? 0,
      unresolved: summary.crossLocaleOperationCoverage?.localeOperationGaps?.length ?? 0,
      sample: summary.crossLocaleOperationCoverage?.localeOperationGaps?.slice(0, 10) ?? [],
    },
    operationCoverage: {
      controlCount: operationCoverage.controlCount,
      unverifiedCurrentControlCount: operationCoverage.unverifiedCurrentControlCount,
      visibleEnabledControlCount: operationCoverage.visibleEnabledControlCount,
      operatedVisibleEnabledControlCount: operationCoverage.operatedVisibleEnabledControlCount,
      unoperatedVisibleEnabledControlCount: operationCoverage.unoperatedVisibleEnabledControlCount,
    },
  };
}
