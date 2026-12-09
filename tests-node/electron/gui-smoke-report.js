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

function summarizeLayoutSample(sample) {
  const rawElements = sample.elements ?? {};
  const row = rawElements.sessionRow;
  const names = sample.name.includes('settings')
    ? ['projectSidebar', 'settingsPanel', 'settingsSearch', 'displaySettings', 'modelSettings', 'modelRequestParameters']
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
  const checks = Object.entries(result).filter(([, value]) => typeof value === 'boolean');
  return {
    result: result.result,
    runtime: {
      platform: result.platform,
      electron: result.electronVersion,
      node: result.nodeVersion,
      chromium: result.chromiumVersion,
    },
    roleExecutionPort: result.roleExecutionPort,
    operationCoverage: result.operationCoverage ? {
      controlCount: result.operationCoverage.controlCount ?? 0,
      operatedControlCount: result.operationCoverage.operatedControlCount ?? 0,
      unoperatedControlCount: result.operationCoverage.unoperatedControlCount ?? 0,
      visibleEnabledControlCount: result.operationCoverage.visibleEnabledControlCount ?? 0,
      operatedVisibleEnabledControlCount: result.operationCoverage.operatedVisibleEnabledControlCount ?? 0,
      unoperatedVisibleEnabledControlCount: result.operationCoverage.unoperatedVisibleEnabledControlCount ?? 0,
      hiddenOrDetachedControlCount: result.operationCoverage.hiddenOrDetachedControlCount ?? 0,
      unoperatedVisibleEnabledIds: (result.operationCoverage.controls ?? []).filter((control) =>
        control.visible && !control.disabled && control.events?.length === 0 && control.id).map((control) => control.id),
    } : null,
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
      sessionSearch: {
        noMatch: result.englishLocaleSmoke?.noMatch === true,
        busyWhilePending: result.englishLocaleSmoke?.sessionSearch?.busyWhilePending === true,
        idleAfterCompletion: result.englishLocaleSmoke?.sessionSearch?.idleAfterCompletion === true,
        clearSettled: result.englishLocaleSmoke?.sessionSearch?.clearSettled === true,
      },
      sessionClassification: {
        statusSaved: result.englishLocaleSmoke?.classificationSaveStatus === 'Session state saved.',
        prioritySaved: result.englishLocaleSmoke?.prioritySaveStatus === 'Session priority saved.',
      },
      sessionTags: {
        validationRejected: result.englishLocaleSmoke?.tagValidationStatus
          === 'Could not save the tags. Check the number of tags, character limits, and input format.',
        saved: result.englishLocaleSmoke?.tagSaveStatus === 'Session tags saved.',
        validationKeptDialogOpen: result.englishLocaleSmoke?.tagValidationKeptDialogOpen === true,
      },
      sessionFlags: {
        pinned: result.englishLocaleSmoke?.englishSessionFlagOperations?.some((operation) => operation.flag === 'pinned'
          && operation.value === true && operation.status === 'Session pinned.' && operation.persisted === true) === true,
        unpinned: result.englishLocaleSmoke?.englishSessionFlagOperations?.some((operation) => operation.flag === 'pinned'
          && operation.value === false && operation.status === 'Session unpinned.' && operation.persisted === true) === true,
        markedUnread: result.englishLocaleSmoke?.englishSessionFlagOperations?.some((operation) => operation.flag === 'unread'
          && operation.value === true && operation.status === 'Session marked as unread.' && operation.persisted === true) === true,
        markedRead: result.englishLocaleSmoke?.englishSessionFlagOperations?.some((operation) => operation.flag === 'unread'
          && operation.value === false && operation.status === 'Session marked as read.' && operation.persisted === true) === true,
        archived: result.englishLocaleSmoke?.englishSessionFlagOperations?.some((operation) => operation.flag === 'archived'
          && operation.value === true && operation.status === 'Session archived.' && operation.persisted === true) === true,
        restored: result.englishLocaleSmoke?.englishSessionFlagOperations?.some((operation) => operation.flag === 'archived'
          && operation.value === false && operation.status === 'Session restored.' && operation.persisted === true) === true,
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
        added: result.englishLocaleSmoke?.connectionProfileAddStatus
          === 'Connection profile added. You can enable it from the selection list.'
          && result.englishLocaleSmoke?.connectionProfileAdded === true,
        saved: result.englishLocaleSmoke?.connectionProfileSaveStatus === 'Connection profile saved.'
          && result.englishLocaleSmoke?.connectionProfileSaved === true,
        validationRejected: result.englishLocaleSmoke?.connectionProfileErrorStatus
          === 'Could not save the connection profile. Check the loopback host, API path, tokenizer contract, and media capabilities.',
        persistedUnchanged: result.englishLocaleSmoke?.connectionProfilePersistedHost === '127.0.0.3'
          && result.englishLocaleSmoke?.connectionProfileInputPreserved === true,
      },
      agentProfileImport: {
        imported: result.englishLocaleSmoke?.agentProfileImportedStatus
          === 'Imported 1 work profiles. They will not apply until selected in a session.'
          && result.englishLocaleSmoke?.agentProfileImported === true,
        duplicateRejected: result.englishLocaleSmoke?.duplicateProfileErrorStatus
          === 'A profile with this ID already exists. Remove the duplicate entry. The catalog was not changed.',
        duplicateKeptDialogOpen: result.englishLocaleSmoke?.duplicateProfileKeptDialogOpen === true,
        duplicateRemovedWithoutChanges: result.englishLocaleSmoke?.duplicateProfileRemovedWithoutChanges === true,
      },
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
    zoom: summarizeZoom(result.englishLocaleSmoke?.zoomEvaluation ?? result.zoomEvaluation,
      result.englishLocaleSmoke?.zoomSessionRowEvaluation ?? result.zoomSessionRowEvaluation),
  };
}
