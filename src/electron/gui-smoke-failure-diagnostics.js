const maximumFailureEvidenceBytes = 20 * 1024;
const sensitiveProperty = /(?:sessionid|projectname|body|text|prompt|content|token|secret|draft|entries|catalog|snapshot|persisted|request|response|query|path|url|credential|titles|candidate|selectedid|expectedid|name$|id$)/iu;
const safeEnumProperty = /^(?:source_format|transport|status_code|openDialogKind|activeElementKind|activeElementTag|firstTargetKind|secondTargetKind|reverseTargetKind|firstTargetTag|secondTargetTag|reverseTargetTag|sampleKind)$/u;

function sanitize(value, property = '', depth = 0) {
  if (sensitiveProperty.test(property) || depth > 8) return undefined;
  if (value === null || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) return value;
  if (typeof value === 'string') {
    return safeEnumProperty.test(property) && /^[a-z0-9_-]{1,64}$/iu.test(value) ? value : undefined;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 32).map((item) => sanitize(item, '', depth + 1)).filter((item) => item !== undefined);
  }
  if (!value || typeof value !== 'object') return undefined;
  return Object.fromEntries(Object.entries(value).slice(0, 96)
    .map(([key, child]) => [key, sanitize(child, key, depth + 1)])
    .filter(([, child]) => child !== undefined));
}

function safeFailedChecks(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([, result]) => typeof result === 'boolean'));
}

function compactRect(value) {
  if (!value || typeof value !== 'object') return undefined;
  return Object.fromEntries(['left', 'right', 'top', 'bottom', 'width', 'height']
    .filter((key) => Number.isFinite(value[key])).map((key) => [key, value[key]]));
}

function compactProfileLayout(layout) {
  if (!layout || typeof layout !== 'object') return undefined;
  return {
    valid: layout.valid === true,
    containsControls: layout.containsControls === true,
    controlsDoNotOverlap: layout.controlsDoNotOverlap === true,
    details: compactRect(layout.details), summary: compactRect(layout.summary),
    select: compactRect(layout.select), save: compactRect(layout.save),
    scrollport: layout.scrollport && Object.fromEntries(['clientWidth', 'clientHeight', 'scrollHeight', 'restoredScrollTop']
      .filter((key) => Number.isFinite(layout.scrollport[key])).map((key) => [key, layout.scrollport[key]])),
    placements: Array.isArray(layout.placements) ? layout.placements.slice(0, 16).map((placement) => ({
      reachable: placement?.reachable === true, rect: compactRect(placement?.rect),
      scrollport: compactRect(placement?.scrollport),
      scrollTop: Number.isFinite(placement?.scrollTop) ? placement.scrollTop : undefined,
      maxScrollTop: Number.isFinite(placement?.maxScrollTop) ? placement.maxScrollTop : undefined,
      parentMenu: placement?.parentMenu && Object.fromEntries(['clientHeight', 'scrollHeight', 'scrollTop']
        .filter((key) => Number.isFinite(placement.parentMenu[key])).map((key) => [key, placement.parentMenu[key]])),
    })) : [],
  };
}

function compactTargetAudit(audit) {
  if (!audit || typeof audit !== 'object') return undefined;
  const result = Object.fromEntries(['projectSidebarHiddenInSettings', 'viewRestored', 'viewControlRelationshipValid',
    'viewTransitionFocusValid', 'settingsDrawersOperated'].filter((key) => typeof audit[key] === 'boolean')
    .map((key) => [key, audit[key]]));
  for (const key of ['mainView', 'settingsView', 'mountedDom']) {
    const view = audit[key];
    if (!view || typeof view !== 'object') continue;
    result[key] = {};
    for (const countKey of ['visibleCount', 'inspectedCount', 'count', 'smallestHeight', 'smallestWidth', 'minimumHeight', 'minimumWidth']) {
      if (Number.isFinite(view[countKey])) result[key][countKey] = view[countKey];
    }
    if (Array.isArray(view.unnamed)) result[key].unnamedCount = view.unnamed.length;
    for (const countKey of ['count', 'unnamedCount', 'undersizedCount', 'undersizedWidthCount', 'missingLabelCount']) {
      if (Number.isFinite(view[countKey])) result[key][countKey] = view[countKey];
    }
  }
  for (const groupKey of ['disclosureTargetAudit', 'buttonTargetAudit', 'checkboxLabelTargetAudit', 'formControlTargetAudit']) {
    const group = audit[groupKey];
    if (!group || typeof group !== 'object') continue;
    result[groupKey] = {};
    for (const viewKey of ['mainView', 'settingsView']) {
      const view = group[viewKey];
      if (!view || typeof view !== 'object') continue;
      result[groupKey][viewKey] = Object.fromEntries(['count', 'undersizedCount', 'undersizedWidthCount',
        'candidateCount', 'unavailableCount', 'missingLabelCount', 'smallestHeight', 'smallestWidth', 'minimumHeight', 'minimumWidth']
        .filter((key) => Number.isFinite(view[key])).map((key) => [key, view[key]]));
    }
  }
  return result;
}

function compactRecentSessions(value) {
  if (!value || typeof value !== 'object') return undefined;
  return { valid: value.valid === true, count: Number.isFinite(value.count) ? value.count : undefined,
    summaryReachable: value.summaryReachable === true, selectedButtonReachable: value.selectedButtonReachable === true,
    selectionFocusReturned: value.selectionFocusReturned === true, activeSessionMatches: value.activeSessionMatches === true,
    horizontalContainment: value.horizontalContainment === true, selectedButton: compactRect(value.selectedButton),
    scrollport: compactRect(value.scrollport) };
}

function compactSettingsLayout(value) {
  if (!value || typeof value !== 'object') return undefined;
  return { valid: value.valid === true, viewRestored: value.viewRestored === true, scrollRestored: value.scrollRestored === true,
    samples: Array.isArray(value.samples) ? value.samples.slice(0, 16).map((sample) => ({
      valid: sample?.valid === true, viewport: compactRect(sample?.viewport),
      sectionCount: Array.isArray(sample?.sections) ? sample.sections.length : 0,
      unreachableCount: (sample?.sections ?? []).reduce((count, section) => count + (section?.unreachableTargets?.length ?? 0), 0),
    })) : [] };
}

function compactChromiumAccessibilityAudit(audit) {
  if (!audit || typeof audit !== 'object') return undefined;
  const compactTree = (tree) => tree && typeof tree === 'object' ? {
    inspectedCount: Number.isFinite(tree.inspectedCount) ? tree.inspectedCount : 0,
    unnamedCount: Array.isArray(tree.unnamed) ? tree.unnamed.length : 0,
    navigationLandmarks: tree.navigationLandmarks && {
      count: Number.isFinite(tree.navigationLandmarks.count) ? tree.navigationLandmarks.count : 0,
      unnamedCount: Number.isFinite(tree.navigationLandmarks.unnamedCount) ? tree.navigationLandmarks.unnamedCount : 0,
    },
  } : undefined;
  const compactDialogs = (dialogs) => Array.isArray(dialogs) ? dialogs.map((dialog) => ({
    dialogCount: Number.isFinite(dialog?.dialogCount) ? dialog.dialogCount : 0,
    namedDialogCount: Array.isArray(dialog?.dialogNames) ? dialog.dialogNames.length : 0,
    unnamedDialogCount: Array.isArray(dialog?.unnamedDialogs) ? dialog.unnamedDialogs.length : 0,
    interactive: compactTree(dialog?.interactive),
  })) : [];
  const expectedDialogIds = Array.isArray(audit.expectedDialogIds) ? audit.expectedDialogIds : [];
  const dialogs = Array.isArray(audit.dialogs) ? audit.dialogs : [];
  const invalidDialogDetails = dialogs.flatMap((dialog, index) => {
    const invalid = dialog?.dialogCount !== 1 || dialog?.dialogNames?.length !== 1
      || (dialog?.unnamedDialogs?.length ?? 0) > 0 || (dialog?.interactive?.unnamed?.length ?? 0) > 0;
    if (!invalid) return [];
    const state = dialog?.state;
    return [{ index, classNames: Array.isArray(state?.classNames) ? state.classNames.slice(0, 4) : [],
      hidden: state?.hidden === true, open: state?.open === true, role: typeof state?.role === 'string' ? state.role.slice(0, 24) : '',
      hasAriaLabel: state?.hasAriaLabel === true, hasAriaLabelledby: state?.hasAriaLabelledby === true,
      display: typeof state?.display === 'string' ? state.display.slice(0, 24) : '',
      visibility: typeof state?.visibility === 'string' ? state.visibility.slice(0, 24) : '',
      hiddenAncestor: state?.hiddenAncestor === true,
      ariaHiddenAncestorCount: Number.isFinite(state?.ariaHiddenAncestorCount) ? state.ariaHiddenAncestorCount : 0 }];
  }).slice(0, 8);
  return {
    mainView: compactTree(audit.mainView), settingsView: compactTree(audit.settingsView),
    expectedDialogCount: expectedDialogIds.length,
    missingDialogIndexes: expectedDialogIds.flatMap((id, index) => dialogs[index]?.dialogCount !== 1 ? [index] : []).slice(0, 16),
    invalidDialogIndexes: dialogs.flatMap((dialog, index) => (dialog?.dialogCount !== 1
      || dialog?.dialogNames?.length !== 1
      || (dialog?.unnamedDialogs?.length ?? 0) > 0
      || (dialog?.interactive?.unnamed?.length ?? 0) > 0) ? [index] : []).slice(0, 16),
    invalidDialogDetails,
    dialogs: compactDialogs(dialogs),
    expectedConfirmationDialogCount: Array.isArray(audit.expectedConfirmationDialogIds) ? audit.expectedConfirmationDialogIds.length : 0,
    confirmationDialogs: Array.isArray(audit.confirmationDialogs) ? audit.confirmationDialogs.map((dialog) => ({
      initialFocusIsCancel: dialog?.initialFocusIsCancel === true, escapeCloses: dialog?.escapeCloses === true,
    })) : [],
  };
}

function compactConversationQueryOperations(operations) {
  if (!operations || typeof operations !== 'object') return undefined;
  const step = (value) => ({ targetFound: value?.targetFound === true, menuCreated: value?.menuCreated === true,
    actionFound: value?.actionFound === true, opened: value?.opened === true, initialized: value?.initialized === true,
    closed: value?.closed === true, saved: value?.saved === true });
  return {
    edit: { requestFound: operations.edit?.requestFound === true,
      initial: step(operations.edit?.initial), restored: step(operations.edit?.restored),
      reportHistoryUnchanged: operations.edit?.reportHistoryUnchanged === true },
    regeneration: { menuShown: operations.regeneration?.menuShown === true,
      started: operations.regeneration?.started === true, completed: operations.regeneration?.completed === true,
      stableRequestId: operations.regeneration?.stableRequestId === true,
      priorCandidatesPreserved: operations.regeneration?.priorCandidatesPreserved === true,
      newCandidateSelected: operations.regeneration?.newCandidateSelected === true },
  };
}

export function createGuiSmokeFailureDiagnostics(diagnostics) {
  if (!diagnostics || typeof diagnostics !== 'object' || Array.isArray(diagnostics)) {
    throw new TypeError('GUI smoke failure diagnostics must be an object.');
  }
  const sanitized = sanitize(diagnostics);
  const result = sanitized && typeof sanitized === 'object' ? sanitized : {};
  result.failedChecks = safeFailedChecks(diagnostics.failedChecks);
  result.accessibleNameAudit = compactTargetAudit(diagnostics.accessibleNameAudit);
  result.chromiumAccessibilityAudit = compactChromiumAccessibilityAudit(diagnostics.chromiumAccessibilityAudit);
  result.conversationQueryOperations = compactConversationQueryOperations(diagnostics.conversationQueryOperations);
  const serialized = JSON.stringify(result);
  if (Buffer.byteLength(serialized, 'utf8') <= maximumFailureEvidenceBytes) return result;

  const bounded = {
    failedChecks: result.failedChecks,
    conversationQueryOperations: result.conversationQueryOperations,
    sessionProfileLayout: compactProfileLayout(diagnostics.sessionProfileLayout),
    projectProfileLayout: compactProfileLayout(diagnostics.projectProfileLayout),
    recentSessionNavigation: compactRecentSessions(diagnostics.recentSessionNavigation),
    settingsDetailLayout: compactSettingsLayout(diagnostics.settingsDetailLayout),
    accessibleNameAudit: compactTargetAudit(diagnostics.accessibleNameAudit),
    chromiumAccessibilityAudit: compactChromiumAccessibilityAudit(diagnostics.chromiumAccessibilityAudit),
    focusDiagnostics: sanitize(diagnostics.focusDiagnostics),
    composerGrouping: sanitize(diagnostics.composerGrouping),
    conversationAuxiliary: sanitize(diagnostics.conversationAuxiliary),
    sessionFlags: sanitize(diagnostics.sessionFlags),
    conversationImport: diagnostics.conversationImport && {
      choiceShown: diagnostics.conversationImport.choiceShown === true,
      choiceSelected: diagnostics.conversationImport.choiceSelected === true,
      source_format: diagnostics.conversationImport.metadata?.source_format,
    },
    evidenceTruncated: true,
  };
  if (Buffer.byteLength(JSON.stringify(bounded), 'utf8') > maximumFailureEvidenceBytes) {
    return { failedChecks: bounded.failedChecks, evidenceTruncated: true };
  }
  return bounded;
}
