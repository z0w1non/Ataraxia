// 旧要素の表示先候補と、実行時の操作記録の対応を検査する。意味的同等性は判定しない。
export function assessLegacyNamedControlEvidence(inventory, mainControls, englishControls, displayChecks = {}, behaviorChecks = {}) {
  if (!Array.isArray(inventory) || !Array.isArray(mainControls) || !Array.isArray(englishControls)) {
    throw new TypeError('旧要素と両言語の操作記録が必要です。');
  }
  function observe(key, controls) {
    const matches = controls.filter((control) => control?.stableKey === key && control.operationState !== 'detached');
    if (matches.length > 1) return 'ambiguous';
    if (!matches.length) return 'unobserved';
    const { events, inspections } = matches[0];
    if (Array.isArray(events) && events.some((event) => ['click', 'input', 'change'].includes(event))) return 'operated';
    if (Array.isArray(inspections) && inspections.length) return 'inspected';
    return 'unobserved';
  }
  const entries = inventory.map(({ name, target }) => {
    const match = target?.file === 'src/electron/index.html'
      && /^id="([A-Za-z][A-Za-z0-9_-]*)"$/u.exec(target.token ?? '');
    if (!match) return { name, status: behaviorChecks[name] === true ? 'behavior_verified' : 'unmapped' };
    const key = target.observationKey === 'summary:' + match[1] ? target.observationKey : 'id:' + match[1];
    const locales = { main: observe(key, mainControls), english: observe(key, englishControls) };
    const status = ['ambiguous', 'operated', 'inspected'].find((state) => Object.values(locales).includes(state))
      ?? (key === 'id:request-queue-list' && displayChecks.requestQueue === true ? 'display_verified' : 'unobserved');
    return { name, key, status, locales };
  });
  const counts = Object.fromEntries(['operated', 'inspected', 'display_verified', 'behavior_verified', 'unobserved', 'ambiguous', 'unmapped']
    .map((status) => [status, entries.filter((entry) => entry.status === status).length]));
  return { entries, counts };
}

// 動的要素は既存スモークが操作する具体的な経路と結果を個別に照合する。
export function collectLegacyBehaviorChecks(result) {
  const all = (...keys) => keys.every((key) => result?.[key] === true);
  return {
    ImportConversation: all('conversationImportChoiceShown', 'conversationImportChoiceSelected', 'conversationImported'),
    ArchivedSessionsExpander: ['activeListHasNoArchivedSession', 'archiveSectionShowsSession', 'archivedSearchable',
      'restoredToActiveList'].every((key) => result?.sessionFlagsDiagnostics?.[key] === true),
    ReportExpander: all('roleResultsRendered'),
    SelectedMediaSelector: all('workspaceMediaSelected', 'workspaceMediaPersisted', 'workspaceMediaRendered', 'workspaceMediaComposerCleared'),
    ManageQuickRequests: all('quickRequestVariableDialogOpened', 'quickRequestVariableCancelPreservedDraft',
      'quickRequestDraftInsertedWithoutSending'),
    EditQueuedRequest: ['dialogOpened', 'saved', 'focusReturned', 'cancelPreserved']
      .every((key) => result?.requestQueueEditDetails?.[key] === true),
    RemoveQueuedRequest: ['removeOperated', 'removed'].every((key) => result?.requestQueueEditDetails?.[key] === true),
  };
}

export function assessQueueDisplayCheck(result) {
  const details = result?.requestQueueAutoDispatchDetails;
  return result?.requestQueueAutoDispatch === true && details?.gateStarted === true
    && details.start?.queued === true && details.start?.queueRestoredOnReturn === true
    && details.completion?.queuedRequestCompleted === true && details.completion?.queueEmptyAfterSuccess === true;
}

export function validateLegacyNamedControlReport(report, inventory, fingerprint) {
  if (!/^[a-f0-9]{64}$/u.test(fingerprint ?? '') || report?.passed !== true || report.uiEvidenceOrigin !== 'source'
      || report.uiSourceFingerprintStart !== fingerprint || report.uiSourceFingerprintEnd !== fingerprint) {
    throw new TypeError('現行ソースの成功した表示GUI報告が必要です。');
  }
  const samples = report.legacyControlOperationSamples;
  const assessment = assessLegacyNamedControlEvidence(inventory, samples?.main, samples?.english,
    report.legacyDisplayChecks, report.legacyBehaviorChecks);
  if (JSON.stringify(assessment) !== JSON.stringify(report.legacyNamedControlEvidence)) {
    throw new TypeError('操作記録と照合結果が一致しません。');
  }
  return assessment;
}

export function validateSavedLegacyNamedControlEvidence(evidence, inventory, fingerprint, inventorySha256) {
  if (evidence?.schemaVersion !== 1 || evidence.sourceFingerprint !== fingerprint
      || !/^[a-f0-9]{64}$/u.test(fingerprint ?? '') || evidence.inventorySha256 !== inventorySha256
      || !/^[a-f0-9]{64}$/u.test(inventorySha256 ?? '') || !/^[a-f0-9]{64}$/u.test(evidence.reportSha256 ?? '')) {
    throw new TypeError('保存証拠の識別情報が現行ソースと一致しません。');
  }
  const assessment = assessLegacyNamedControlEvidence(inventory, evidence.samples?.main, evidence.samples?.english,
    evidence.displayChecks, evidence.behaviorChecks);
  if (JSON.stringify(assessment) !== JSON.stringify(evidence.assessment)) throw new TypeError('保存証拠の照合結果が一致しません。');
  return assessment;
}
