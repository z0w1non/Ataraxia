import test from 'node:test';
import assert from 'node:assert/strict';
import { assessLegacyNamedControlEvidence, assessQueueDisplayCheck, collectLegacyBehaviorChecks,
  validateLegacyNamedControlReport, validateSavedLegacyNamedControlEvidence } from './legacy-named-control-evidence.js';

test('旧名前付き要素は実操作・状態検査・未確認・重複を区別する', () => {
  const inventory = ['save', 'disabled', 'missing', 'duplicate', 'focus'].map((id) => ({
    name: id, target: { file: 'src/electron/index.html', token: 'id="' + id + '"' },
  }));
  inventory.push({ name: 'dynamic', target: null, gap: '置換先を要確認' });
  const controls = [
    { stableKey: 'id:save', events: ['click'], inspections: [], operationState: 'visible' },
    { stableKey: 'id:disabled', events: [], inspections: ['gui-smoke-disabled'], operationState: 'disabled' },
    { stableKey: 'id:duplicate', events: ['click'], inspections: [] },
    { stableKey: 'id:duplicate', events: [], inspections: [] },
    { stableKey: 'id:focus', events: ['focusin'], inspections: [], operationState: 'visible' },
  ];
  const result = assessLegacyNamedControlEvidence(inventory, controls, []);
  assert.deepEqual(result.entries.map(({ status }) => status),
    ['operated', 'inspected', 'unobserved', 'ambiguous', 'unobserved', 'unmapped']);
  assert.equal(result.counts.operated, 1);
  assert.equal(result.entries[0].locales.main, 'operated');
  assert.equal(result.entries[0].locales.english, 'unobserved');
});

test('開閉要素は対応するdetailsのsummary操作を照合する', () => {
  const inventory = [{ name: 'Recent', target: { file: 'src/electron/index.html',
    token: 'id="recent"', observationKey: 'summary:recent' } }];
  const result = assessLegacyNamedControlEvidence(inventory, [
    { stableKey: 'summary:recent', events: ['click'], inspections: [], operationState: 'visible' },
    { stableKey: 'summary:recent', events: ['click'], inspections: [], operationState: 'detached' },
  ], []);
  assert.equal(result.entries[0].status, 'operated');
  assert.equal(result.entries[0].key, 'summary:recent');
});

test('旧GUI操作証拠CLIは現行ソースと一致し再計算できる報告だけを受け付ける', () => {
  const inventory = [{ name: 'Save', target: { file: 'src/electron/index.html', token: 'id="save"' } }];
  const samples = { main: [{ stableKey: 'id:save', events: ['click'], inspections: [] }], english: [] };
  const fingerprint = 'a'.repeat(64);
  const report = { passed: true, uiEvidenceOrigin: 'source', uiSourceFingerprintStart: fingerprint,
    uiSourceFingerprintEnd: fingerprint, legacyControlOperationSamples: samples,
    legacyNamedControlEvidence: assessLegacyNamedControlEvidence(inventory, samples.main, samples.english) };
  assert.equal(validateLegacyNamedControlReport(report, inventory, fingerprint).counts.operated, 1);
  assert.throws(() => validateLegacyNamedControlReport(report, inventory, 'b'.repeat(64)));
  assert.throws(() => validateLegacyNamedControlReport({ ...report, legacyNamedControlEvidence: {} }, inventory, fingerprint));
});

test('順番待ち一覧は表示と完了の両方の確認がある場合だけ表示確認済みにする', () => {
  const details = { gateStarted: true, start: { queued: true, queueRestoredOnReturn: true },
    completion: { queuedRequestCompleted: true, queueEmptyAfterSuccess: true } };
  const result = { requestQueueAutoDispatch: true, requestQueueAutoDispatchDetails: details };
  assert.equal(assessQueueDisplayCheck(result), true);
  assert.equal(assessQueueDisplayCheck({ ...result, requestQueueAutoDispatch: false }), false);
  assert.equal(assessQueueDisplayCheck({ ...result, requestQueueAutoDispatchDetails: { ...details, completion: {} } }), false);
  const inventory = [{ name: 'QueueList', target: { file: 'src/electron/index.html', token: 'id="request-queue-list"' } }];
  assert.equal(assessLegacyNamedControlEvidence(inventory, [], [], { requestQueue: true }).entries[0].status, 'display_verified');
  assert.equal(assessLegacyNamedControlEvidence(inventory, [], []).entries[0].status, 'unobserved');
});

test('動的要素は対応する操作結果が全て成功した場合だけ振る舞い確認済みにする', () => {
  const checks = collectLegacyBehaviorChecks({ quickRequestVariableDialogOpened: true,
    quickRequestVariableCancelPreservedDraft: true, quickRequestDraftInsertedWithoutSending: true,
    sessionFlagsDiagnostics: { activeListHasNoArchivedSession: true, archiveSectionShowsSession: true,
      archivedSearchable: true, restoredToActiveList: true },
    conversationImportChoiceShown: true, conversationImported: true });
  assert.equal(checks.ManageQuickRequests, true);
  assert.equal(checks.ArchivedSessionsExpander, true);
  assert.equal(checks.ImportConversation, false);
  const result = assessLegacyNamedControlEvidence([{ name: 'ManageQuickRequests', target: { file: 'dynamic' } },
    { name: 'ImportConversation', target: { file: 'dynamic' } }], [], [], {}, checks);
  assert.deepEqual(result.entries.map(({ status }) => status), ['behavior_verified', 'unmapped']);
});

test('順番待ちの編集と削除はセッション切替だけでは確認済みにしない', () => {
  const switched = { workflowProgressDuringSessionSwitch: true, sessionSwitchDuringWorkflow: true };
  assert.equal(collectLegacyBehaviorChecks(switched).EditQueuedRequest, false);
  assert.equal(collectLegacyBehaviorChecks(switched).RemoveQueuedRequest, false);
  const details = { dialogOpened: true, saved: true, focusReturned: true, cancelPreserved: true,
    removeOperated: true, removed: true };
  const checks = collectLegacyBehaviorChecks({ ...switched, requestQueueEditDetails: details });
  assert.equal(checks.EditQueuedRequest, true);
  assert.equal(checks.RemoveQueuedRequest, true);
  assert.equal(collectLegacyBehaviorChecks({ requestQueueEditDetails: { ...details, saved: false } }).EditQueuedRequest, false);
  assert.equal(collectLegacyBehaviorChecks({ requestQueueEditDetails: { ...details, removeOperated: false } }).RemoveQueuedRequest, false);
});

test('保存した旧GUI証拠は指紋と再計算結果が一致するときだけ受け付ける', () => {
  const inventory = [{ name: 'Save', target: { file: 'src/electron/index.html', token: 'id="save"' } }];
  const samples = { main: [{ stableKey: 'id:save', events: ['click'], inspections: [] }], english: [] };
  const fingerprint = 'a'.repeat(64), inventoryHash = 'b'.repeat(64);
  const evidence = { schemaVersion: 1, sourceFingerprint: fingerprint, inventorySha256: inventoryHash,
    reportSha256: 'c'.repeat(64), samples, assessment: assessLegacyNamedControlEvidence(inventory, samples.main, samples.english) };
  assert.equal(validateSavedLegacyNamedControlEvidence(evidence, inventory, fingerprint, inventoryHash).counts.operated, 1);
  assert.throws(() => validateSavedLegacyNamedControlEvidence(evidence, inventory, 'd'.repeat(64), inventoryHash));
  assert.throws(() => validateSavedLegacyNamedControlEvidence({ ...evidence, assessment: {} }, inventory, fingerprint, inventoryHash));
});
