const maximumCapturedSmokeOutput = 16 * 1024 * 1024;

// 合成スモークの起動失敗から本文やパスを除いたイベント識別子だけを返す。
export function summarizeColdStartEvents(log, processId) {
  if (typeof log !== 'string' || !Number.isSafeInteger(processId) || processId < 1) return [];
  return log.split(/\r?\n/u).flatMap((line) => {
    try {
      const record = JSON.parse(line);
      if (record.process_id !== processId || !/^[a-z][a-z0-9-]{0,95}$/u.test(record.event ?? '')) return [];
      const code = record.error?.code;
      return [{ event: record.event, ...(typeof code === 'string' && /^[A-Z0-9_]{1,64}$/u.test(code) ? { code } : {}) }];
    } catch { return []; }
  }).slice(-16);
}

export function appendElectronSmokeOutput(current, chunk) {
  if (typeof current !== 'string' || typeof chunk !== 'string') {
    throw new TypeError('Electron smoke output must be text.');
  }
  return (current + chunk).slice(0, maximumCapturedSmokeOutput);
}

// 配布スモークの失敗分類には既知の段階と検査識別子だけを残す。
export function summarizePackagedGuiFailure({ code, signal, stdout = '', stderr = '' }) {
  if (typeof stdout !== 'string' || typeof stderr !== 'string') throw new TypeError('GUI診断の出力が不正です。');
  const stages = new Set(['画面初期化', 'コマンド規則', 'KoboldCppモデル選択', 'KoboldCpp合成インストール',
    'KoboldCpp合成起動', 'KoboldCpp合成停止', 'KoboldCpp起動中の取消', 'モデル設定', 'セッション操作',
    'OpenAPI実操作', 'Web検索実操作', '会話操作', '会話分岐マップ完了', '復帰点作成・復元',
    '未参照blob確認・削除', 'Session復帰点管理', '最近一覧・選択', 'コードコピー', '画面切替',
    'Project名称変更', 'キーボード操作', 'Project削除', 'MCP resourceを表示', 'MCP promptを表示',
    'renderer ready', 'session search completed', 'MCP resource and prompt interactions completed',
    'navigation and dialog checks completed']);
  const lines = (stdout + '\n' + stderr).split(/\r?\n/u);
  let lastKnownStage = null;
  for (const line of lines) {
    const stage = line.match(/^GUI (?:smoke|locale) stage: (.*?)(?: \(minimized=(?:true|false)\))?$/u)?.[1];
    if (stages.has(stage)) lastKnownStage = stage;
  }
  const checks = lines.find((line) => /GUI smoke failed (?:required )?checks: /u.test(line))
    ?.match(/GUI smoke failed (?:required )?checks: ([A-Za-z][A-Za-z0-9]*(?:, [A-Za-z][A-Za-z0-9]*)*)/u)?.[1];
  const knownChecks = new Set(['modelSettingsSaved', 'modelParameterPresetDeleteFocusReturned',
    'koboldcppProcessStartedVisible', 'koboldcppProcessStoppedVisible', 'processStartedVisible',
    'processStoppedVisible', 'processStartupStopEnabled', 'processStartupStoppedVisible',
    'processUnexpectedExitVisible', 'processStartupFailureVisible', 'mcpResourcePrompt',
    'mcpToolApproval', 'openApiCredentialDeleteFocusReturned', 'openApiCredentialDeleteDialogLayoutValid',
    'conversationMarkdownRendering', 'sessionHoverPreviewPassed', 'conversationQuotePassed',
    'nativeKeyboardFocusWorks', 'skipNavigationWorks']);
  const reportedChecks = checks ? [...new Set(checks.split(', '))].slice(0, 80) : [];
  const failedChecks = reportedChecks.filter((name) => knownChecks.has(name));
  const joined = lines.join('\n');
  const category = reportedChecks.length ? 'required-checks' : /timed out|exceeded|期限/u.test(joined) ? 'timeout'
    : /before creating|startup (?:failed|failure)|failed to (?:start|launch)|準備前/iu.test(joined) ? 'startup'
      : lines.some((line) => line.startsWith('Electron GUI smoke failed:')) ? 'exception'
        : /focus|フォーカス/u.test(joined) ? 'focus' : 'unknown';
  let keyboardAudit;
  const keyboardLine = lines.find((line) => line.startsWith('GUI smoke native keyboard focus: '));
  if (keyboardLine) {
    try {
      const focus = JSON.parse(keyboardLine.slice('GUI smoke native keyboard focus: '.length));
      const booleans = (value, keys) => Object.fromEntries(keys
        .filter((key) => typeof value?.[key] === 'boolean').map((key) => [key, value[key]]));
      keyboardAudit = { ...booleans(focus, ['passed', 'firstTargetReachable', 'secondTargetReachable', 'reverseTargetReachable']),
        skip: booleans(focus.skipNavigation, ['passed', 'tabFocusVisible', 'enterReceived', 'activated', 'targetFocused', 'targetReachable']),
        first: booleans(focus.first, ['focusVisible']), second: booleans(focus.second, ['focusVisible']) };
    } catch { /* 不完全な診断は記録しない。 */ }
  }
  return { exit_code: Number.isSafeInteger(code) ? code : null,
    signal: typeof signal === 'string' && /^SIG[A-Z0-9]{1,12}$/u.test(signal) ? signal : null,
    category, failed_checks: failedChecks, unknown_check_count: reportedChecks.length - failedChecks.length,
    last_known_stage: lastKnownStage, ...(keyboardAudit ? { keyboard_audit: keyboardAudit } : {}) };
}

export function summarizeGuiSmokeFailure(stderr) {
  if (typeof stderr !== 'string') throw new TypeError('Electron GUI smoke diagnostics must be text.');
  const lines = stderr.split(/\r?\n/u);
  const localeCause = lines.find((line) => line.startsWith('Electron English locale smoke failed:'));
  if (localeCause) return localeCause.slice(0, 1200);
  const localeFailure = lines.find((line) => line.includes('Electron English locale smoke failed ('));
  if (localeFailure) return localeFailure.slice(localeFailure.indexOf('Electron English locale smoke failed ('), 1200);
  const hiddenLocaleFailure = lines.find((line) => line.startsWith('Hidden locale zoom failed:'));
  if (hiddenLocaleFailure) return hiddenLocaleFailure.slice(0, 600);
  const failedChecks = lines.find((line) => line.includes('GUI smoke failed checks:'));
  if (failedChecks) {
    const details = lines.filter((line) => line.startsWith('GUI smoke settings search:')
      || line.startsWith('GUI smoke profile reachability diagnostics:')
      || line.startsWith('GUI smoke profile layout diagnostics:')
      || line.startsWith('GUI smoke model settings:') || line.startsWith('GUI smoke export copy audit:') || line.startsWith('Settings search diagnostic:')
      || line.startsWith('Display settings diagnostic:')
      || line.startsWith('Model settings diagnostic:'));
    return [failedChecks.slice(failedChecks.indexOf('GUI smoke failed checks:'), 1200),
      ...details.map((line) => line.slice(0, 4000))].join('\n');
  }
  const applicationFailure = lines.find((line) => line.includes('Error: Visible project operations did not reach'));
  if (applicationFailure) return applicationFailure.slice(applicationFailure.indexOf('Error: Visible project operations did not reach'), 1200);
  const smokeFailure = lines.find((line) => line.startsWith('Electron GUI smoke failed:') || line.startsWith('Error: Electron GUI smoke failed:'));
  if (smokeFailure) {
    const navigation = lines.find(line => line.startsWith('GUI settings navigation diagnostic:'));
    return [smokeFailure.slice(0, 1200), ...(navigation ? [navigation.slice(0, 1200)] : [])].join('\n');
  }
  const operationFailureLabels = new Map([
    ['gui-smoke-branch-navigation-failed', 'branch navigation'],
    ['gui-smoke-session-snapshot-failed', 'session snapshot'],
    ['gui-smoke-orphan-cleanup-failed', 'orphan cleanup'],
  ]);
  const operationFailure = lines.find((line) => {
    try { return operationFailureLabels.has(JSON.parse(line)?.event); }
    catch { return false; }
  });
  if (operationFailure) {
    try {
      const { event, message } = JSON.parse(operationFailure);
      if (typeof message === 'string' && message.trim()) {
        return `GUI smoke ${operationFailureLabels.get(event)} failed: ${message.trim().slice(0, 500)}`;
      }
    } catch { /* Keep searching for a plain-text diagnostic. */ }
  }
  const nestedError = lines.find((line) => line.startsWith('Error: ') && !line.includes('Electron GUI smoke exited'));
  if (nestedError) return nestedError.slice(0, 600);
  const firstDiagnostic = lines.find((line) => line.trim().length > 0);
  return firstDiagnostic?.slice(0, 600) ?? '';
}

export function buildElectronRuntimeSmokeArguments(appPath, { noSandbox = false, disableGpu = false, jitless = false } = {}) {
  return [
    '--enable-logging=stderr',
    ...(noSandbox ? ['--no-sandbox'] : []),
    ...(disableGpu ? ['--disable-gpu'] : []),
    ...(jitless ? ['--js-flags=--jitless'] : []),
    appPath,
  ];
}

export function buildElectronSmokeArguments(argumentsList, platform = process.platform, noSandbox = false, disableGpu = false) {
  if (!Array.isArray(argumentsList) || argumentsList.some((argument) => typeof argument !== 'string')) {
    throw new TypeError('Electron smoke arguments must be strings.');
  }
  return ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
    ...(platform === 'win32' && noSandbox ? ['--no-sandbox'] : []),
    ...(disableGpu ? ['--disable-gpu'] : []), ...argumentsList];
}

export function formatElectronSmokeFailure({ code, signal, stdout = '', stderr = '', startupLog = '', chromiumLog = '' }) {
  const exit = code ?? signal ?? 'unknown';
  const sections = [`Electron GUI smoke exited with ${exit}.`];
  const causePattern = /^(?:Electron GUI smoke failed:|GUI smoke failed checks:|Error: (?!Electron GUI smoke exited))[^\r\n]*/mu;
  const cause = stderr.match(causePattern)?.[0] ?? stdout.match(causePattern)?.[0];
  if (cause) sections.push(cause.slice(0, 1200));
  const navigation = (stderr + '\n' + stdout).match(/Settings navigation smoke failed: (\{[^\r\n]*\})/u)?.[1];
  if (navigation) {
    try {
      const audit = JSON.parse(navigation);
      const failed = object => Object.entries(object ?? {}).filter(([, value]) => value === false).map(([key]) => key);
      sections.push('GUI settings navigation diagnostic: ' + JSON.stringify({
        failed: failed(audit), model: failed(audit.modelConnectionFields),
        pages: (audit.pages ?? []).filter(page => failed(page).length).map(page => page.page)
      }));
    } catch { /* 不完全な診断は省略する。 */ }
  }
  const queueDiagnostic = (stderr + '\n' + stdout).match(/^GUI smoke request queue failure: [^\r\n]*/mu)?.[0];
  if (queueDiagnostic) sections.push(queueDiagnostic.slice(0, 1200));
  const switchLine = (stderr + '\n' + stdout).match(/^GUI smoke session switch diagnostics: ([^\r\n]*)/mu)?.[1];
  if (switchLine) {
    try {
      const diagnostic = JSON.parse(switchLine);
      const failed = value => Object.entries(value ?? {})
        .filter(([key, item]) => /^[A-Za-z][A-Za-z0-9]{0,80}$/u.test(key) && item === false).map(([key]) => key);
      sections.push('GUI session switch states: ' + JSON.stringify({ gate: diagnostic.gateStarted === true,
        start: failed(diagnostic.start), completion: failed(diagnostic.completion),
        layout: Object.fromEntries(['pendingFound', 'pendingVisible', 'pendingWidth', 'pendingHeight', 'composerFound',
          'panelFound', 'workflowRoleStatus', 'workflowTextPresent', 'workflowTextMatches', 'formBusy']
          .filter(key => ['boolean', 'number'].includes(typeof diagnostic.layout?.[key])).map(key => [key, diagnostic.layout[key]])),
        ancestors: Array.isArray(diagnostic.layout?.pendingAncestors) ? diagnostic.layout.pendingAncestors.slice(0, 12)
          .map(({ tag, id, hidden, display, visibility, open }) => ({ tag, id, hidden, display, visibility, open })) : undefined }));
    } catch { /* 不完全な診断は記録しない。 */ }
  }
  for (const label of ['GUI smoke model settings:', 'GUI smoke settings detail layout:', 'GUI smoke unnamed controls:',
    'GUI smoke profile reachability diagnostics:',
    'GUI smoke profile layout diagnostics:']) {
    const line = (stderr + '\n' + stdout).split(/\r?\n/u).find(item => item.startsWith(label));
    if (line) sections.push(line.slice(0, 4000));
  }
  const boundedLog = (text, limit = 1800) => {
    if (text.length <= limit) return text;
    const headSize = limit > 10000 ? 1500 : 300;
    const head = text.slice(0, headSize), tail = text.slice(-(limit - headSize - 200));
    return head + '\n… ' + (text.length - head.length - tail.length) + ' 文字を省略 …\n' + tail;
  };
  const reporterContinuationDiagnostic = startupLog.split(/\r?\n/u).find((line) => {
    try { return JSON.parse(line)?.event === 'gui-smoke-reporter-continuation-result'; }
    catch { return false; }
  });
  if (reporterContinuationDiagnostic) sections.push(`Reporter continuation diagnostic: ${boundedLog(reporterContinuationDiagnostic)}`);
  for (const [event, label] of [
    ['gui-smoke-conversation-translation-result', 'Conversation translation diagnostic'],
    ['gui-smoke-markdown-dom-result', 'Conversation Markdown DOM diagnostic'],
  ]) {
    const line = startupLog.split(/\r?\n/u).find((item) => {
      try { return JSON.parse(item)?.event === event; }
      catch { return false; }
    });
    if (line) sections.push(`${label}: ${boundedLog(line)}`);
  }
  const checkFailureLine = startupLog.split(/\r?\n/u).find((line) => {
    try { return JSON.parse(line)?.event === 'gui-smoke-check-failed'; }
    catch { return false; }
  });
  if (checkFailureLine) {
    try {
      const findFailures = (value, depth = 0) => {
        if (!value || typeof value !== 'object' || depth > 8) return null;
        if (value.failedChecks && typeof value.failedChecks === 'object') return value.failedChecks;
        for (const child of Object.values(value)) {
          const result = findFailures(child, depth + 1);
          if (result) return result;
        }
        return null;
      };
      const failures = findFailures(JSON.parse(checkFailureLine));
      if (failures) sections.push(`GUI smoke failed checks: ${Object.entries(failures)
        .filter(([, passed]) => passed === false).map(([name]) => name).join(', ')}`);
      const findNamedObject = (value, name, depth = 0) => {
        if (!value || typeof value !== 'object' || depth > 8) return null;
        if (value[name] && typeof value[name] === 'object') return value[name];
        for (const child of Object.values(value)) {
          const result = findNamedObject(child, name, depth + 1);
          if (result) return result;
        }
        return null;
      };
      const findNamedValue = (value, name, depth = 0) => {
        if (!value || typeof value !== 'object' || depth > 8) return undefined;
        if (Object.hasOwn(value, name)) return value[name];
        for (const child of Object.values(value)) {
          const result = findNamedValue(child, name, depth + 1);
          if (result !== undefined) return result;
        }
        return undefined;
      };
      for (const [key, label] of [['settingsSearch', 'Settings search'], ['modelSettings', 'Model settings']]) {
        const value = findNamedObject(JSON.parse(checkFailureLine), key);
        if (!value) continue;
        const flags = Object.fromEntries(Object.entries(value).filter(([, item]) => typeof item === 'boolean'));
        sections.push(label + ' diagnostic: ' + JSON.stringify(flags));
      }
      const displaySettings = findNamedObject(JSON.parse(checkFailureLine), 'displaySettings');
      if (displaySettings) sections.push(`Display settings diagnostic: ${JSON.stringify(displaySettings).slice(0, 1800)}`);
      const dialogFocus = findNamedObject(JSON.parse(checkFailureLine), 'focusDiagnostics');
      if (dialogFocus) sections.push(`Dialog focus diagnostic: ${JSON.stringify(dialogFocus).slice(0, 2400)}`);
      const snapshot = findNamedObject(JSON.parse(checkFailureLine), 'sessionSnapshotManagement');
      if (snapshot) sections.push(`Session snapshot diagnostic: ${JSON.stringify(snapshot).slice(0, 3000)}`);
      const projectProfile = findNamedObject(JSON.parse(checkFailureLine), 'projectProfileLayout');
      if (projectProfile) sections.push(`Project Agent Profile diagnostic: ${JSON.stringify(projectProfile).slice(0, 2400)}`);
      const sessionProfile = findNamedObject(JSON.parse(checkFailureLine), 'sessionProfileLayout');
      if (sessionProfile) sections.push(`Session Agent Profile diagnostic: ${JSON.stringify(sessionProfile).slice(0, 2400)}`);
      const sessionFlags = findNamedObject(JSON.parse(checkFailureLine), 'sessionFlags');
      if (sessionFlags) sections.push(`Session flags diagnostic: ${JSON.stringify(sessionFlags)}`);
      const recentSessions = findNamedObject(JSON.parse(checkFailureLine), 'recentSessionNavigation');
      if (recentSessions) sections.push(`Recent session diagnostic: ${JSON.stringify(recentSessions)}`);
      const sessionPreset = findNamedObject(JSON.parse(checkFailureLine), 'sessionParameterPreset');
      if (sessionPreset) sections.push(`Session preset diagnostic: ${JSON.stringify({ saved: sessionPreset.saved,
        expectedSelected: Boolean(sessionPreset.expectedId) && sessionPreset.expectedId === sessionPreset.selectedId,
        snapshotAvailable: Boolean(sessionPreset.snapshot),
        snapshotMatchesSelection: sessionPreset.snapshot?.id === sessionPreset.selectedId,
        persistedSnapshotAvailable: Boolean(sessionPreset.persisted),
        roleOverrideCount: sessionPreset.roleOverrides?.length ?? 0,
        roleOverridesMatchSnapshot: Boolean(sessionPreset.snapshot?.request_parameters)
          && sessionPreset.roleOverrides?.length >= 4 && sessionPreset.roleOverrides.every(({ override }) =>
            JSON.stringify(override) === JSON.stringify(sessionPreset.snapshot.request_parameters)),
        branchSelectionMatchesSnapshot: sessionPreset.branchSelection?.selected_id === sessionPreset.snapshot?.id,
        optionFound: findNamedValue(JSON.parse(checkFailureLine), 'sessionPresetOptionFound') === true,
        saveEnabled: findNamedValue(JSON.parse(checkFailureLine), 'sessionPresetSaveEnabled') === true,
        saveStatusPresent: Boolean(findNamedValue(JSON.parse(checkFailureLine), 'sessionPresetStatus')) })}`);
      const conversationImport = findNamedObject(JSON.parse(checkFailureLine), 'conversationImport');
      if (conversationImport) sections.push(`Conversation import diagnostic: ${JSON.stringify({
        choiceShown: conversationImport.choiceShown, choiceSelected: conversationImport.choiceSelected,
        openWebUiSource: conversationImport.metadata?.source_format,
        openWebUiExpectedEntryPresent: conversationImport.entryBodies?.includes('Synthetic imported conversation') === true,
        sillyTavernJsonlImported: conversationImport.sillyTavernJsonl?.uiImported,
        ataraxiaJsonlImported: conversationImport.ataraxiaJsonl?.uiImported,
        libreChatJsonImported: conversationImport.libreChatJson?.uiImported,
        importedTagsMatch: JSON.stringify(findNamedValue(JSON.parse(checkFailureLine), 'importedSessionTags')) === JSON.stringify(['smoke', 'imported']),
        importedPinned: findNamedValue(JSON.parse(checkFailureLine), 'importedSessionPinned') === true,
        importedArchived: findNamedValue(JSON.parse(checkFailureLine), 'importedSessionArchived') === true })}`);
      const search = findNamedObject(JSON.parse(checkFailureLine), 'settingsSearch');
      if (search) {
        const failedLabelRoutes = (search.labelRoutes ?? []).filter((route) => !route.opened
          || !route.competingGroupClosed || route.keyboardTargetFocused === false).map(({ name }) => name);
        const unreachable = (search.placements ?? []).filter((placement) => !placement.reachable).map(({ name, rect,
          scrollTop, maxScrollTop }) => ({ name, rect, scrollTop, maxScrollTop }));
        sections.push(`Settings search diagnostic: ${JSON.stringify({ available: search.available,
          settingsViewVisible: search.settingsViewVisible, valid: search.valid,
          genericTokenDisambiguated: search.genericTokenDisambiguated, mcpTokenOpened: search.mcpTokenOpened,
          connectionProfileOpened: search.connectionProfileOpened, labelRoutesPassed: search.labelRoutesPassed,
          failedLabelRoutes, scrollRestored: search.scrollRestored, initialScrollTop: search.initialScrollTop,
          finalScrollTop: search.finalScrollTop, unreachable })}`);
      }
      const settingsLayout = findNamedObject(JSON.parse(checkFailureLine), 'settingsDetailLayout');
      if (settingsLayout) sections.push(`Settings detail layout diagnostic: ${JSON.stringify({ available: settingsLayout.available,
        valid: settingsLayout.valid, viewRestored: settingsLayout.viewRestored,
        scrollRestored: settingsLayout.scrollRestored,
        samples: (settingsLayout.samples ?? []).map(({ name, viewport, available, panelPresent, panelHidden,
          scrollportPresent, detailCount, valid, viewRestored, scrollRestored, sections: groups }) => ({
          name, viewport, available, panelPresent, panelHidden, scrollportPresent, detailCount, valid, viewRestored, scrollRestored,
          unreachableGroups: (groups ?? []).filter((group) => group.unreachableTargets?.length)
            .map(({ id, unreachableTargets }) => ({ id, unreachableTargets })),
          emptyGroups: (groups ?? []).filter((group) => group.targetCount === 0)
            .map(({ id, hasNestedDetails, candidateTargets, pageState }) => ({ id, hasNestedDetails, candidateTargets, pageState })),
        })) })}`);
      const viewFocus = findNamedObject(JSON.parse(checkFailureLine), 'viewTransitionFocus');
      if (viewFocus) sections.push(`View transition focus diagnostic: ${JSON.stringify(viewFocus)}`);
      const accessibility = findNamedObject(JSON.parse(checkFailureLine), 'accessibleNameAudit');
      if (accessibility) sections.push(`View transition details diagnostic: ${JSON.stringify({
        projectPanelHiddenInSettings: accessibility.projectPanelHiddenInSettings,
        settingsDrawersOperated: accessibility.settingsDrawersOperated,
        settingsDrawerStates: (accessibility.settingsDrawerStates ?? []).filter((state) => !state.selected
          || !state.pageVisible || !state.searchAlwaysVisible || !state.generationVisible),
      })}`);
      const deleteEvidence = findNamedObject(JSON.parse(checkFailureLine), 'projectDeleteUiEvidence');
      if (deleteEvidence) sections.push(`Project deletion notification diagnostic: ${JSON.stringify({
        successAnnounced: deleteEvidence.successAnnounced,
        projectDeleted: deleteEvidence.projectDeleted,
        projectRowRemoved: deleteEvidence.projectRowRemoved,
        statusVisible: deleteEvidence.statusVisible,
        projectStatusVisible: deleteEvidence.selectionDiagnostics?.projectStatusVisible,
        projectStatusContainsSuccess: deleteEvidence.selectionDiagnostics?.projectStatusContainsSuccess,
        dialogOpen: deleteEvidence.dialogOpen,
      })}`);
      const translation = findNamedObject(JSON.parse(checkFailureLine), 'conversationTranslationDetails');
      if (translation) sections.push(`Conversation translation detail: ${JSON.stringify(translation).slice(0, 1000)}`);
      const findUnnamed = (value, depth = 0) => {
        if (!value || typeof value !== 'object' || depth > 8) return [];
        if (value.mainView?.unnamed || value.settingsView?.unnamed || value.mountedDom?.unnamed) {
          return ['mainView', 'settingsView', 'mountedDom'].flatMap((view) =>
            (value[view]?.unnamed ?? []).map(({ id, tag, role }) => `${view}:${id || tag}${role ? `(${role})` : ''}`));
        }
        for (const child of Object.values(value)) {
          const result = findUnnamed(child, depth + 1);
          if (result.length) return result;
        }
        return [];
      };
      const unnamed = findUnnamed(JSON.parse(checkFailureLine));
      if (unnamed.length) sections.push(`Unnamed visible controls: ${unnamed.slice(0, 20).join(', ')}`);
    } catch { /* Retain the raw startup log when the diagnostic cannot be decoded. */ }
  }
  if (stdout) sections.push(`Child stdout:\n${boundedLog(stdout)}`);
  if (stderr) sections.push(`Child stderr:\n${boundedLog(stderr)}`);
  if (startupLog) sections.push(`Application startup log:\n${boundedLog(startupLog)}`);
  if (chromiumLog) sections.push(`Chromium log:\n${boundedLog(chromiumLog)}`);
  return boundedLog(sections.join('\n'), 11000);
}
